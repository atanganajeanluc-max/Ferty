/**
 * FERTY - Moteur de Persistance Locale IndexedDB & Migration Transactionnelle
 *
 * Assure :
 * 1. Stockage durable dans IndexedDB (`ferty_pos_db`) pour ventes, produits, clients, dépenses et file hors-ligne.
 * 2. Migration automatique depuis localStorage sans perte de données.
 * 3. Repli propre si IndexedDB n'est pas disponible (ex: tests Node sans polyfill).
 */

import { CartItem, Customer, Expense, Product, Sale } from '../types';

const DB_NAME = 'ferty_pos_db';
const DB_VERSION = 2;

export const STORES = {
  SALES: 'sales',
  PRODUCTS: 'products',
  CUSTOMERS: 'customers',
  EXPENSES: 'expenses',
  SYNC_QUEUE: 'sync_queue',
  METADATA: 'metadata'
} as const;

export type StoreName = (typeof STORES)[keyof typeof STORES];

let dbPromise: Promise<IDBDatabase> | null = null;

export function hasIndexedDBSupport(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && Boolean(indexedDB);
  } catch {
    return false;
  }
}

export function getIndexedDB(): Promise<IDBDatabase> {
  if (!hasIndexedDBSupport()) {
    return Promise.reject(new Error('IndexedDB non disponible dans cet environnement'));
  }

  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const db = (event.target as IDBOpenDBRequest).result;

        if (!db.objectStoreNames.contains(STORES.SALES)) {
          const salesStore = db.createObjectStore(STORES.SALES, { keyPath: 'id' });
          salesStore.createIndex('boutiqueId', 'boutiqueId', { unique: false });
          salesStore.createIndex('createdAt', 'createdAt', { unique: false });
          salesStore.createIndex('syncStatus', 'syncStatus', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.PRODUCTS)) {
          const prodStore = db.createObjectStore(STORES.PRODUCTS, { keyPath: 'id' });
          prodStore.createIndex('boutiqueId', 'boutiqueId', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.CUSTOMERS)) {
          db.createObjectStore(STORES.CUSTOMERS, { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains(STORES.EXPENSES)) {
          const expStore = db.createObjectStore(STORES.EXPENSES, { keyPath: 'id' });
          expStore.createIndex('boutiqueId', 'boutiqueId', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.SYNC_QUEUE)) {
          const queueStore = db.createObjectStore(STORES.SYNC_QUEUE, { keyPath: 'id' });
          queueStore.createIndex('status', 'status', { unique: false });
          queueStore.createIndex('createdAt', 'createdAt', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.METADATA)) {
          db.createObjectStore(STORES.METADATA, { keyPath: 'key' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        reject(request.error);
      };
    } catch (err) {
      dbPromise = null;
      reject(err);
    }
  });

  return dbPromise;
}

export async function idbPutRecord<T extends Record<string, any>>(storeName: StoreName, record: T): Promise<boolean> {
  if (!hasIndexedDBSupport()) return false;
  try {
    const db = await getIndexedDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([storeName], 'readwrite');
      tx.objectStore(storeName).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('IDB transaction aborted'));
    });
    return true;
  } catch {
    return false;
  }
}

export async function idbReplaceAllRecords<T extends Record<string, any>>(
  storeName: StoreName,
  records: T[]
): Promise<boolean> {
  if (!hasIndexedDBSupport()) return false;
  try {
    const db = await getIndexedDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([storeName], 'readwrite');
      const store = tx.objectStore(storeName);
      store.clear();
      records.forEach(item => store.put(item));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('IDB replaceAll aborted'));
    });
    return true;
  } catch {
    return false;
  }
}

export async function idbGetAllRecords<T = any>(storeName: StoreName): Promise<T[]> {
  if (!hasIndexedDBSupport()) return [];
  try {
    const db = await getIndexedDB();
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction([storeName], 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function idbClearStore(storeName: StoreName): Promise<boolean> {
  if (!hasIndexedDBSupport()) return false;
  try {
    const db = await getIndexedDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([storeName], 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Migre les données existantes de localStorage vers IndexedDB une seule fois.
 */
export async function checkAndRunMigration(): Promise<boolean> {
  if (!hasIndexedDBSupport()) return false;

  try {
    const db = await getIndexedDB();
    const migrated = await new Promise<boolean>(resolve => {
      const tx = db.transaction([STORES.METADATA], 'readonly');
      const req = tx.objectStore(STORES.METADATA).get('migration_v2_complete');
      req.onsuccess = () => resolve(Boolean(req.result?.value));
      req.onerror = () => resolve(false);
    });

    if (migrated) return true;

    const safeParse = (key: string) => {
      try {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    };

    const sales: Sale[] = safeParse('ferty_sales');
    const products: Product[] = safeParse('ferty_products');
    const customers: Customer[] = safeParse('ferty_customers');
    const expenses: Expense[] = safeParse('ferty_expenses');
    const queueA = safeParse('ferty_offline_sync_queue');
    const queueB = safeParse('ferty_sync_queue');
    const mergedQueue = [...queueA, ...queueB];

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [STORES.SALES, STORES.PRODUCTS, STORES.CUSTOMERS, STORES.EXPENSES, STORES.SYNC_QUEUE, STORES.METADATA],
        'readwrite'
      );

      sales.forEach(s => s?.id && tx.objectStore(STORES.SALES).put(s));
      products.forEach(p => p?.id && tx.objectStore(STORES.PRODUCTS).put(p));
      customers.forEach(c => c?.id && tx.objectStore(STORES.CUSTOMERS).put(c));
      expenses.forEach(e => e?.id && tx.objectStore(STORES.EXPENSES).put(e));
      mergedQueue.forEach(q => q?.id && tx.objectStore(STORES.SYNC_QUEUE).put(q));
      tx.objectStore(STORES.METADATA).put({
        key: 'migration_v2_complete',
        value: true,
        timestamp: Date.now()
      });

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    return true;
  } catch {
    return false;
  }
}

export interface AtomicSaleTransactionParams {
  sale: Sale;
  cart: CartItem[];
  currentBoutiqueId: string;
  selectedCustomer: Customer | null;
  balanceDue: number;
  syncItems: any[];
}

/**
 * Enregistre de façon atomique dans IndexedDB : vente, stocks mis à jour, dette client et opérations de synchro.
 */
export async function executeAtomicSaleTransaction(params: AtomicSaleTransactionParams): Promise<boolean> {
  const { sale, cart, selectedCustomer, balanceDue, syncItems } = params;
  if (!hasIndexedDBSupport()) return false;

  try {
    const db = await getIndexedDB();
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(
        [STORES.SALES, STORES.PRODUCTS, STORES.CUSTOMERS, STORES.SYNC_QUEUE],
        'readwrite'
      );

      tx.objectStore(STORES.SALES).put(sale);

      const qtyByProductId = new Map<string, number>();
      for (const item of cart) {
        qtyByProductId.set(item.product.id, (qtyByProductId.get(item.product.id) || 0) + item.quantity);
      }

      const prodStore = tx.objectStore(STORES.PRODUCTS);
      qtyByProductId.forEach((totalQty, productId) => {
        const req = prodStore.get(productId);
        req.onsuccess = () => {
          const prod = req.result as Product | undefined;
          if (prod) {
            prod.currentStock = Math.max(0, prod.currentStock - totalQty);
            prod.updatedAt = Date.now();
            prodStore.put(prod);
          }
        };
      });

      if (balanceDue > 0 && selectedCustomer) {
        const custStore = tx.objectStore(STORES.CUSTOMERS);
        const custReq = custStore.get(selectedCustomer.id);
        custReq.onsuccess = () => {
          const cust = custReq.result as Customer | undefined;
          if (cust) {
            cust.currentDebt = (cust.currentDebt || 0) + balanceDue;
            custStore.put(cust);
          }
        };
      }

      const queueStore = tx.objectStore(STORES.SYNC_QUEUE);
      syncItems.forEach(item => {
        if (item?.id) queueStore.put(item);
      });

      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(new Error('Transaction IndexedDB annulée'));
    });
  } catch {
    return false;
  }
}
