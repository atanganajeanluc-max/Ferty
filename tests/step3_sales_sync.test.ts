/**
 * FERTY - Suite de Tests Étape 3 : Données de Vente, Crédits, Multi-Téléphones,
 *         Isolation 2 Boutiques & Refus d'écriture JSON en Production
 *
 * Vérifie :
 * 1. Vente à crédit : client obligatoire (refus si absent), balanceDue enregistré, dette client incrémentée.
 * 2. Décrémentation du stock UNE SEULE FOIS, même avec plusieurs lignes du même produit (détail + gros).
 * 3. Remboursement de dette client + mise en file hors-ligne idempotente.
 * 4. Deux téléphones d'une même boutique vendant le même produit hors-ligne :
 *    le stock final compte les deux ventes (20 - 3 - 4 = 13).
 * 5. Deux boutiques distinctes sur /api/sync/batch : aucune ne peut lire ou modifier les données de l'autre
 *    (ni par boutiqueId, ni par collision d'identifiants produit/client/vente/dette/dépense).
 * 6. En production (NODE_ENV=production) sans Supabase ou en panne :
 *    HTTP 503, aucune écriture JSON, opérations conservées en attente côté client.
 */

import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import app, {
  getIsolatedTestTenantSnapshot,
  loadEd25519KeysFromEnv,
  persistTenantStoreToDisk,
  registerIsolatedTestSyncContext,
  signLicenseEd25519
} from '../server';
import { createInitialSubscription, SubscriptionState } from '../src/config/plans';
import {
  acceptAndStoreServerLicense,
  buildLicensePayload,
  getOrCreateDeviceFingerprint,
  OfflineLicense
} from '../src/services/offlineLicenseService';
import {
  clearOfflineQueueCache,
  enqueueOfflineOperation,
  getOfflineQueue,
  processSyncQueue,
  resetOfflineQueueMemoryCache,
  setSimulatedOffline
} from '../src/services/offlineSyncService';
import {
  getStoredSales,
  recordConfirmedLocalSale,
  recordCustomerDebtRepayment
} from '../src/services/orderStorageService';
import { CartItem, Customer, Expense, Product } from '../src/types';

let passed = 0;
let failed = 0;

function assert(cond: boolean, desc: string) {
  if (cond) {
    console.log(`  ✓ PASS: ${desc}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${desc}`);
    failed++;
  }
}

// Polyfill localStorage en Node
const memMap = new Map<string, string>();
(globalThis as any).localStorage = {
  get length() {
    return memMap.size;
  },
  clear() {
    memMap.clear();
  },
  getItem(k: string) {
    return memMap.has(k) ? memMap.get(k)! : null;
  },
  key(i: number) {
    return Array.from(memMap.keys())[i] ?? null;
  },
  removeItem(k: string) {
    memMap.delete(k);
  },
  setItem(k: string, v: string) {
    memMap.set(k, String(v));
  }
};

async function issueTestLicense(btkId: string, sub: SubscriptionState) {
  const unsigned: Omit<OfflineLicense, 'signature'> = {
    boutiqueId: btkId,
    planId: sub.planId,
    status: sub.status,
    issuedAt: Date.now(),
    expiresAt: sub.currentPeriodExpiresAt,
    nonce: crypto.randomBytes(12).toString('hex'),
    deviceFingerprint: getOrCreateDeviceFingerprint()
  };
  await acceptAndStoreServerLicense({
    ...unsigned,
    signature: signLicenseEd25519(buildLicensePayload(unsigned))
  });
}

async function runTests() {
  console.log('================================================================');
  console.log('FERTY ÉTAPE 3 - TESTS VENTES, MULTI-TÉLÉPHONES, 2 BOUTIQUES & PROD');
  console.log('================================================================\n');

  memMap.clear();
  clearOfflineQueueCache();
  setSimulatedOffline(true);

  const pair = crypto.generateKeyPairSync('ed25519');
  process.env.FERTY_ED25519_PRIVATE_KEY = pair.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
  process.env.FERTY_TEST_ED25519_PUBLIC_KEY = pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  loadEd25519KeysFromEnv();

  const sub: SubscriptionState = {
    ...createInitialSubscription(),
    planId: 'BUSINESS',
    status: 'ACTIVE',
    currentPeriodExpiresAt: Date.now() + 30 * 86400000
  };

  const btkId = 'btk-step3-1';
  const tenantId = 'tenant-step3-1';
  await issueTestLicense(btkId, sub);

  const prodA: Product = {
    id: 'prod-riz-50',
    boutiqueId: btkId,
    name: 'Riz Parfumé 50kg',
    barcode: '61500050',
    sku: 'RIZ50',
    category: 'Alimentation',
    unit: 'sac',
    purchasePrice: 18000,
    sellingPrice: 22000,
    wholesalePrice: 21000,
    minStockQuantity: 3,
    currentStock: 20,
    isArchived: false,
    updatedAt: Date.now()
  };

  const custJean: Customer = {
    id: 'cust-jean-1',
    name: 'Papa Jean',
    phone: '+237 677 11 22 33',
    address: 'Yaoundé',
    creditLimit: 200000,
    currentDebt: 5000
  };

  // BLOC 1 : Vente à crédit sans client refusée
  console.log('--- BLOC 1 : Règles strictes de vente à crédit ---');
  const creditNoCustomer = recordConfirmedLocalSale({
    cart: [{ product: prodA, quantity: 1, isWholesale: false, unitPrice: 22000, lineTotal: 22000 }],
    cartSubtotal: 22000,
    cartDiscountAmount: 0,
    cartFinalTotal: 22000,
    paymentMethod: 'CREDIT',
    amountTendered: 0,
    amountPaid: 0,
    changeGiven: 0,
    selectedCustomer: null,
    currentBoutiqueId: btkId,
    cashierName: 'Aline',
    subscription: sub,
    currentProducts: [prodA],
    currentCustomers: [custJean]
  });

  assert(
    creditNoCustomer.success === false && creditNoCustomer.errorCode === 'CUSTOMER_REQUIRED_FOR_CREDIT',
    '1. Vente à crédit sans client refusée (CUSTOMER_REQUIRED_FOR_CREDIT)'
  );

  // BLOC 2 : Vente à crédit avec client + cumul lignes détail/gros sur le même produit
  console.log('\n--- BLOC 2 : Décrémentation unique du stock & mise à jour dette client ---');
  const mixedCart: CartItem[] = [
    { product: prodA, quantity: 2, isWholesale: false, unitPrice: 22000, lineTotal: 44000 },
    { product: prodA, quantity: 3, isWholesale: true, unitPrice: 21000, lineTotal: 63000 }
  ];
  const creditWithCustomer = recordConfirmedLocalSale({
    cart: mixedCart,
    cartSubtotal: 107000,
    cartDiscountAmount: 0,
    cartFinalTotal: 107000,
    paymentMethod: 'CREDIT',
    amountTendered: 0,
    amountPaid: 0,
    changeGiven: 0,
    selectedCustomer: custJean,
    currentBoutiqueId: btkId,
    cashierName: 'Aline',
    subscription: sub,
    currentProducts: [prodA],
    currentCustomers: [custJean]
  });

  assert(creditWithCustomer.success === true, '2. Vente à crédit avec client enregistrée avec succès');
  assert(
    creditWithCustomer.sale?.balanceDue === 107000 && creditWithCustomer.sale?.amountPaid === 0,
    '3. balanceDue = 107 000 FCFA et amountPaid = 0 FCFA enregistrés sur la vente'
  );
  assert(
    creditWithCustomer.updatedCustomer?.currentDebt === 112000,
    '4. Dette du client augmentée exactement (5 000 + 107 000 = 112 000 FCFA)'
  );
  assert(
    creditWithCustomer.updatedProducts?.[0].currentStock === 15,
    '5. Stock décrémenté UNE SEULE FOIS sur cumul (20 - (2 + 3) = 15 sacs)'
  );

  const queueAfterCredit = getOfflineQueue();
  assert(
    queueAfterCredit.some(q => q.entityType === 'SALE' && q.entityId === creditWithCustomer.sale?.id) &&
      !queueAfterCredit.some(q => q.entityType === 'PRODUCT'),
    '6. File hors-ligne envoie l’opération SALE atomique (sans écrasement aveugle PRODUCT)'
  );

  // BLOC 3 : Remboursement de dette + dépense + anti-doublon
  console.log('\n--- BLOC 3 : Remboursement dette, dépense et anti-doublon ---');
  const updatedCust = creditWithCustomer.updatedCustomer!;
  const repayRes = recordCustomerDebtRepayment({
    customer: updatedCust,
    amount: 12000,
    boutiqueId: btkId,
    recordedBy: 'Aline',
    currentCustomers: creditWithCustomer.updatedCustomers
  });
  assert(
    repayRes.updatedCustomer.currentDebt === 100000,
    '7. Remboursement réduit la dette exactement (112 000 - 12 000 = 100 000 FCFA)'
  );

  const exp: Expense = {
    id: 'exp-step3-1',
    boutiqueId: btkId,
    category: 'Transport',
    description: 'Livraison sacs de riz',
    amount: 3500,
    paymentMethod: 'CASH',
    cashierName: 'Aline',
    createdAt: Date.now()
  };
  enqueueOfflineOperation('EXPENSE', 'CREATE', exp);
  const qLenBeforeDup = getOfflineQueue().length;
  enqueueOfflineOperation('SALE', 'CREATE', creditWithCustomer.sale);
  enqueueOfflineOperation('EXPENSE', 'CREATE', exp);
  const qLenAfterDup = getOfflineQueue().length;
  assert(qLenBeforeDup === qLenAfterDup, '8. Ré-enfilage SALE/EXPENSE ne crée aucun doublon dans la file');

  // BLOC 4 : Échec réseau -> statut FAILED avec retryCount -> reprise sur /api/sync/batch réel
  console.log('\n--- BLOC 4 : Nouvelle tentative sur FAILED & synchro HTTP réelle (/api/sync/batch) ---');
  const token = registerIsolatedTestSyncContext(
    {
      id: tenantId,
      name: 'Alimentation Step 3',
      subscription: sub,
      boutiques: [{ id: btkId, name: 'Boutique Principale' }],
      products: [{ ...prodA }],
      customers: [{ ...custJean, boutiqueId: btkId }],
      sales: [],
      syncedOpIds: []
    },
    {
      userId: 'u-cashier-1',
      username: 'aline_caisse',
      role: 'CASHIER',
      boutiqueId: btkId,
      tenantId
    }
  );
  memMap.set('ferty_auth_token', token);

  setSimulatedOffline(false);
  const originalFetch = globalThis.fetch;

  (globalThis as any).fetch = async () =>
    ({
      ok: false,
      status: 503,
      json: async () => ({ error: 'Service indisponible' })
    }) as any;

  const firstAttempt = await processSyncQueue();
  const queueAfterFail = getOfflineQueue();
  assert(
    firstAttempt.failed === qLenAfterDup &&
      queueAfterFail.every(q => q.status === 'FAILED' && q.retryCount === 1),
    '9. Après panne HTTP 503, toutes les opérations passent FAILED avec retryCount = 1'
  );

  (globalThis as any).fetch = originalFetch;
  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  (globalThis as any).fetch = (input: any, init?: any) => {
    const url = typeof input === 'string' && input.startsWith('/') ? `${baseUrl}${input}` : input;
    return originalFetch(url, init);
  };

  try {
    const retryAttempt = await processSyncQueue({ forceRetryFailed: true });
    const queueAfterRetry = getOfflineQueue();
    const tenantSnap = getIsolatedTestTenantSnapshot(tenantId);
    const localSalesAfterSync = getStoredSales();

    assert(
      retryAttempt.synced === qLenAfterDup &&
        retryAttempt.failed === 0 &&
        queueAfterRetry.every(q => q.status === 'SYNCED'),
      '10. Nouvelle tentative automatique synchronise toutes les opérations FAILED vers /api/sync/batch'
    );
    assert(
      tenantSnap?.sales.length === 1 &&
        tenantSnap?.products?.length === 1 &&
        tenantSnap?.products?.[0].currentStock === 15 &&
        tenantSnap?.customers?.length === 1 &&
        tenantSnap?.customers?.[0].currentDebt === 100000 &&
        tenantSnap?.debtPayments?.length === 1 &&
        tenantSnap?.expenses?.length === 1,
      '11. Serveur a calculé et persisté exactement vente crédit, stock unique (15), dette (100 000), remboursement et dépense'
    );
    assert(
      localSalesAfterSync[0]?.syncStatus === 'SYNCED',
      '12. Vente locale marquée SYNCED après confirmation serveur'
    );

    const replayRes = await originalFetch(`${baseUrl}/api/sync/batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ operations: queueAfterRetry })
    });
    const replayJson = await replayRes.json();
    const tenantSnapAfterReplay = getIsolatedTestTenantSnapshot(tenantId);
    assert(
      replayRes.ok &&
        replayJson.processed.every((p: any) => p.status === 'SYNCED') &&
        tenantSnapAfterReplay?.sales.length === 1 &&
        tenantSnapAfterReplay?.products?.[0].currentStock === 15 &&
        tenantSnapAfterReplay?.customers?.[0].currentDebt === 100000 &&
        tenantSnapAfterReplay?.expenses?.length === 1 &&
        tenantSnapAfterReplay?.debtPayments?.length === 1,
      '13. Idempotence serveur : rejouer le lot ne crée aucun doublon ni double décrémentation'
    );

    // =========================================================================
    // BLOC 5 : DEUX TÉLÉPHONES D'UNE MÊME BOUTIQUE HORS-LIGNE SUR LE MÊME PRODUIT
    // =========================================================================
    console.log('\n--- BLOC 5 : Deux téléphones de la même boutique vendant le même produit hors ligne ---');
    const sharedBtk = 'btk-shared-2phones';
    const sharedTenant = 'tenant-shared-2phones';
    const sharedProd: Product = {
      id: 'prod-huile-shared',
      boutiqueId: sharedBtk,
      name: 'Huile Mayor 1L',
      barcode: '61500111',
      sku: 'HUILE1L',
      category: 'Alimentation',
      unit: 'bouteille',
      purchasePrice: 900,
      sellingPrice: 1200,
      wholesalePrice: 1100,
      minStockQuantity: 5,
      currentStock: 20,
      isArchived: false,
      updatedAt: Date.now()
    };

    const tokenPhone1 = registerIsolatedTestSyncContext(
      {
        id: sharedTenant,
        name: 'Supermarché Deux Caisses',
        subscription: sub,
        boutiques: [{ id: sharedBtk, name: 'Caisse Principale' }],
        products: [{ ...sharedProd }],
        customers: [],
        sales: [],
        syncedOpIds: []
      },
      {
        userId: 'u-phone-1',
        username: 'caisse1',
        role: 'CASHIER',
        boutiqueId: sharedBtk,
        tenantId: sharedTenant
      }
    );
    const tokenPhone2 = registerIsolatedTestSyncContext(
      getIsolatedTestTenantSnapshot(sharedTenant)!,
      {
        userId: 'u-phone-2',
        username: 'caisse2',
        role: 'CASHIER',
        boutiqueId: sharedBtk,
        tenantId: sharedTenant
      }
    );

    // Téléphone 1 hors-ligne : vend 3 unités (20 -> 17 local)
    memMap.clear();
    clearOfflineQueueCache();
    setSimulatedOffline(true);
    await issueTestLicense(sharedBtk, sub);
    memMap.set('ferty_auth_token', tokenPhone1);
    const salePhone1 = recordConfirmedLocalSale({
      cart: [{ product: { ...sharedProd }, quantity: 3, isWholesale: false, unitPrice: 1200, lineTotal: 3600 }],
      cartSubtotal: 3600,
      cartDiscountAmount: 0,
      cartFinalTotal: 3600,
      paymentMethod: 'CASH',
      amountTendered: 5000,
      changeGiven: 1400,
      selectedCustomer: null,
      currentBoutiqueId: sharedBtk,
      cashierName: 'Téléphone 1',
      subscription: sub,
      currentProducts: [{ ...sharedProd }],
      currentCustomers: []
    });
    const phone1Snapshot = new Map(memMap);

    // Téléphone 2 hors-ligne : vend 4 unités du MÊME produit (20 -> 16 local)
    memMap.clear();
    clearOfflineQueueCache();
    setSimulatedOffline(true);
    await issueTestLicense(sharedBtk, sub);
    memMap.set('ferty_auth_token', tokenPhone2);
    const salePhone2 = recordConfirmedLocalSale({
      cart: [{ product: { ...sharedProd }, quantity: 4, isWholesale: false, unitPrice: 1200, lineTotal: 4800 }],
      cartSubtotal: 4800,
      cartDiscountAmount: 0,
      cartFinalTotal: 4800,
      paymentMethod: 'CASH',
      amountTendered: 5000,
      changeGiven: 200,
      selectedCustomer: null,
      currentBoutiqueId: sharedBtk,
      cashierName: 'Téléphone 2',
      subscription: sub,
      currentProducts: [{ ...sharedProd }],
      currentCustomers: []
    });
    const phone2Snapshot = new Map(memMap);

    assert(
      salePhone1.success &&
        salePhone2.success &&
        salePhone1.updatedProducts?.[0].currentStock === 17 &&
        salePhone2.updatedProducts?.[0].currentStock === 16,
      '14. Téléphone 1 (20 - 3 = 17) et Téléphone 2 (20 - 4 = 16) enregistrent chacun leur vente hors-ligne'
    );

    // Téléphone 1 revient en ligne et synchronise
    memMap.clear();
    phone1Snapshot.forEach((v, k) => memMap.set(k, v));
    resetOfflineQueueMemoryCache();
    setSimulatedOffline(false);
    const syncP1 = await processSyncQueue();
    const afterP1ServerStock = getIsolatedTestTenantSnapshot(sharedTenant)?.products?.[0]?.currentStock;

    // Téléphone 2 revient en ligne à son tour et synchronise
    memMap.clear();
    phone2Snapshot.forEach((v, k) => memMap.set(k, v));
    resetOfflineQueueMemoryCache();
    setSimulatedOffline(false);
    const syncP2 = await processSyncQueue();
    const phone2LocalProductsAfterSync = JSON.parse(memMap.get('ferty_products') || '[]');
    const afterP2Snap = getIsolatedTestTenantSnapshot(sharedTenant);

    assert(
      syncP1.synced === 1 &&
        afterP1ServerStock === 17 &&
        syncP2.synced === 1 &&
        afterP2Snap?.sales.length === 2 &&
        afterP2Snap?.products?.[0]?.currentStock === 13,
      `15. Après synchro des 2 téléphones, le stock serveur compte LES DEUX ventes (20 - 3 - 4 = ${afterP2Snap?.products?.[0]?.currentStock})`
    );
    assert(
      phone2LocalProductsAfterSync[0]?.currentStock === 13,
      `16. Téléphone 2 est réconcilié automatiquement avec le stock serveur exact (${phone2LocalProductsAfterSync[0]?.currentStock})`
    );

    // =========================================================================
    // BLOC 6 : PREUVE D'ISOLATION STRICTE ENTRE DEUX BOUTIQUES (/api/sync/batch)
    // =========================================================================
    console.log('\n--- BLOC 6 : Preuve avec 2 boutiques distinctes sur /api/sync/batch ---');
    const tokenBoutiqueA = registerIsolatedTestSyncContext(
      {
        id: 'tenant-alpha',
        name: 'Boutique Alpha Douala',
        subscription: sub,
        boutiques: [{ id: 'btk-alpha', name: 'Alpha Akwa' }],
        products: [
          {
            id: 'prod-alpha-1',
            boutiqueId: 'btk-alpha',
            name: 'Sucre Alpha',
            sellingPrice: 900,
            currentStock: 50
          }
        ],
        customers: [
          {
            id: 'cust-alpha-1',
            boutiqueId: 'btk-alpha',
            name: 'Client Alpha',
            phone: '670000001',
            currentDebt: 10000
          }
        ],
        sales: [],
        expenses: [],
        syncedOpIds: []
      },
      {
        userId: 'u-alpha-owner',
        username: 'alpha_owner',
        role: 'OWNER',
        boutiqueId: 'btk-alpha',
        tenantId: 'tenant-alpha'
      }
    );

    registerIsolatedTestSyncContext(
      {
        id: 'tenant-beta',
        name: 'Boutique Beta Yaoundé',
        subscription: sub,
        boutiques: [{ id: 'btk-beta', name: 'Beta Mokolo' }],
        products: [
          {
            id: 'prod-beta-1',
            boutiqueId: 'btk-beta',
            name: 'Savon Beta',
            sellingPrice: 500,
            currentStock: 30
          }
        ],
        customers: [
          {
            id: 'cust-beta-1',
            boutiqueId: 'btk-beta',
            name: 'Client Beta',
            phone: '690000002',
            currentDebt: 5000
          }
        ],
        sales: [
          {
            id: 'sale-beta-existing',
            boutiqueId: 'btk-beta',
            finalTotal: 1500,
            paymentMethod: 'CASH'
          }
        ],
        expenses: [
          {
            id: 'exp-beta-existing',
            boutiqueId: 'btk-beta',
            amount: 2000,
            description: 'Facture Beta'
          }
        ],
        syncedOpIds: ['op-beta-existing']
      },
      {
        userId: 'u-beta-owner',
        username: 'beta_owner',
        role: 'OWNER',
        boutiqueId: 'btk-beta',
        tenantId: 'tenant-beta'
      }
    );

    const crossAttackRes = await originalFetch(`${baseUrl}/api/sync/batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenBoutiqueA}`
      },
      body: JSON.stringify({
        operations: [
          // Attaque 1 : cibler directement btk-beta
          {
            id: 'atk-op-1',
            entityType: 'SALE',
            action: 'CREATE',
            entityId: 'sale-atk-1',
            payload: { id: 'sale-atk-1', boutiqueId: 'btk-beta', finalTotal: 5000, paymentMethod: 'CASH' }
          },
          // Attaque 2 : prétendre être btk-alpha mais écraser l'ID produit de Boutique Beta
          {
            id: 'atk-op-2',
            entityType: 'PRODUCT',
            action: 'UPDATE',
            entityId: 'prod-beta-1',
            payload: {
              id: 'prod-beta-1',
              boutiqueId: 'btk-alpha',
              name: 'PIRATÉ',
              sellingPrice: 1,
              currentStock: 0,
              stockDelta: -30
            }
          },
          // Attaque 3 : vente sur btk-alpha référençant un produit de Boutique Beta
          {
            id: 'atk-op-3',
            entityType: 'SALE',
            action: 'CREATE',
            entityId: 'sale-atk-3',
            payload: {
              id: 'sale-atk-3',
              boutiqueId: 'btk-alpha',
              finalTotal: 5000,
              paymentMethod: 'CASH',
              items: [{ productId: 'prod-beta-1', quantity: 10, unitPrice: 500 }]
            }
          },
          // Attaque 4 : remboursement de dette sur btk-alpha ciblant un client de Boutique Beta
          {
            id: 'atk-op-4',
            entityType: 'DEBT_PAYMENT',
            action: 'CREATE',
            entityId: 'dp-atk-4',
            payload: {
              id: 'dp-atk-4',
              boutiqueId: 'btk-alpha',
              customerId: 'cust-beta-1',
              amount: 5000
            }
          },
          // Attaque 5 : écraser une dépense existante de Boutique Beta
          {
            id: 'atk-op-5',
            entityType: 'EXPENSE',
            action: 'CREATE',
            entityId: 'exp-beta-existing',
            payload: {
              id: 'exp-beta-existing',
              boutiqueId: 'btk-alpha',
              amount: 999999,
              description: 'ALTÉRÉ'
            }
          }
        ]
      })
    });
    const crossAttackJson = await crossAttackRes.json();
    const betaSnapAfterAttack = getIsolatedTestTenantSnapshot('tenant-beta');
    const alphaSnapAfterAttack = getIsolatedTestTenantSnapshot('tenant-alpha');

    assert(
      crossAttackRes.ok &&
        Array.isArray(crossAttackJson.processed) &&
        crossAttackJson.processed.length === 5 &&
        crossAttackJson.processed.every((p: any) => p.status === 'FAILED'),
      '17. Les 5 tentatives inter-boutiques sur /api/sync/batch sont toutes refusées (FAILED)'
    );
    assert(
      betaSnapAfterAttack?.products?.[0]?.name === 'Savon Beta' &&
        betaSnapAfterAttack?.products?.[0]?.currentStock === 30 &&
        betaSnapAfterAttack?.customers?.[0]?.currentDebt === 5000 &&
        betaSnapAfterAttack?.sales?.length === 1 &&
        betaSnapAfterAttack?.expenses?.[0]?.amount === 2000 &&
        alphaSnapAfterAttack?.sales?.length === 0,
      '18. Aucune donnée de la Boutique Beta n’a été lue ni modifiée par la Boutique Alpha'
    );

    // =========================================================================
    // BLOC 7 : PRODUCTION SANS SUPABASE -> JAMAIS D'ÉCRITURE JSON, OPS EN ATTENTE
    // =========================================================================
    console.log('\n--- BLOC 7 : Production sans Supabase : refus HTTP 503, 0 écriture JSON, file en attente ---');
    const tenantJsonPath = path.resolve(process.cwd(), 'data/ferty_tenants.json');
    const jsonBeforeExists = fs.existsSync(tenantJsonPath);
    const jsonBeforeContent = jsonBeforeExists ? fs.readFileSync(tenantJsonPath, 'utf8') : null;

    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const diskWriteBlocked = persistTenantStoreToDisk();
      assert(diskWriteBlocked === false, '19. persistTenantStoreToDisk() refuse toute écriture JSON en production');

      const prodSyncRes = await originalFetch(`${baseUrl}/api/sync/batch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenBoutiqueA}`
        },
        body: JSON.stringify({
          operations: [
            {
              id: 'op-prod-pending-1',
              entityType: 'EXPENSE',
              action: 'CREATE',
              entityId: 'exp-prod-1',
              payload: { id: 'exp-prod-1', boutiqueId: 'btk-alpha', amount: 1500, description: 'Test prod' }
            }
          ]
        })
      });
      const prodSyncJson = await prodSyncRes.json();

      // Vérifier aussi côté client via processSyncQueue que l'opération reste en attente (FAILED) et non SYNCED
      memMap.clear();
      clearOfflineQueueCache();
      setSimulatedOffline(false);
      memMap.set('ferty_auth_token', tokenBoutiqueA);
      enqueueOfflineOperation('EXPENSE', 'CREATE', {
        id: 'exp-prod-client-1',
        boutiqueId: 'btk-alpha',
        category: 'Divers',
        description: 'Dépense en attente prod',
        amount: 2500,
        paymentMethod: 'CASH',
        cashierName: 'Alpha',
        createdAt: Date.now()
      });
      const prodClientSync = await processSyncQueue();
      const prodClientQueue = getOfflineQueue();

      const jsonAfterExists = fs.existsSync(tenantJsonPath);
      const jsonAfterContent = jsonAfterExists ? fs.readFileSync(tenantJsonPath, 'utf8') : null;

      assert(
        prodSyncRes.status === 503 &&
          prodSyncJson.processed?.[0]?.status === 'FAILED' &&
          prodSyncJson.processed?.[0]?.error === 'SUPABASE_UNAVAILABLE_PENDING',
        '20. En production sans Supabase, /api/sync/batch répond HTTP 503 (SUPABASE_UNAVAILABLE_PENDING)'
      );
      assert(
        prodClientSync.synced === 0 &&
          prodClientSync.failed === 1 &&
          prodClientQueue.length === 1 &&
          prodClientQueue[0].status === 'FAILED' &&
          prodClientQueue[0].retryCount === 1,
        '21. Côté terminal, l’opération reste conservée en attente pour reprise ultérieure (jamais SYNCED)'
      );
      assert(
        jsonBeforeExists === jsonAfterExists && jsonBeforeContent === jsonAfterContent,
        '22. Aucun fichier JSON n’a été modifié ou créé en mode production'
      );
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  } finally {
    (globalThis as any).fetch = originalFetch;
    await new Promise<void>(resolve => server.close(() => resolve()));
  }

  console.log('\n================================================================');
  console.log(`RÉSULTAT ÉTAPE 3 (NODE + HTTP) : ${passed} RÉUSSIS, ${failed} ÉCHECS`);
  console.log('================================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Erreur fatale suite step3_sales_sync:', err);
  process.exit(1);
});
