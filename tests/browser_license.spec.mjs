/**
 * FERTY - Test Navigateur Réel (Chromium Headless via Playwright + Web Crypto API)
 *
 * Exécuté dans un VRAI navigateur Chromium (pas sous Node) pour prouver que :
 * 1. Avant émission serveur, verifyOfflineLicense() et recordConfirmedLocalSale() refusent la vente.
 * 2. Le client obtient une licence signée par le serveur, vérifie la signature Ed25519
 *    via window.crypto.subtle (SubtleCrypto) et stocke la licence dans localStorage.
 * 3. Toute signature vide ou générée par une clé pirate est rejetée dans le navigateur.
 * 4. En mode HORS-LIGNE réel du navigateur (context.setOffline(true), navigator.onLine === false),
 *    verifyStoredLicenseWithWebCrypto(), verifyOfflineLicense() et recordConfirmedLocalSale()
 *    fonctionnent et enregistrent la vente avec succès.
 * 5. Toute altération de ferty_offline_license dans localStorage, manipulation d'horloge
 *    ou changement de boutique bloque immédiatement l'encaissement.
 */

import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import { createRequire } from 'module';
import express from 'express';
import { createServer as createViteServer } from 'vite';

const require = createRequire(import.meta.url);

function loadPlaywright() {
  const candidates = [
    'playwright',
    '/usr/local/share/bun-global/node_modules/playwright'
  ];
  for (const modPath of candidates) {
    try {
      return require(modPath);
    } catch (_) {}
  }
  throw new Error('Playwright introuvable pour exécuter le test navigateur.');
}

function findChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH && fs.existsSync(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }
  const bundled = '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';
  if (fs.existsSync(bundled)) return bundled;
  return undefined;
}

let passed = 0;
let failed = 0;

function assert(cond, desc) {
  if (cond) {
    console.log(`  ✓ PASS [Browser]: ${desc}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL [Browser]: ${desc}`);
    failed++;
  }
}

async function runBrowserTest() {
  console.log('================================================================');
  console.log('FERTY ÉTAPE 2 - TEST EN ENVIRONNEMENT NAVIGATEUR RÉEL (CHROMIUM)');
  console.log('================================================================\n');

  // 1. Générer la paire Ed25519 côté serveur (clé privée JAMAIS envoyée au navigateur)
  const serverKeyPair = crypto.generateKeyPairSync('ed25519');
  const serverPrivDer = serverKeyPair.privateKey.export({ type: 'pkcs8', format: 'der' });
  const serverPubB64 = serverKeyPair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');

  const rogueKeyPair = crypto.generateKeyPairSync('ed25519');
  const roguePrivKey = rogueKeyPair.privateKey;

  // Injecter la clé publique de test dans Vite (en dev/test uniquement)
  process.env.VITE_TEST_ED25519_PUBLIC_KEY = serverPubB64;

  const testApp = express();
  testApp.use(express.json());

  // Route serveur imitant exactement la signature de /api/license/issue
  testApp.post('/api/__test/issue-license', (req, res) => {
    const { boutiqueId, planId, status, expiresAt, deviceFingerprint } = req.body || {};
    const now = Date.now();
    const nonce = crypto.randomBytes(16).toString('hex');
    const cleanExpiresAt = Number(expiresAt || now + 30 * 86400000);
    const payload = `${boutiqueId}|${planId}|${status}|${cleanExpiresAt}|${deviceFingerprint}|${nonce}`;
    const privKeyObj = crypto.createPrivateKey({ key: serverPrivDer, format: 'der', type: 'pkcs8' });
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

  // Route retournant volontairement une fausse signature produite par une clé pirate
  testApp.post('/api/__test/rogue-license', (req, res) => {
    const { boutiqueId, planId, status, expiresAt, deviceFingerprint } = req.body || {};
    const now = Date.now();
    const nonce = crypto.randomBytes(16).toString('hex');
    const cleanExpiresAt = Number(expiresAt || now + 30 * 86400000);
    const payload = `${boutiqueId}|${planId}|${status}|${cleanExpiresAt}|${deviceFingerprint}|${nonce}`;
    const signature = crypto.sign(null, Buffer.from(payload, 'utf8'), roguePrivKey).toString('base64');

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

    // Charger les modules TypeScript réels compilés par Vite dans Chromium
    const initResults = await page.evaluate(async () => {
      localStorage.clear();

      const licenseMod = await import('/src/services/offlineLicenseService.ts');
      const orderMod = await import('/src/services/orderStorageService.ts');
      const plansMod = await import('/src/config/plans.ts');
      const keysMod = await import('/src/config/cryptoKeys.ts');

      // Vérifier l'environnement navigateur réel
      const isRealBrowser = typeof window !== 'undefined' && typeof window.crypto?.subtle !== 'undefined' && typeof process === 'undefined';

      const sub = {
        ...plansMod.createInitialSubscription(),
        planId: 'BUSINESS',
        status: 'ACTIVE',
        currentPeriodExpiresAt: Date.now() + 20 * 86400000
      };

      // 1. Avant licence serveur : aucune signature locale, ventes refusées
      const beforeCheck = licenseMod.verifyOfflineLicense(sub, 'btk-browser-1');
      const testCart = [{
        product: {
          id: 'p-1',
          boutiqueId: 'btk-browser-1',
          name: 'Riz Parfumé 5kg',
          barcode: '6150001',
          sku: 'RIZ-5',
          category: 'Alimentation',
          unit: 'sac',
          purchasePrice: 3500,
          sellingPrice: 4500,
          wholesalePrice: 4200,
          minStockQuantity: 5,
          currentStock: 20,
          isArchived: false,
          updatedAt: Date.now()
        },
        quantity: 1,
        isWholesale: false,
        unitPrice: 4500,
        lineTotal: 4500
      }];

      const saleBeforeLicense = orderMod.recordConfirmedLocalSale({
        cart: testCart,
        cartSubtotal: 4500,
        cartDiscountAmount: 0,
        cartFinalTotal: 4500,
        paymentMethod: 'CASH',
        amountTendered: 5000,
        changeGiven: 500,
        selectedCustomer: null,
        currentBoutiqueId: 'btk-browser-1',
        cashierName: 'Aline',
        cashierRole: 'CASHIER',
        subscription: sub
      });

      // 2. Tester rejet de signature vide et rejet de signature pirate via WebCrypto
      const fp = licenseMod.getOrCreateDeviceFingerprint();
      const emptySigRes = await licenseMod.acceptAndStoreServerLicense({
        boutiqueId: 'btk-browser-1',
        planId: 'BUSINESS',
        status: 'ACTIVE',
        issuedAt: Date.now(),
        expiresAt: sub.currentPeriodExpiresAt,
        nonce: 'n-empty',
        deviceFingerprint: fp,
        signature: ''
      });

      const rogueResp = await fetch('/api/__test/rogue-license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          boutiqueId: 'btk-browser-1',
          planId: 'BUSINESS',
          status: 'ACTIVE',
          expiresAt: sub.currentPeriodExpiresAt,
          deviceFingerprint: fp
        })
      });
      const rogueLic = await rogueResp.json();
      const rogueRes = await licenseMod.acceptAndStoreServerLicense(rogueLic);

      // 3. Obtenir la vraie licence signée par le serveur et la vérifier via SubtleCrypto dans Chromium
      const issueResp = await fetch('/api/__test/issue-license', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          boutiqueId: 'btk-browser-1',
          planId: 'BUSINESS',
          status: 'ACTIVE',
          expiresAt: sub.currentPeriodExpiresAt,
          deviceFingerprint: fp
        })
      });
      const validServerLic = await issueResp.json();
      const acceptValidRes = await licenseMod.acceptAndStoreServerLicense(validServerLic);

      // Vérifier qu'aucune clé privée n'est présente dans localStorage
      const storageDump = JSON.stringify(localStorage);

      return {
        isRealBrowser,
        publicKeyUsed: keysMod.getActiveEd25519PublicKeySpki(),
        beforeCanOperate: beforeCheck.canOperate,
        saleBeforeSuccess: saleBeforeLicense.success,
        emptySigOk: emptySigRes.ok,
        rogueOk: rogueRes.ok,
        acceptValidOk: acceptValidRes.ok,
        hasPrivateKeyLeak: storageDump.includes('PRIVATE KEY') || storageDump.includes('privateKey'),
        storedLicenseHasSig: Boolean(licenseMod.getStoredLicense()?.signature)
      };
    });

    assert(initResults.isRealBrowser === true, '1. Exécution confirmée dans un vrai navigateur Chromium (SubtleCrypto présent, Node process absent)');
    assert(initResults.beforeCanOperate === false, '2. Avant licence serveur, verifyOfflineLicense() refuse l’accès opérationnel');
    assert(initResults.saleBeforeSuccess === false, '3. Avant licence serveur, aucune vente ne peut être encaissée');
    assert(initResults.emptySigOk === false, '4. Le navigateur rejette toute licence sans signature');
    assert(initResults.rogueOk === false, '5. WebCrypto SubtleCrypto Ed25519 rejette une signature pirate dans le navigateur');
    assert(initResults.acceptValidOk === true && initResults.storedLicenseHasSig === true, '6. Licence serveur vérifiée par SubtleCrypto Ed25519 et stockée dans localStorage');
    assert(initResults.hasPrivateKeyLeak === false, '7. Aucune clé privée dans localStorage navigateur');

    // 4. BASCULEMENT EN MODE HORS-LIGNE RÉEL DANS CHROMIUM
    await context.setOffline(true);

    const offlineResults = await page.evaluate(async () => {
      const licenseMod = await import('/src/services/offlineLicenseService.ts');
      const orderMod = await import('/src/services/orderStorageService.ts');
      const plansMod = await import('/src/config/plans.ts');

      const browserSaysOffline = navigator.onLine === false;

      // Re-vérification asynchrone SubtleCrypto hors-ligne (ex: au démarrage sans réseau)
      const webCryptoReverify = await licenseMod.verifyStoredLicenseWithWebCrypto();

      const sub = {
        ...plansMod.createInitialSubscription(),
        planId: 'BUSINESS',
        status: 'ACTIVE',
        currentPeriodExpiresAt: Date.now() + 20 * 86400000
      };

      const checkOffline = licenseMod.verifyOfflineLicense(sub, 'btk-browser-1');
      const saleOffline = orderMod.recordConfirmedLocalSale({
        cart: [{
          product: {
            id: 'p-1',
            boutiqueId: 'btk-browser-1',
            name: 'Riz Parfumé 5kg',
            barcode: '6150001',
            sku: 'RIZ-5',
            category: 'Alimentation',
            unit: 'sac',
            purchasePrice: 3500,
            sellingPrice: 4500,
            wholesalePrice: 4200,
            minStockQuantity: 5,
            currentStock: 20,
            isArchived: false,
            updatedAt: Date.now()
          },
          quantity: 2,
          isWholesale: false,
          unitPrice: 4500,
          lineTotal: 9000
        }],
        cartSubtotal: 9000,
        cartDiscountAmount: 0,
        cartFinalTotal: 9000,
        paymentMethod: 'CASH',
        amountTendered: 10000,
        changeGiven: 1000,
        selectedCustomer: null,
        currentBoutiqueId: 'btk-browser-1',
        cashierName: 'Aline',
        cashierRole: 'CASHIER',
        subscription: sub
      });

      // Test isolation boutique différente
      const otherBoutiqueCheck = licenseMod.verifyOfflineLicense(sub, 'btk-autre-2');

      // Test falsification du planId dans localStorage (tentative de passer à PRO sans signature)
      const rawLic = JSON.parse(localStorage.getItem('ferty_offline_license'));
      const backupRaw = JSON.stringify(rawLic);
      rawLic.planId = 'PRO';
      localStorage.setItem('ferty_offline_license', JSON.stringify(rawLic));
      const tamperedCheck = licenseMod.verifyOfflineLicense(sub, 'btk-browser-1');
      const saleTampered = orderMod.recordConfirmedLocalSale({
        cart: [{
          product: {
            id: 'p-1',
            boutiqueId: 'btk-browser-1',
            name: 'Riz',
            barcode: '6150001',
            sku: 'RIZ-5',
            category: 'Alimentation',
            unit: 'sac',
            purchasePrice: 3500,
            sellingPrice: 4500,
            wholesalePrice: 4200,
            minStockQuantity: 5,
            currentStock: 20,
            isArchived: false,
            updatedAt: Date.now()
          },
          quantity: 1,
          isWholesale: false,
          unitPrice: 4500,
          lineTotal: 4500
        }],
        cartSubtotal: 4500,
        cartDiscountAmount: 0,
        cartFinalTotal: 4500,
        paymentMethod: 'CASH',
        amountTendered: 4500,
        changeGiven: 0,
        selectedCustomer: null,
        currentBoutiqueId: 'btk-browser-1',
        cashierName: 'Aline',
        cashierRole: 'CASHIER',
        subscription: sub
      });

      // Restaurer et tester anti-rollback d'horloge
      localStorage.setItem('ferty_offline_license', backupRaw);
      localStorage.setItem('ferty_last_valid_clock', String(Date.now() + 2 * 3600 * 1000));
      const clockCheck = licenseMod.verifyOfflineLicense(sub, 'btk-browser-1');

      return {
        browserSaysOffline,
        webCryptoReverify,
        checkOfflineCanOperate: checkOffline.canOperate,
        saleOfflineSuccess: saleOffline.success,
        saleOfflineLocalConfirmed: saleOffline.localConfirmed,
        saleOfflineTotal: saleOffline.sale?.finalTotal,
        otherBoutiqueCanOperate: otherBoutiqueCheck.canOperate,
        tamperedCanOperate: tamperedCheck.canOperate,
        tamperedFlag: tamperedCheck.isTampered,
        saleTamperedSuccess: saleTampered.success,
        clockManipulated: clockCheck.isClockManipulated,
        clockCanOperate: clockCheck.canOperate
      };
    });

    assert(offlineResults.browserSaysOffline === true, '8. Navigateur Chromium basculé en mode hors-ligne réel (navigator.onLine === false)');
    assert(offlineResults.webCryptoReverify === true, '9. Re-vérification Ed25519 SubtleCrypto réussie hors-ligne');
    assert(offlineResults.checkOfflineCanOperate === true, '10. verifyOfflineLicense() autorise les opérations hors-ligne dans le navigateur');
    assert(
      offlineResults.saleOfflineSuccess === true &&
        offlineResults.saleOfflineLocalConfirmed === true &&
        offlineResults.saleOfflineTotal === 9000,
      '11. Encaissement POS hors-ligne réussi dans Chromium (9 000 FCFA enregistrés)'
    );
    assert(offlineResults.otherBoutiqueCanOperate === false, '12. Licence de la boutique 1 refusée pour une boutique tierce');
    assert(
      offlineResults.tamperedCanOperate === false &&
        offlineResults.tamperedFlag === true &&
        offlineResults.saleTamperedSuccess === false,
      '13. Altération du forfait dans localStorage détectée et vente bloquée immédiatement'
    );
    assert(
      offlineResults.clockManipulated === true && offlineResults.clockCanOperate === false,
      '14. Retour d’horloge détecté dans le navigateur et accès suspendu'
    );
  } finally {
    await browser.close();
    await vite.close();
    await new Promise(resolve => server.close(resolve));
  }

  console.log('\n================================================================');
  console.log(`RÉSULTAT TEST NAVIGATEUR CHROMIUM : ${passed} RÉUSSIS, ${failed} ÉCHECS`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runBrowserTest().catch(err => {
  console.error('Erreur fatale test navigateur Chromium:', err);
  process.exit(1);
});
