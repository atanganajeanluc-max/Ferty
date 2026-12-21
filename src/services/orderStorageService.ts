/**
 * FERTY - Service d'Enregistrement Garanti et Persistance des Ventes (Write-Then-Verify)
 *
 * RÈGLES ÉTAPE 3 :
 * 1. Vente à crédit : client obligatoire, balanceDue enregistré, dette client incrémentée.
 * 2. Stock décrémenté UNE SEULE FOIS depuis un point unique partagé par tous les écrans de caisse.
 * 3. Persistance locale immédiate (localStorage + IndexedDB) et file hors-ligne idempotente
 *    pour la vente, les produits modifiés, les clients/dettes.
 */

import { CartItem, Customer, PaymentMethod, Product, Sale } from '../types';
import { SubscriptionState, hasFeaturePermission, isReadOnlyMode } from '../config/plans';
import { verifyOfflineLicense } from './offlineLicenseService';
import { enqueueOfflineOperation, isOffline, SyncQueueItem } from './offlineSyncService';
import { getIndexedDB, hasIndexedDBSupport, idbPutRecord, STORES } from './indexedDbService';

const SALES_STORAGE_KEY = 'ferty_sales';
const PRODUCTS_STORAGE_KEY = 'ferty_products';
const CUSTOMERS_STORAGE_KEY = 'ferty_customers';

function getStorageSafe(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
  } catch (_) {}
  try {
    if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) return (globalThis as any).localStorage;
  } catch (_) {}
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch (_) {}
  return null;
}

export interface CheckoutRequest {
  cart: CartItem[];
  cartSubtotal: number;
  cartDiscountAmount: number;
  cartFinalTotal: number;
  paymentMethod: PaymentMethod;
  amountTendered?: number;
  amountPaid?: number;
  changeGiven?: number;
  selectedCustomer?: Customer | null;
  currentBoutiqueId: string;
  cashierName: string;
  cashierRole?: string;
  subscription: SubscriptionState;
  currentProducts?: Product[];
  currentCustomers?: Customer[];
}

export interface CheckoutResult {
  success: boolean;
  sale?: Sale;
  updatedProducts?: Product[];
  modifiedProducts?: Product[];
  updatedCustomer?: Customer | null;
  updatedCustomers?: Customer[];
  error?: string;
  errorCode?: string;
  localConfirmed: boolean;
  syncStatus: 'LOCAL_SAVED' | 'PENDING' | 'SYNCED' | 'FAILED';
  message: string;
}

export function getStoredSales(): Sale[] {
  const storage = getStorageSafe();
  if (!storage) return [];
  try {
    const raw = storage.getItem(SALES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredSales(sales: Sale[]): boolean {
  const storage = getStorageSafe();
  if (!storage) return false;
  try {
    storage.setItem(SALES_STORAGE_KEY, JSON.stringify(sales));
    return true;
  } catch {
    return false;
  }
}

function getStoredProducts(): Product[] {
  const storage = getStorageSafe();
  if (!storage) return [];
  try {
    const raw = storage.getItem(PRODUCTS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStoredProducts(products: Product[]): void {
  const storage = getStorageSafe();
  if (!storage) return;
  try {
    storage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(products));
  } catch (_) {}
}

function getStoredCustomers(): Customer[] {
  const storage = getStorageSafe();
  if (!storage) return [];
  try {
    const raw = storage.getItem(CUSTOMERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStoredCustomers(customers: Customer[]): void {
  const storage = getStorageSafe();
  if (!storage) return;
  try {
    storage.setItem(CUSTOMERS_STORAGE_KEY, JSON.stringify(customers));
  } catch (_) {}
}

async function commitSnapshotToIndexedDB(params: {
  sale: Sale;
  modifiedProducts: Product[];
  updatedCustomer: Customer | null;
  syncItems: SyncQueueItem[];
}): Promise<void> {
  if (!hasIndexedDBSupport()) return;
  try {
    const db = await getIndexedDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [STORES.SALES, STORES.PRODUCTS, STORES.CUSTOMERS, STORES.SYNC_QUEUE],
        'readwrite'
      );
      tx.objectStore(STORES.SALES).put(params.sale);
      const prodStore = tx.objectStore(STORES.PRODUCTS);
      params.modifiedProducts.forEach(p => prodStore.put(p));
      if (params.updatedCustomer) {
        tx.objectStore(STORES.CUSTOMERS).put(params.updatedCustomer);
      }
      const qStore = tx.objectStore(STORES.SYNC_QUEUE);
      params.syncItems.forEach(item => qStore.put(item));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('IndexedDB tx aborted'));
    });
  } catch (_) {}
}

export function recordConfirmedLocalSale(params: CheckoutRequest): CheckoutResult {
  const {
    cart,
    cartSubtotal,
    cartDiscountAmount,
    cartFinalTotal,
    paymentMethod,
    amountTendered,
    amountPaid: explicitAmountPaid,
    selectedCustomer = null,
    currentBoutiqueId,
    cashierName,
    cashierRole = 'CAISSIER',
    subscription,
    currentProducts,
    currentCustomers
  } = params;

  // 1. Panier vide
  if (!cart || cart.length === 0) {
    return {
      success: false,
      error: 'Le panier est vide. Veuillez ajouter au moins un produit.',
      errorCode: 'EMPTY_CART',
      localConfirmed: false,
      syncStatus: 'FAILED',
      message: 'Panier vide.'
    };
  }

  // 2. Contrôle de licence et d'abonnement
  const licenseCheck = verifyOfflineLicense(subscription, currentBoutiqueId);
  if (isReadOnlyMode(subscription) || !licenseCheck.canOperate || licenseCheck.isExpired) {
    const errorMsg =
      licenseCheck.message ||
      'Votre compte est en mode consultation. Réactivez votre abonnement pour encaisser de nouvelles ventes.';
    return {
      success: false,
      error: errorMsg,
      errorCode: 'READ_ONLY_EXPIRED',
      localConfirmed: false,
      syncStatus: 'FAILED',
      message: errorMsg
    };
  }

  // 3. Droit crédit et client OBLIGATOIRE pour toute vente à crédit
  if (paymentMethod === 'CREDIT') {
    const perm = hasFeaturePermission(subscription, 'creditAndDebts');
    if (!perm.allowed) {
      return {
        success: false,
        error: perm.reason || 'Les ventes à crédit requièrent l’offre FERTY BUSINESS.',
        errorCode: 'CREDIT_FORBIDDEN',
        localConfirmed: false,
        syncStatus: 'FAILED',
        message: 'Crédit non autorisé dans cette offre.'
      };
    }

    if (!selectedCustomer || !selectedCustomer.id) {
      const msg = 'Un client enregistré est obligatoire pour valider une vente à crédit.';
      return {
        success: false,
        error: msg,
        errorCode: 'CUSTOMER_REQUIRED_FOR_CREDIT',
        localConfirmed: false,
        syncStatus: 'FAILED',
        message: msg
      };
    }
  }

  const now = Date.now();
  const offline = isOffline();
  const initialSyncStatus: 'LOCAL_SAVED' | 'PENDING' = offline ? 'LOCAL_SAVED' : 'PENDING';

  // Calcul strict des montants payés / dus
  let computedAmountPaid = cartFinalTotal;
  let computedBalanceDue = 0;
  let computedTendered = amountTendered !== undefined && amountTendered > 0 ? amountTendered : cartFinalTotal;
  let computedChange = paymentMethod === 'CASH' ? Math.max(0, computedTendered - cartFinalTotal) : 0;

  if (paymentMethod === 'CREDIT') {
    const partialPaid = explicitAmountPaid !== undefined ? Math.max(0, explicitAmountPaid) : 0;
    computedAmountPaid = Math.min(cartFinalTotal, partialPaid);
    computedBalanceDue = Math.max(0, cartFinalTotal - computedAmountPaid);
    computedTendered = computedAmountPaid;
    computedChange = 0;
  }

  const newSale: Sale = {
    id: `sale-${now}-${Math.floor(1000 + Math.random() * 9000)}`,
    boutiqueId: currentBoutiqueId,
    saleNumber: `VNT-${now.toString().slice(-6)}`,
    customerId: selectedCustomer?.id || null,
    customerName: selectedCustomer?.name || 'Client comptoir',
    items: cart,
    totalGross: cartSubtotal,
    subtotal: cartSubtotal,
    discountAmount: cartDiscountAmount,
    taxAmount: 0,
    finalTotal: cartFinalTotal,
    amountPaid: computedAmountPaid,
    amountTendered: computedTendered,
    changeGiven: computedChange,
    balanceDue: computedBalanceDue,
    paymentMethod,
    status: 'COMPLETED',
    customer: selectedCustomer,
    cashierName,
    cashierRole,
    createdAt: now,
    syncStatus: initialSyncStatus,
    offlineCreated: offline,
    localConfirmedAt: now
  };

  // 4. Écriture physique locale garantie avec relecture (Write-Then-Verify)
  const existingSales = getStoredSales();
  const updatedSales = [newSale, ...existingSales];
  const writeSuccess = saveStoredSales(updatedSales);

  if (!writeSuccess) {
    return {
      success: false,
      error: 'Échec d’écriture physique sur le stockage local du terminal.',
      errorCode: 'STORAGE_WRITE_FAILED',
      localConfirmed: false,
      syncStatus: 'FAILED',
      message: 'Erreur stockage local.'
    };
  }

  const readBack = getStoredSales();
  const verified = readBack.some(s => s.id === newSale.id);

  if (!verified) {
    return {
      success: false,
      error: 'Relecture de confirmation échouée après écriture de la vente.',
      errorCode: 'VERIFY_AFTER_WRITE_FAILED',
      localConfirmed: false,
      syncStatus: 'FAILED',
      message: 'Erreur intégrité vente.'
    };
  }

  // 5. Décrémentation UNIQUE des stocks (cumulée par product.id si plusieurs lignes)
  const qtyByProductId = new Map<string, number>();
  for (const item of cart) {
    if (item?.product?.id) {
      qtyByProductId.set(item.product.id, (qtyByProductId.get(item.product.id) || 0) + item.quantity);
    }
  }

  const sourceProducts = currentProducts && currentProducts.length > 0 ? currentProducts : getStoredProducts();
  const modifiedProducts: Product[] = [];
  const updatedProducts = sourceProducts.map(p => {
    const soldQty = qtyByProductId.get(p.id);
    if (!soldQty) return p;
    const updated: Product = {
      ...p,
      currentStock: Math.max(0, p.currentStock - soldQty),
      updatedAt: now
    };
    modifiedProducts.push(updated);
    return updated;
  });

  // Fallback si currentProducts n'était pas fourni mais que les produits étaient dans le panier
  if (modifiedProducts.length === 0) {
    qtyByProductId.forEach((soldQty, prodId) => {
      const cartLine = cart.find(i => i.product.id === prodId);
      if (cartLine) {
        modifiedProducts.push({
          ...cartLine.product,
          currentStock: Math.max(0, cartLine.product.currentStock - soldQty),
          updatedAt: now
        });
      }
    });
  }

  if (updatedProducts.length > 0) {
    saveStoredProducts(updatedProducts);
  }

  // 6. Mise à jour UNIQUE de la dette client si vente à crédit / solde dû > 0
  let updatedCustomer: Customer | null = null;
  let updatedCustomers: Customer[] | undefined = currentCustomers;
  if (computedBalanceDue > 0 && selectedCustomer) {
    const sourceCustomers =
      currentCustomers && currentCustomers.length > 0 ? currentCustomers : getStoredCustomers();
    const baseCustomer = sourceCustomers.find(c => c.id === selectedCustomer.id) || selectedCustomer;
    updatedCustomer = {
      ...baseCustomer,
      currentDebt: (baseCustomer.currentDebt || 0) + computedBalanceDue
    };
    if (sourceCustomers.length > 0) {
      updatedCustomers = sourceCustomers.map(c => (c.id === selectedCustomer.id ? updatedCustomer! : c));
      saveStoredCustomers(updatedCustomers);
    }
  }

  // 7. Mise en file d'attente hors-ligne idempotente :
  //    La vente (avec ses lignes et son balanceDue) décrémente le stock et incrémente la dette
  //    de façon atomique et cumulative côté serveur lors de la synchronisation multi-appareils.
  const syncItems: SyncQueueItem[] = [];
  try {
    syncItems.push(enqueueOfflineOperation('SALE', 'CREATE', newSale));
  } catch (_) {}

  // 8. Persistance durable dans IndexedDB
  commitSnapshotToIndexedDB({
    sale: newSale,
    modifiedProducts,
    updatedCustomer,
    syncItems
  }).catch(() => {});

  return {
    success: true,
    sale: newSale,
    updatedProducts: updatedProducts.length > 0 ? updatedProducts : undefined,
    modifiedProducts,
    updatedCustomer,
    updatedCustomers,
    localConfirmed: true,
    syncStatus: initialSyncStatus,
    message: offline
      ? 'Vente enregistrée avec succès en mémoire sécurisée hors ligne.'
      : 'Vente validée et mise en file de synchronisation.'
  };
}

export interface DebtRepaymentRecord {
  id: string;
  customerId: string;
  boutiqueId: string;
  amount: number;
  paymentMethod: 'CASH' | 'MOMO' | 'ORANGE_MONEY';
  recordedBy: string;
  updatedDebt: number;
  createdAt: number;
}

export function recordCustomerDebtRepayment(params: {
  customer: Customer;
  amount: number;
  boutiqueId: string;
  recordedBy: string;
  paymentMethod?: 'CASH' | 'MOMO' | 'ORANGE_MONEY';
  currentCustomers?: Customer[];
}): {
  updatedCustomer: Customer;
  updatedCustomers?: Customer[];
  repayment: DebtRepaymentRecord;
} {
  const { customer, amount, boutiqueId, recordedBy, paymentMethod = 'CASH', currentCustomers } = params;
  const cleanAmount = Math.max(0, Math.min(amount, customer.currentDebt || 0));
  const now = Date.now();
  const updatedCustomer: Customer = {
    ...customer,
    currentDebt: Math.max(0, (customer.currentDebt || 0) - cleanAmount)
  };

  const sourceCustomers =
    currentCustomers && currentCustomers.length > 0 ? currentCustomers : getStoredCustomers();
  const updatedCustomers =
    sourceCustomers.length > 0
      ? sourceCustomers.map(c => (c.id === customer.id ? updatedCustomer : c))
      : undefined;

  if (updatedCustomers) {
    saveStoredCustomers(updatedCustomers);
  }

  const repayment: DebtRepaymentRecord = {
    id: `debtpay-${now}-${Math.floor(1000 + Math.random() * 9000)}`,
    customerId: customer.id,
    boutiqueId,
    amount: cleanAmount,
    paymentMethod,
    recordedBy,
    updatedDebt: updatedCustomer.currentDebt,
    createdAt: now
  };

  idbPutRecord(STORES.CUSTOMERS, updatedCustomer).catch(() => {});
  enqueueOfflineOperation('DEBT_PAYMENT', 'CREATE', repayment);

  return {
    updatedCustomer,
    updatedCustomers,
    repayment
  };
}
