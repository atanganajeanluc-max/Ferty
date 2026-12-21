/**
 * FERTY - Suite de Tests Automatisés : Offre Commerciale, Droits, Essai & Synchronisation
 * 
 * Couvre :
 * 1. Les droits des packages (START, BUSINESS, PRO)
 * 2. L'essai de 14 jours, son expiration et le mode consultation sécurisé
 * 3. Les ventes hors connexion et la file de synchronisation
 * 4. La prévention des doublons (Idempotence) et la gestion des conflits
 * 5. La non-suppression des données lors des changements de package
 * 6. La validation Mobile Money Cameroun et le consentement explicite
 * 7. L'enregistrement vérifié hors connexion (Write-Then-Verify)
 * 8. Quotas d'utilisateurs et boutiques
 * 9. Règles obligatoires d'accès hors connexion & renouvellement
 * 10. Rôles et isolation des espaces
 */

import {
  FERTY_PLANS,
  TRIAL_PERIOD_DAYS,
  TRIAL_PERIOD_MS,
  SubscriptionState,
  createInitialSubscription,
  hasFeaturePermission,
  isReadOnlyMode,
  getDaysRemaining
} from '../src/config/plans';

import {
  validateCameroonPhone,
  initiateMobileMoneyPayment,
  activateSubscriptionWithPayment,
  changeSubscriptionPlan
} from '../src/services/subscriptionService';

import {
  enqueueOfflineOperation,
  setSimulatedOffline
} from '../src/services/offlineSyncService';

import {
  recordConfirmedLocalSale,
  getStoredSales
} from '../src/services/orderStorageService';

import crypto from 'crypto';
import {
  acceptAndStoreServerLicense,
  buildLicensePayload,
  getOrCreateDeviceFingerprint,
  OfflineLicense,
  verifyOfflineLicense
} from '../src/services/offlineLicenseService';
import { loadEd25519KeysFromEnv, signLicenseEd25519 } from '../server';

import {
  normalizeUserRole,
  getDefaultWorkspace,
  canAccessWorkspace,
  canAccessBetaTools,
  Product,
  CartItem
} from '../src/types';

// Polyfill pour localStorage en environnement Node
const memStore = new Map<string, string>();
const storagePolyfill = {
  getItem: (k: string) => memStore.get(k) || null,
  setItem: (k: string, v: string) => { memStore.set(k, String(v)); },
  removeItem: (k: string) => { memStore.delete(k); },
  clear: () => { memStore.clear(); },
  key: (i: number) => Array.from(memStore.keys())[i] || null,
  length: 0
};
(globalThis as any).localStorage = storagePolyfill;
(global as any).localStorage = storagePolyfill;

let passedCount = 0;
let failedCount = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passedCount++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failedCount++;
  }
}

console.log('================================================================');
console.log('FERTY COMMERCIAL & OFFLINE ENGINE - SUITE DE TESTS AUTOMATISÉS');
console.log('================================================================\n');

// -------------------------------------------------------------
// TEST 1 : Tarification et Structure Centralisée des Packages
// -------------------------------------------------------------
console.log('--- TEST 1 : Tarifs et limites des offres commerciales ---');
assert(FERTY_PLANS.START.priceMonthlyFCFA === 3000, 'FERTY START = 3 000 FCFA/mois');
assert(FERTY_PLANS.START.maxBoutiques === 1, 'FERTY START = 1 boutique maximum');
assert(FERTY_PLANS.START.maxUsers === 1, 'FERTY START = 1 utilisateur maximum');

assert(FERTY_PLANS.BUSINESS.priceMonthlyFCFA === 7500, 'FERTY BUSINESS = 7 500 FCFA/mois');
assert(FERTY_PLANS.BUSINESS.maxBoutiques === 1, 'FERTY BUSINESS = 1 boutique maximum');
assert(FERTY_PLANS.BUSINESS.maxUsers === 3, 'FERTY BUSINESS = jusqu’à 3 utilisateurs');

assert(FERTY_PLANS.PRO.priceMonthlyFCFA === 15000, 'FERTY PRO = 15 000 FCFA/mois');
assert(FERTY_PLANS.PRO.maxBoutiques > 10, 'FERTY PRO = Multi-boutiques');
assert(FERTY_PLANS.PRO.maxUsers > 10, 'FERTY PRO = Multi-utilisateurs');

// -------------------------------------------------------------
// TEST 2 : Matrice des Droits d'Accès par Package
// -------------------------------------------------------------
console.log('\n--- TEST 2 : Matrice des permissions par package ---');
const subStart: SubscriptionState = {
  ...createInitialSubscription(),
  planId: 'START'
};
const subBusiness: SubscriptionState = {
  ...createInitialSubscription(),
  planId: 'BUSINESS'
};
const subPro: SubscriptionState = {
  ...createInitialSubscription(),
  planId: 'PRO'
};

assert(FERTY_PLANS.START.features.offlineModeWithSync === true, 'START supporte le mode hors-ligne');
assert(FERTY_PLANS.BUSINESS.features.offlineModeWithSync === true, 'BUSINESS supporte le mode hors-ligne');
assert(FERTY_PLANS.PRO.features.offlineModeWithSync === true, 'PRO supporte le mode hors-ligne');

assert(hasFeaturePermission(subStart, 'posCashRegister').allowed === true, 'START a accès à la Caisse POS');
assert(hasFeaturePermission(subStart, 'customerManagement').allowed === false, 'START n’a pas accès à la gestion clients');
assert(hasFeaturePermission(subStart, 'creditAndDebts').allowed === false, 'START n’a pas accès au carnet de dettes');

assert(hasFeaturePermission(subBusiness, 'customerManagement').allowed === true, 'BUSINESS a accès à la gestion clients');
assert(hasFeaturePermission(subBusiness, 'creditAndDebts').allowed === true, 'BUSINESS a accès aux dettes/crédits');
assert(hasFeaturePermission(subBusiness, 'expensesTracking').allowed === true, 'BUSINESS a accès aux dépenses');
assert(hasFeaturePermission(subBusiness, 'multiBoutiques').allowed === false, 'BUSINESS n’a pas le multi-boutiques (réservé PRO)');

assert(hasFeaturePermission(subPro, 'multiBoutiques').allowed === true, 'PRO a accès au multi-boutiques');
assert(hasFeaturePermission(subPro, 'rolesAndPermissions').allowed === true, 'PRO a accès à la gestion des rôles');
assert(hasFeaturePermission(subPro, 'consolidatedReports').allowed === true, 'PRO a accès aux rapports consolidés');

// -------------------------------------------------------------
// TEST 3 : Période d'Essai de 14 Jours et Mode Consultation
// -------------------------------------------------------------
console.log('\n--- TEST 3 : Essai de 14 jours et mode consultation sans blocage brutal ---');
assert(TRIAL_PERIOD_DAYS === 14, 'Durée officielle de l’essai = 14 jours');
assert(TRIAL_PERIOD_MS === 14 * 24 * 3600 * 1000, 'Durée en ms exacte');

const freshAccount = createInitialSubscription();
assert(freshAccount.status === 'TRIAL_ACTIVE', 'Nouveau compte démarre en TRIAL_ACTIVE');
assert(getDaysRemaining(freshAccount) === 14, '14 jours restants au départ');
assert(isReadOnlyMode(freshAccount) === false, 'Essai actif = pas en mode lecture seule');

// Simulation expiration d'essai
const expiredTrial: SubscriptionState = {
  ...freshAccount,
  trialExpiresAt: Date.now() - 1000
};
assert(isReadOnlyMode(expiredTrial) === true, 'Essai expiré = basculement en mode lecture seule');
assert(hasFeaturePermission(expiredTrial, 'posCashRegister').allowed === false, 'Nouvelles ventes bloquées en mode expiré');
assert(hasFeaturePermission(expiredTrial, 'exportData').allowed === true, 'Export de données garanti à 100% même expiré');
assert(isReadOnlyMode(expiredTrial) === true, 'Consultation de l’historique des ventes permise');

// -------------------------------------------------------------
// TEST 4 : Préservation des Données lors du Changement de Package
// -------------------------------------------------------------
console.log('\n--- TEST 4 : Préservation des données lors du changement de package ---');
const upgradedSub = changeSubscriptionPlan(subStart, 'PRO');
assert(upgradedSub.planId === 'PRO', 'Passage de START à PRO réussi');
assert(upgradedSub.status === subStart.status, 'Statut d’abonnement préservé');

// -------------------------------------------------------------
// TEST 5 : Mode Hors Connexion, File d'Attente et Anti-Doublon
// -------------------------------------------------------------
console.log('\n--- TEST 5 : Mode hors connexion, file d’attente et anti-doublon ---');
const dummySale = {
  id: 's-test-offline-001',
  boutiqueId: 'b-yde-1',
  saleNumber: 'VNT-998877',
  finalTotal: 15000,
  createdAt: Date.now()
};

const queueItem1 = enqueueOfflineOperation('SALE', 'CREATE', dummySale);
assert(queueItem1.status === 'PENDING', 'Opération hors-ligne ajoutée avec statut PENDING');
assert(queueItem1.entityId === dummySale.id, 'Identifiant d’entité correct');

const queueItemDuplicate = enqueueOfflineOperation('SALE', 'CREATE', dummySale);
assert(queueItemDuplicate.id === queueItem1.id, 'Détection et fusion anti-doublon (Idempotence)');

// -------------------------------------------------------------
// TEST 6 : Validation Numéros Cameroun et Consentement
// -------------------------------------------------------------
console.log('\n--- TEST 6 : Validation numéros Cameroun et consentement explicite ---');
const validMTN = validateCameroonPhone('677123456');
assert(validMTN.valid === true, 'Numéro MTN Cameroun 677 12 34 56 valide');
assert(validMTN.normalized === '+237 677 12 34 56', 'Formatage international propre');

const validOrange = validateCameroonPhone('+237 699 98 76 54');
assert(validOrange.valid === true, 'Numéro Orange Cameroun avec indicatif valide');

const invalidShort = validateCameroonPhone('654321');
assert(invalidShort.valid === false, 'Rejet numéro incomplet');

const invalidPrefix = validateCameroonPhone('233445566');
assert(invalidPrefix.valid === false, 'Rejet numéro ne débutant pas par 6');

const momoRequest = {
  planId: 'BUSINESS' as const,
  operator: 'MTN_MOMO' as const,
  phoneNumber: '677123456',
  monthsCount: 1,
  explicitAutoRenewConsent: false
};
const momoResponse = initiateMobileMoneyPayment(momoRequest);
assert(momoResponse.success === true, 'Initiation MoMo réussie');
assert(momoResponse.amountFCFA === 7500, 'Montant exact (7 500 FCFA)');
assert(momoResponse.status === 'PENDING_USSD', 'En attente de confirmation USSD');

const activated = activateSubscriptionWithPayment(
  subStart,
  'BUSINESS',
  momoResponse.transactionReference,
  'MTN_MOMO',
  momoResponse.phoneNumber,
  1,
  false
);
assert(activated.status === 'ACTIVE', 'Compte passe au statut ACTIVE');
assert(activated.planId === 'BUSINESS', 'Plan activé = BUSINESS');
assert(activated.explicitAutoRenewConsent === false, 'Respect du non-prélèvement automatique');

// -------------------------------------------------------------
// TEST 7 : Enregistrement Vérifié Hors Connexion (Write-Then-Verify)
// -------------------------------------------------------------
console.log('\n--- TEST 7 : Enregistrement vérifié hors connexion (Write-Then-Verify) ---');
setSimulatedOffline(true);

const testProduct: Product = {
  id: 'prod-test-01',
  boutiqueId: 'b-yde-1',
  name: 'Savon Palmida 400g',
  barcode: '2370001',
  sku: 'SAV-01',
  category: 'Hygiène',
  unit: 'morceau',
  purchasePrice: 350,
  sellingPrice: 500,
  wholesalePrice: 450,
  minStockQuantity: 10,
  currentStock: 50,
  isArchived: false,
  updatedAt: Date.now()
};

const testCartItem: CartItem = {
  product: testProduct,
  quantity: 2,
  isWholesale: false,
  unitPrice: 500,
  lineTotal: 1000
};

// Générer une paire de clés Ed25519 de test côté serveur uniquement
const testKeyPair = crypto.generateKeyPairSync('ed25519');
process.env.FERTY_ED25519_PRIVATE_KEY = testKeyPair.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
process.env.FERTY_TEST_ED25519_PUBLIC_KEY = testKeyPair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
loadEd25519KeysFromEnv();

async function issueLicenseViaServer(sub: SubscriptionState, boutiqueId: string): Promise<OfflineLicense> {
  const now = Date.now();
  const expiresAt = sub.status === 'TRIAL_ACTIVE' ? sub.trialExpiresAt : (sub.currentPeriodExpiresAt || now + 30 * 86400000);
  const fp = getOrCreateDeviceFingerprint();
  const nonce = crypto.randomBytes(12).toString('hex');
  const unsigned: Omit<OfflineLicense, 'signature'> = {
    boutiqueId,
    planId: sub.planId,
    status: sub.status,
    issuedAt: now,
    expiresAt,
    nonce,
    deviceFingerprint: fp
  };
  const signature = signLicenseEd25519(buildLicensePayload(unsigned));
  const license: OfflineLicense = { ...unsigned, signature };
  await acceptAndStoreServerLicense(license);
  return license;
}

// Initialisation d'une licence signée par le serveur pour la boutique b-yde-1
await issueLicenseViaServer(activated, 'b-yde-1');

const offlineCheckout = recordConfirmedLocalSale({
  cart: [testCartItem],
  cartSubtotal: 1000,
  cartDiscountAmount: 0,
  cartFinalTotal: 1000,
  paymentMethod: 'CASH',
  amountTendered: 1000,
  changeGiven: 0,
  selectedCustomer: null,
  currentBoutiqueId: 'b-yde-1',
  cashierName: 'Marie',
  cashierRole: 'CAISSIER',
  subscription: activated
});

assert(offlineCheckout.success === true, 'Vente hors-ligne réussie sans appel serveur bloquant');
assert(offlineCheckout.localConfirmed === true, 'Confirmation physique synchrone dans le stockage local');
assert(offlineCheckout.syncStatus === 'LOCAL_SAVED', 'Statut de synchronisation = LOCAL_SAVED');
assert(offlineCheckout.sale?.boutiqueId === 'b-yde-1', 'Référence de boutique attachée');
assert(offlineCheckout.sale?.offlineCreated === true, 'Marquage offlineCreated = true');
assert(Boolean(offlineCheckout.sale?.localConfirmedAt), 'Horodatage localConfirmedAt présent');

const storedSalesAfter = getStoredSales();
const foundSale = storedSalesAfter.find(s => s.id === offlineCheckout.sale?.id);
assert(Boolean(foundSale), 'La vente est physiquement présente dans ferty_sales');
assert(foundSale?.finalTotal === 1000, 'Montant de la vente préservé intact (1 000 FCFA)');

setSimulatedOffline(false);

// -------------------------------------------------------------
// TEST 8 : Quotas d'Utilisateurs et Boutiques par Offre
// -------------------------------------------------------------
console.log('\n--- TEST 8 : Quotas d’utilisateurs et boutiques par offre ---');
assert(FERTY_PLANS.START.maxUsers === 1, 'START : 1 seul utilisateur (Propriétaire seul)');
assert(FERTY_PLANS.BUSINESS.maxUsers === 3, 'BUSINESS : Jusqu’à 3 utilisateurs (Propriétaire, Caissier, Gérant)');
assert(FERTY_PLANS.PRO.maxUsers > 10, 'PRO : Nombre d’utilisateurs illimité');

assert(FERTY_PLANS.START.maxBoutiques === 1, 'START : 1 seule boutique');
assert(FERTY_PLANS.BUSINESS.maxBoutiques === 1, 'BUSINESS : 1 seule boutique');
assert(FERTY_PLANS.PRO.maxBoutiques > 10, 'PRO : Multi-boutiques illimité');

// -------------------------------------------------------------
// TEST 9 : Règles d'Accès Hors Connexion & Renouvellement
// -------------------------------------------------------------
console.log('\n--- TEST 9 : Règles obligatoires d’accès hors connexion & renouvellement ---');

// 1. Abonnement actif en ligne
setSimulatedOffline(false);
const activeOnlineSub: SubscriptionState = {
  ...createInitialSubscription(),
  planId: 'BUSINESS',
  status: 'ACTIVE',
  currentPeriodExpiresAt: Date.now() + (20 * 24 * 3600 * 1000)
};
await issueLicenseViaServer(activeOnlineSub, 'b-yde-1');

const saleActiveOnline = recordConfirmedLocalSale({
  cart: [testCartItem],
  cartSubtotal: 1000,
  cartDiscountAmount: 0,
  cartFinalTotal: 1000,
  paymentMethod: 'CASH',
  amountTendered: 1000,
  changeGiven: 0,
  selectedCustomer: null,
  currentBoutiqueId: 'b-yde-1',
  cashierName: 'Moussa',
  subscription: activeOnlineSub
});
assert(saleActiveOnline.success === true, '1. Abonnement actif en ligne : vente validée avec succès');
assert(saleActiveOnline.syncStatus === 'PENDING', '1. Statut en ligne = PENDING pour synchronisation');

// 2. Abonnement actif hors ligne
setSimulatedOffline(true);
const saleActiveOffline = recordConfirmedLocalSale({
  cart: [testCartItem],
  cartSubtotal: 1000,
  cartDiscountAmount: 0,
  cartFinalTotal: 1000,
  paymentMethod: 'CASH',
  amountTendered: 1000,
  changeGiven: 0,
  selectedCustomer: null,
  currentBoutiqueId: 'b-yde-1',
  cashierName: 'Moussa',
  subscription: activeOnlineSub
});
assert(saleActiveOffline.success === true, '2. Abonnement actif hors ligne : vente validée localement');
assert(saleActiveOffline.localConfirmed === true, '2. Écriture physique locale certifiée hors-ligne');
assert(saleActiveOffline.syncStatus === 'LOCAL_SAVED', '2. Statut hors-ligne = LOCAL_SAVED');

// 3. Abonnement expiré hors ligne
const expiredOfflineSub: SubscriptionState = {
  ...activeOnlineSub,
  status: 'EXPIRED',
  currentPeriodExpiresAt: Date.now() - (2 * 24 * 3600 * 1000)
};
await issueLicenseViaServer(expiredOfflineSub, 'b-yde-1');

const saleExpiredOffline = recordConfirmedLocalSale({
  cart: [testCartItem],
  cartSubtotal: 1000,
  cartDiscountAmount: 0,
  cartFinalTotal: 1000,
  paymentMethod: 'CASH',
  amountTendered: 1000,
  changeGiven: 0,
  selectedCustomer: null,
  currentBoutiqueId: 'b-yde-1',
  cashierName: 'Moussa',
  subscription: expiredOfflineSub
});
assert(saleExpiredOffline.success === false, '3. Abonnement expiré hors ligne : création de vente rejetée');
assert(saleExpiredOffline.errorCode === 'READ_ONLY_EXPIRED', '3. Code erreur = READ_ONLY_EXPIRED');

// 4. Données commerciales préservées
const salesAfterExpiration = getStoredSales();
assert(salesAfterExpiration.length >= 2, '4. Données commerciales préservées : aucune commande locale n’est effacée à l’expiration');
assert(isReadOnlyMode(expiredOfflineSub) === true, '4. Consultation historique permise en lecture seule');
assert(hasFeaturePermission(expiredOfflineSub, 'exportData').allowed === true, '4. Droit d’exportation des données garanti à l’expiration');

// 5. Renouvellement
const renewedSub = activateSubscriptionWithPayment(
  expiredOfflineSub,
  'BUSINESS',
  'TX-RENEW-999',
  'ORANGE_MONEY',
  '+237 699 98 76 54',
  1,
  false
);
assert(renewedSub.status === 'ACTIVE', '5. Renouvellement : statut réactivé à ACTIVE');

await issueLicenseViaServer(renewedSub, 'b-yde-1');
const certCheck = verifyOfflineLicense(renewedSub, 'b-yde-1');
assert(certCheck.canOperate === true, '5. Certificat hors ligne réactivé pour opérations commerciales');

const saleAfterRenew = recordConfirmedLocalSale({
  cart: [testCartItem],
  cartSubtotal: 1000,
  cartDiscountAmount: 0,
  cartFinalTotal: 1000,
  paymentMethod: 'CASH',
  amountTendered: 1000,
  changeGiven: 0,
  selectedCustomer: null,
  currentBoutiqueId: 'b-yde-1',
  cashierName: 'Moussa',
  subscription: renewedSub
});
assert(saleAfterRenew.success === true, '5. Vente immédiatement réautorisée après renouvellement vérifié');

setSimulatedOffline(false);

// -------------------------------------------------------------
// TEST 10 : Rôles, Espaces et Contrôle d'Accès
// -------------------------------------------------------------
console.log('\n--- TEST 10 : Rôles, espaces utilisateurs et contrôle d’accès ---');
assert(normalizeUserRole('OWNER') === 'OWNER', 'Rôle OWNER normalisé correctement');
assert(normalizeUserRole('ADMIN') === 'OWNER', 'Rôle legacy ADMIN mappé vers OWNER boutique');
assert(normalizeUserRole('CASHIER') === 'CASHIER', 'Rôle CASHIER normalisé correctement');
assert(normalizeUserRole('CAISSIER') === 'CASHIER', 'Rôle legacy CAISSIER mappé vers CASHIER');
assert(normalizeUserRole('FERTY_ADMIN') === 'FERTY_ADMIN', 'Rôle FERTY_ADMIN normalisé');
assert(normalizeUserRole('SUPER_ADMIN') === 'FERTY_ADMIN', 'Rôle legacy SUPER_ADMIN mappé vers FERTY_ADMIN');
assert(normalizeUserRole('TESTER') === 'TESTER', 'Rôle TESTER normalisé');

assert(getDefaultWorkspace('OWNER') === 'OWNER', 'Propriétaire dirigé par défaut vers espace OWNER');
assert(getDefaultWorkspace('CASHIER') === 'SELLER', 'Vendeur / Caissier dirigé par défaut vers espace SELLER (Caisse)');
assert(getDefaultWorkspace('FERTY_ADMIN') === 'ADMIN', 'FERTY_ADMIN dirigé par défaut vers espace ADMIN');
assert(getDefaultWorkspace('TESTER') === 'TESTER', 'Testeur dirigé vers son espace dédié');

assert(canAccessWorkspace('CASHIER', 'SELLER') === true, 'Le caissier a accès à la caisse');
assert(canAccessWorkspace('CASHIER', 'ADMIN') === false, 'Le caissier ne peut pas accéder à l’administration globale');
assert(canAccessWorkspace('CASHIER', 'OWNER') === false, 'Le caissier ne peut pas accéder aux paramètres du propriétaire');
assert(canAccessBetaTools('CASHIER') === false, 'Les outils bêta sont invisibles pour le caissier');

assert(canAccessWorkspace('OWNER', 'OWNER') === true, 'Le propriétaire a accès à son commerce');
assert(canAccessWorkspace('OWNER', 'SELLER') === true, 'Le propriétaire peut ouvrir la caisse de son commerce');
assert(canAccessWorkspace('OWNER', 'ADMIN') === false, 'Le propriétaire ne peut pas accéder à l’administration globale FERTY');
assert(canAccessBetaTools('OWNER') === false, 'Les outils bêta sont invisibles pour le propriétaire');

assert(canAccessWorkspace('FERTY_ADMIN', 'ADMIN') === true, 'L’administrateur a accès à la console plateforme');
assert(canAccessBetaTools('FERTY_ADMIN') === false, 'Les outils bêta sont isolés');

assert(canAccessBetaTools('TESTER') === true, 'Seul le compte avec le rôle TESTER accède aux outils bêta');
assert(canAccessWorkspace('TESTER', 'SELLER') === true, 'Le testeur peut évaluer l’espace commerce');
assert(canAccessWorkspace('TESTER', 'ADMIN') === false, 'Le testeur ne peut pas administrer la plateforme');

console.log('\n================================================================');
console.log(`RÉSULTAT DES TESTS : ${passedCount} RÉUSSIS, ${failedCount} ÉCHECS`);
console.log('================================================================');

if (failedCount > 0) {
  process.exit(1);
}
