/**
 * FERTY - Test Navigateur Réel Étape 3 (Chromium Headless + IndexedDB + Mode Hors-Ligne)
 *
 * Prouve dans un vrai navigateur Chromium que :
 * 1. Vente à crédit sans client refusée ; vente à crédit avec client enregistrée avec balanceDue et dette incrémentée.
 * 2. Stock décrémenté UNE SEULE FOIS même si le même produit apparaît en détail et en gros dans le panier.
 * 3. Toutes les opérations (SALE, PRODUCT, CUSTOMER, DEBT_PAYMENT, EXPENSE) sont stockées dans IndexedDB (`ferty_pos_db -> sync_queue`).
 * 4. Après rechargement complet de la page hors-ligne, `hydrateOfflineQueueFromIndexedDB()` recharge la file intacte depuis IndexedDB.
 * 5. En cas d'échec serveur (HTTP 503), la file passe en `FAILED` avec `retryCount = 1`, puis une nouvelle tentative réussit
 *    et envoie chaque opération une seule fois sans aucun doublon.
 */

import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import { createRequire } from 'module';
import express from 'express';
import { createServer as createViteServer } from 'vite';

const require = createRequire(import.meta.url);

function loadPlaywright() {
  for (const p of ['playwright', '/usr/local/share/bun-global/node_modules/playwright']) {
    try {
      return require(p);
    } catch (_) {}
  }
  throw new Error('Playwright introuvable pour le test navigateur Étape 3.');
}

function findChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH && fs.existsSync(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  const bundled = '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';
  return fs.existsSync(bundled) ? bundled : undefined;
}

let passed = 0;
let failed = 0;

function assert(cond, desc) {
  if (cond) {
    console.log(`  ✓ PASS [Browser IDB]: ${desc}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL [Browser IDB]: ${desc}`);
    failed++;
  }
}

async function runBrowserSalesAndIdbTest() {
  console.log('================================================================');
  console.log('FERTY ÉTAPE 3 - TEST NAVIGATEUR CHROMIUM (INDEXEDDB + SYNC)');
  console.log('================================================================\n');

  const keyPair = crypto.generateKeyPairSync('ed25519');
  const privDer = keyPair.privateKey.export({ type: 'pkcs8', format: 'der' });
  const pubB64 = keyPair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  process.env.VITE_TEST_ED25519_PUBLIC_KEY = pubB64;

  const syncedByServer = new Map();
  let simulateSyncOutage = true;

  const testApp = express();
  testApp.use(express.json());

  testApp.post('/api/__test/issue-license', (req, res) => {
    const { boutiqueId, planId, status, expiresAt, deviceFingerprint } = req.body || {};
    const now = Date.now();
    const nonce = crypto.randomBytes(12).toString('hex');
    const cleanExpiresAt = Number(expiresAt || now + 30 * 86400000);
    const payload = `${boutiqueId}|${planId}|${status}|${cleanExpiresAt}|${deviceFingerprint}|${nonce}`;
    const privKeyObj = crypto.createPrivateKey({ key: privDer, format: 'der', type: 'pkcs8' });
    const signature = crypto.sign(null, Buffer.from(payload, 'utf8'), privKeyObj).toString('base64');
    res.json({
      boutiqueId,
      planId,
      status,
      issuedAt: now,
      expiresAt: cleanExpiresAt,
      nonce,
      deviceFingerprint,
      signature
    });
  });

  testApp.post('/api/sync/batch', (req, res) => {
    if (simulateSyncOutage) {
      return res.status(503).json({ error: 'Panne temporaire serveur' });
    }
    const operations = Array.isArray(req.body?.operations) ? req.body.operations : [];
    const processed = operations.map(op => {
      if (!syncedByServer.has(op.id)) {
        syncedByServer.set(op.id, op);
      }
      return { id: op.id, status: 'SYNCED' };
    });
    // Simuler qu'un autre téléphone a aussi vendu 2 bouteilles pendant que celui-ci était hors ligne (24 - 2 = 22)
    res.json({
      success: true,
      processed,
      updatedProducts: [{ id: 'prod-idb-huil', currentStock: 22 }],
      updatedCustomers: [{ id: 'cust-idb-marie', currentDebt: 7000 }],
      serverTimestamp: Date.now()
    });
  });

  const vite = await createViteServer({
    server: { middlewareMode: true, hmr: false },
    appType: 'spa'
  });
  testApp.use(vite.middlewares);

  const server = http.createServer(testApp);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const { chromium } = loadPlaywright();
  const executablePath = findChromiumExecutable();
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {})
  });

  try {
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });

    // 1. Émettre et accepter la licence en ligne
    await page.evaluate(async () => {
      localStorage.clear();
      const licMod = await import('/src/services/offlineLicenseService.ts');
      const fp = licMod.getOrCreateDeviceFingerprint();
      const res = await fetch('/api/__test/issue-license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          boutiqueId: 'btk-idb-1',
          planId: 'BUSINESS',
          status: 'ACTIVE',
          expiresAt: Date.now() + 30 * 86400000,
          deviceFingerprint: fp
        })
      });
      const lic = await res.json();
      await licMod.acceptAndStoreServerLicense(lic);
      localStorage.setItem('ferty_auth_token', 'tok-browser-step3');
    });

    // 2. Passer hors-ligne et exécuter ventes/dettes/dépense + vérification IndexedDB
    await context.setOffline(true);

    const offlineStep = await page.evaluate(async () => {
      const orderMod = await import('/src/services/orderStorageService.ts');
      const syncMod = await import('/src/services/offlineSyncService.ts');
      const idbMod = await import('/src/services/indexedDbService.ts');
      const plansMod = await import('/src/config/plans.ts');

      const sub = {
        ...plansMod.createInitialSubscription(),
        planId: 'BUSINESS',
        status: 'ACTIVE',
        currentPeriodExpiresAt: Date.now() + 30 * 86400000
      };

      const product = {
        id: 'prod-idb-huil',
        boutiqueId: 'btk-idb-1',
        name: 'Huile Mayor 1L',
        barcode: '61500099',
        sku: 'HUIL1',
        category: 'Alimentation',
        unit: 'bouteille',
        purchasePrice: 950,
        sellingPrice: 1200,
        wholesalePrice: 1100,
        minStockQuantity: 5,
        currentStock: 30,
        isArchived: false,
        updatedAt: Date.now()
      };

      const customer = {
        id: 'cust-idb-marie',
        name: 'Maman Marie',
        phone: '+237 699 00 11 22',
        address: 'Douala',
        creditLimit: 50000,
        currentDebt: 2000
      };

      // A. Vente à crédit sans client -> refusée
      const rejectedNoCust = orderMod.recordConfirmedLocalSale({
        cart: [{ product, quantity: 1, isWholesale: false, unitPrice: 1200, lineTotal: 1200 }],
        cartSubtotal: 1200,
        cartDiscountAmount: 0,
        cartFinalTotal: 1200,
        paymentMethod: 'CREDIT',
        amountTendered: 0,
        amountPaid: 0,
        changeGiven: 0,
        selectedCustomer: null,
        currentBoutiqueId: 'btk-idb-1',
        cashierName: 'Paul',
        subscription: sub,
        currentProducts: [product],
        currentCustomers: [customer]
      });

      // B. Vente à crédit avec client + même produit deux fois dans le panier (2 + 4 = 6)
      const creditOk = orderMod.recordConfirmedLocalSale({
        cart: [
          { product, quantity: 2, isWholesale: false, unitPrice: 1200, lineTotal: 2400 },
          { product, quantity: 4, isWholesale: true, unitPrice: 1100, lineTotal: 4400 }
        ],
        cartSubtotal: 6800,
        cartDiscountAmount: 0,
        cartFinalTotal: 6800,
        paymentMethod: 'CREDIT',
        amountTendered: 0,
        amountPaid: 0,
        changeGiven: 0,
        selectedCustomer: customer,
        currentBoutiqueId: 'btk-idb-1',
        cashierName: 'Paul',
        subscription: sub,
        currentProducts: [product],
        currentCustomers: [customer]
      });

      // C. Remboursement partiel + nouveau produit/client + dépense hors-ligne
      const repayRes = orderMod.recordCustomerDebtRepayment({
        customer: creditOk.updatedCustomer,
        amount: 1800,
        boutiqueId: 'btk-idb-1',
        recordedBy: 'Paul',
        currentCustomers: creditOk.updatedCustomers
      });

      const extraProduct = {
        id: 'prod-idb-savon',
        boutiqueId: 'btk-idb-1',
        name: 'Savon Azur',
        barcode: '61500123',
        sku: 'SAV1',
        category: 'Hygiène',
        unit: 'pièce',
        purchasePrice: 300,
        sellingPrice: 500,
        wholesalePrice: 450,
        minStockQuantity: 5,
        currentStock: 10,
        isArchived: false,
        updatedAt: Date.now()
      };
      await idbMod.idbPutRecord(idbMod.STORES.PRODUCTS, extraProduct);
      syncMod.enqueueOfflineOperation('PRODUCT', 'CREATE', extraProduct);

      const extraCustomer = {
        id: 'cust-idb-paul',
        boutiqueId: 'btk-idb-1',
        name: 'Client Paul',
        phone: '+237 677 55 44 33',
        address: 'Douala',
        creditLimit: 25000,
        currentDebt: 0
      };
      await idbMod.idbPutRecord(idbMod.STORES.CUSTOMERS, extraCustomer);
      syncMod.enqueueOfflineOperation('CUSTOMER', 'CREATE', extraCustomer);

      const expense = {
        id: 'exp-idb-1',
        boutiqueId: 'btk-idb-1',
        category: 'Énergie',
        description: 'Crédit compteur Eneo',
        amount: 5000,
        paymentMethod: 'CASH',
        cashierName: 'Paul',
        createdAt: Date.now()
      };
      await idbMod.idbPutRecord(idbMod.STORES.EXPENSES, expense);
      syncMod.enqueueOfflineOperation('EXPENSE', 'CREATE', expense);

      // Attendre fin des écritures IDB asynchrones
      await new Promise(r => setTimeout(r, 150));

      const idbQueue = await idbMod.idbGetAllRecords(idbMod.STORES.SYNC_QUEUE);
      const idbSales = await idbMod.idbGetAllRecords(idbMod.STORES.SALES);
      const idbProducts = await idbMod.idbGetAllRecords(idbMod.STORES.PRODUCTS);
      const idbCustomers = await idbMod.idbGetAllRecords(idbMod.STORES.CUSTOMERS);

      return {
        rejectedCode: rejectedNoCust.errorCode,
        creditSuccess: creditOk.success,
        balanceDue: creditOk.sale?.balanceDue,
        stockAfterSale: creditOk.updatedProducts?.[0]?.currentStock,
        debtAfterRepay: repayRes.updatedCustomer.currentDebt,
        idbQueueTypes: idbQueue.map(q => q.entityType),
        idbSalesCount: idbSales.length,
        idbProdStock: idbProducts[0]?.currentStock,
        idbCustDebt: idbCustomers[0]?.currentDebt
      };
    });

    assert(offlineStep.rejectedCode === 'CUSTOMER_REQUIRED_FOR_CREDIT', '1. Navigateur refuse vente crédit sans client');
    assert(offlineStep.creditSuccess === true && offlineStep.balanceDue === 6800, '2. Vente à crédit enregistrée avec balanceDue = 6 800');
    assert(offlineStep.stockAfterSale === 24 && offlineStep.idbProdStock === 24, '3. Stock décrémenté une seule fois (30 - (2 + 4) = 24) en mémoire et IndexedDB');
    assert(offlineStep.debtAfterRepay === 7000 && offlineStep.idbCustDebt === 7000, '4. Dette client (2 000 + 6 800 - 1 800 = 7 000) persistée dans IndexedDB');
    assert(
      ['SALE', 'PRODUCT', 'CUSTOMER', 'DEBT_PAYMENT', 'EXPENSE'].every(t => offlineStep.idbQueueTypes.includes(t)),
      '5. File IndexedDB contient SALE, PRODUCT, CUSTOMER, DEBT_PAYMENT et EXPENSE'
    );

    // 3. Reconnecter en ligne, simuler un rechargement en vidant localStorage queue pour prouver la lecture IndexedDB
    await context.setOffline(false);
    await page.reload({ waitUntil: 'domcontentloaded' });

    const failThenRetryStep = await page.evaluate(async () => {
      localStorage.removeItem('ferty_offline_sync_queue');
      const syncMod = await import('/src/services/offlineSyncService.ts');
      const hydrated = await syncMod.hydrateOfflineQueueFromIndexedDB();
      const firstFail = await syncMod.processSyncQueue();
      const afterFail = syncMod.getOfflineQueue();
      return {
        hydratedCount: hydrated.length,
        firstFailCount: firstFail.failed,
        allMarkedFailedWithRetry: afterFail.every(q => q.status === 'FAILED' && q.retryCount === 1)
      };
    });

    assert(failThenRetryStep.hydratedCount >= 5, '6. Hydratation après rechargement recharge la file depuis IndexedDB');
    assert(
      failThenRetryStep.firstFailCount >= 5 && failThenRetryStep.allMarkedFailedWithRetry === true,
      '7. Échec HTTP 503 passe la file à FAILED avec retryCount = 1'
    );

    // Rétablir le serveur et relancer processSyncQueue
    simulateSyncOutage = false;

    const retrySuccessStep = await page.evaluate(async () => {
      const syncMod = await import('/src/services/offlineSyncService.ts');
      const idbMod = await import('/src/services/indexedDbService.ts');
      const retryRes = await syncMod.processSyncQueue({ forceRetryFailed: true });
      await new Promise(r => setTimeout(r, 150));
      const idbQueueAfter = await idbMod.idbGetAllRecords(idbMod.STORES.SYNC_QUEUE);
      const idbSalesAfter = await idbMod.idbGetAllRecords(idbMod.STORES.SALES);
      const idbProdsAfter = await idbMod.idbGetAllRecords(idbMod.STORES.PRODUCTS);
      const reconciledProd = idbProdsAfter.find(p => p.id === 'prod-idb-huil');
      return {
        synced: retryRes.synced,
        failed: retryRes.failed,
        allQueueSyncedInIdb: idbQueueAfter.every(q => q.status === 'SYNCED'),
        saleSyncedInIdb: idbSalesAfter[0]?.syncStatus === 'SYNCED',
        reconciledStockInIdb: reconciledProd?.currentStock
      };
    });

    assert(
      retrySuccessStep.synced >= 5 &&
        retrySuccessStep.failed === 0 &&
        retrySuccessStep.allQueueSyncedInIdb === true &&
        retrySuccessStep.saleSyncedInIdb === true &&
        retrySuccessStep.reconciledStockInIdb === 22 &&
        syncedByServer.size === retrySuccessStep.synced,
      '8. Nouvelle tentative réussie : opérations IndexedDB + vente SYNCED sans doublon et stock réconcilié (22)'
    );
  } finally {
    await browser.close();
    await vite.close();
    await new Promise(resolve => server.close(resolve));
  }

  console.log('\n================================================================');
  console.log(`RÉSULTAT TEST NAVIGATEUR ÉTAPE 3 : ${passed} RÉUSSIS, ${failed} ÉCHECS`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runBrowserSalesAndIdbTest().catch(err => {
  console.error('Erreur fatale test navigateur Étape 3:', err);
  process.exit(1);
});
