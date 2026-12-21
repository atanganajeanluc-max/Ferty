/**
 * FERTY - Moteur de Synchronisation Hors Connexion (IndexedDB + Retries + Idempotence)
 *
 * RÈGLES :
 * 1. Stockage durable dans IndexedDB (`ferty_pos_db -> sync_queue`) avec repli localStorage.
 * 2. Idempotence stricte : aucun doublon même si une opération CREATE/UPDATE est ré-enfilée.
 * 3. Nouvelles tentatives automatiques pour les opérations `FAILED` (< MAX_SYNC_RETRIES).
 * 4. Verrou anti-concurrence (`syncInFlightPromise`) pour empêcher deux envois simultanés du même lot.
 * 5. Synchronise ventes, produits/stocks, clients, dettes/remboursements, dépenses et paramètres.
 */

import {
  STORES,
  checkAndRunMigration,
  hasIndexedDBSupport,
  idbGetAllRecords,
  idbPutRecord,
  idbReplaceAllRecords
} from './indexedDbService';

const QUEUE_STORAGE_KEY = 'ferty_offline_sync_queue';
const MAX_SYNC_RETRIES = 10;

let simulatedOffline = false;
let memoryQueueCache: SyncQueueItem[] | null = null;
let idbHydrated = false;
let syncInFlightPromise: Promise<{ synced: number; failed: number; syncedCount: number }> | null = null;
let opSeq = 0;

export type SyncEntityType =
  | 'SALE'
  | 'PRODUCT'
  | 'CUSTOMER'
  | 'DEBT_PAYMENT'
  | 'EXPENSE'
  | 'SETTINGS';

export interface SyncQueueItem {
  id: string;
  operationKey?: string;
  entityType: SyncEntityType;
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  entityId: string;
  payload: any;
  status: 'PENDING' | 'SYNCED' | 'FAILED';
  retryCount: number;
  lastAttemptAt?: number;
  error?: string;
  createdAt: number;
}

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

export function setSimulatedOffline(val: boolean): void {
  simulatedOffline = val;
  notifyListeners();
}

export function isNetworkSimulatedOffline(): boolean {
  return simulatedOffline;
}

export function isSimulatedOffline(): boolean {
  return simulatedOffline;
}

export function isOffline(): boolean {
  if (simulatedOffline) return true;
  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
    return !navigator.onLine;
  }
  return false;
}

function readLocalQueueFallback(): SyncQueueItem[] {
  const storage = getStorageSafe();
  if (!storage) return [];
  try {
    const raw = storage.getItem(QUEUE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getOfflineQueue(): SyncQueueItem[] {
  if (memoryQueueCache !== null && idbHydrated) {
    return memoryQueueCache;
  }
  const fallback = readLocalQueueFallback();
  if (memoryQueueCache === null) {
    memoryQueueCache = fallback;
  }
  return memoryQueueCache;
}

export function saveOfflineQueue(queue: SyncQueueItem[]): void {
  memoryQueueCache = queue;
  const storage = getStorageSafe();
  if (storage) {
    try {
      storage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
    } catch (_) {}
  }
  if (hasIndexedDBSupport()) {
    idbReplaceAllRecords(STORES.SYNC_QUEUE, queue).catch(() => {});
  }
}

function mergeQueueItems(base: SyncQueueItem[], incoming: SyncQueueItem[]): SyncQueueItem[] {
  const byId = new Map<string, SyncQueueItem>();
  for (const item of base) {
    if (item?.id) byId.set(item.id, item);
  }
  for (const item of incoming) {
    if (!item?.id) continue;
    const prev = byId.get(item.id);
    if (!prev) {
      byId.set(item.id, item);
    } else {
      // Préserver l'état le plus avancé (SYNCED > retryCount plus élevé > plus récent)
      if (item.status === 'SYNCED' || (prev.status !== 'SYNCED' && item.createdAt >= prev.createdAt)) {
        byId.set(item.id, item);
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Hydrate la file en mémoire depuis IndexedDB au démarrage de l'application.
 */
export async function hydrateOfflineQueueFromIndexedDB(): Promise<SyncQueueItem[]> {
  if (!hasIndexedDBSupport()) {
    const fallback = readLocalQueueFallback();
    memoryQueueCache = fallback;
    idbHydrated = true;
    notifyListeners();
    return fallback;
  }

  await checkAndRunMigration();
  const idbItems = await idbGetAllRecords<SyncQueueItem>(STORES.SYNC_QUEUE);
  const localItems = readLocalQueueFallback();
  const merged = mergeQueueItems(memoryQueueCache || localItems, idbItems);

  memoryQueueCache = merged;
  idbHydrated = true;
  if (merged.length > 0) {
    saveOfflineQueue(merged);
  }
  notifyListeners();
  return merged;
}

export function enqueueOfflineOperation(
  entityType: SyncEntityType,
  action: SyncQueueItem['action'],
  payload: any
): SyncQueueItem {
  const queue = [...getOfflineQueue()];
  const entityId = String(payload?.id || payload?.boutiqueId || `ent-${Date.now()}`);
  const operationKey = `${entityType}:${action}:${entityId}`;
  const now = Date.now();

  // 1. Idempotence stricte pour CREATE (vente, dépense, remboursement de dette) :
  //    aucun doublon qu'il soit PENDING, FAILED ou déjà SYNCED.
  if (action === 'CREATE') {
    const existingCreate = queue.find(
      item =>
        item.entityType === entityType &&
        item.action === 'CREATE' &&
        item.entityId === entityId
    );

    if (existingCreate) {
      if (existingCreate.status === 'SYNCED') {
        return existingCreate;
      }
      existingCreate.payload = payload;
      existingCreate.status = 'PENDING';
      existingCreate.error = undefined;
      saveOfflineQueue(queue);
      idbPutRecord(STORES.SYNC_QUEUE, existingCreate).catch(() => {});
      notifyListeners();
      return existingCreate;
    }
  }

  // 2. Coalescence pour UPDATE (stock produit avec cumul stockDelta, paramètres, client) :
  //    si une mise à jour PENDING ou FAILED existe déjà pour cette entité, fusionner sans doublon.
  if (action === 'UPDATE') {
    const existingPendingUpdate = queue.find(
      item =>
        item.entityType === entityType &&
        item.entityId === entityId &&
        (item.status === 'PENDING' || item.status === 'FAILED')
    );

    if (existingPendingUpdate) {
      const hasDelta =
        typeof existingPendingUpdate.payload?.stockDelta === 'number' ||
        typeof payload?.stockDelta === 'number';
      const mergedDelta =
        Number(existingPendingUpdate.payload?.stockDelta || 0) +
        Number(payload?.stockDelta || 0);
      existingPendingUpdate.payload = {
        ...payload,
        ...(hasDelta ? { stockDelta: mergedDelta } : {})
      };
      existingPendingUpdate.status = 'PENDING';
      existingPendingUpdate.error = undefined;
      existingPendingUpdate.createdAt = now;
      saveOfflineQueue(queue);
      idbPutRecord(STORES.SYNC_QUEUE, existingPendingUpdate).catch(() => {});
      notifyListeners();
      return existingPendingUpdate;
    }
  }

  opSeq = (opSeq + 1) % 100000;
  const deterministicId =
    action === 'CREATE'
      ? `op-${entityType.toLowerCase()}-${entityId}`
      : `op-${entityType.toLowerCase()}-${entityId}-${now}-${opSeq}`;

  const newItem: SyncQueueItem = {
    id: deterministicId,
    operationKey,
    entityType,
    action,
    entityId,
    payload,
    status: 'PENDING',
    retryCount: 0,
    createdAt: now
  };

  queue.push(newItem);
  saveOfflineQueue(queue);
  idbPutRecord(STORES.SYNC_QUEUE, newItem).catch(() => {});
  notifyListeners();
  return newItem;
}

export function markQueueItemStatus(
  id: string,
  status: SyncQueueItem['status'],
  error?: string
): void {
  const queue = [...getOfflineQueue()];
  const item = queue.find(i => i.id === id);
  if (item) {
    item.status = status;
    item.lastAttemptAt = Date.now();
    if (status === 'FAILED') {
      item.retryCount = (item.retryCount || 0) + 1;
    }
    if (error) item.error = error;
    else if (status === 'SYNCED') item.error = undefined;
    saveOfflineQueue(queue);
    idbPutRecord(STORES.SYNC_QUEUE, item).catch(() => {});
    notifyListeners();
  }
}

export function resetOfflineQueueMemoryCache(): void {
  memoryQueueCache = null;
  idbHydrated = false;
  syncInFlightPromise = null;
}

export function clearOfflineQueueCache(): void {
  memoryQueueCache = [];
  idbHydrated = true;
  const storage = getStorageSafe();
  if (storage) {
    try {
      storage.removeItem(QUEUE_STORAGE_KEY);
    } catch (_) {}
  }
  notifyListeners();
}

export interface SyncStats {
  pendingCount: number;
  syncedCount: number;
  failedCount: number;
  isOnline: boolean;
  lastSyncAt: number | null;
}

let lastSyncTimestamp: number | null = null;
const listeners = new Set<(stats: SyncStats) => void>();

function notifyListeners() {
  const stats = getSyncStats();
  listeners.forEach(cb => {
    try { cb(stats); } catch (_) {}
  });
}

export function getSyncStats(): SyncStats {
  const queue = getOfflineQueue();
  return {
    pendingCount: queue.filter(q => q.status === 'PENDING').length,
    syncedCount: queue.filter(q => q.status === 'SYNCED').length,
    failedCount: queue.filter(q => q.status === 'FAILED').length,
    isOnline: !isOffline(),
    lastSyncAt: lastSyncTimestamp
  };
}

export function subscribeToSyncUpdates(cb: (stats: SyncStats) => void): () => void {
  listeners.add(cb);
  cb(getSyncStats());
  return () => { listeners.delete(cb); };
}

function markLocalSalesAsSynced(syncedSaleIds: Set<string>): void {
  if (syncedSaleIds.size === 0) return;
  const storage = getStorageSafe();
  if (!storage) return;
  try {
    const raw = storage.getItem('ferty_sales');
    if (!raw) return;
    const sales = JSON.parse(raw);
    if (!Array.isArray(sales)) return;
    let changed = false;
    const updated = sales.map((s: any) => {
      if (s && syncedSaleIds.has(s.id) && s.syncStatus !== 'SYNCED') {
        changed = true;
        const next = { ...s, syncStatus: 'SYNCED' };
        idbPutRecord(STORES.SALES, next).catch(() => {});
        return next;
      }
      return s;
    });
    if (changed) {
      storage.setItem('ferty_sales', JSON.stringify(updated));
    }
  } catch (_) {}
}

function reconcileServerStocksAndDebts(
  updatedProducts: Array<{ id: string; currentStock: number }> | undefined,
  updatedCustomers: Array<{ id: string; currentDebt: number }> | undefined,
  remainingUnsyncedQueue: SyncQueueItem[]
): void {
  const storage = getStorageSafe();
  if (!storage) return;

  if (Array.isArray(updatedProducts) && updatedProducts.length > 0) {
    try {
      const raw = storage.getItem('ferty_products');
      const localProds = raw ? JSON.parse(raw) : [];
      if (Array.isArray(localProds) && localProds.length > 0) {
        const unsyncedProdIds = new Set<string>();
        for (const q of remainingUnsyncedQueue) {
          if (q.status === 'SYNCED') continue;
          if (q.entityType === 'PRODUCT' && q.entityId) unsyncedProdIds.add(q.entityId);
          if (q.entityType === 'SALE' && Array.isArray(q.payload?.items)) {
            q.payload.items.forEach((it: any) => {
              const pid = it?.productId || it?.product?.id;
              if (pid) unsyncedProdIds.add(String(pid));
            });
          }
        }
        const serverMap = new Map(updatedProducts.map(p => [p.id, p.currentStock]));
        let changed = false;
        const merged = localProds.map((p: any) => {
          if (p && !unsyncedProdIds.has(p.id) && serverMap.has(p.id)) {
            const authoritativeStock = serverMap.get(p.id)!;
            if (p.currentStock !== authoritativeStock) {
              changed = true;
              const next = { ...p, currentStock: authoritativeStock };
              idbPutRecord(STORES.PRODUCTS, next).catch(() => {});
              return next;
            }
          }
          return p;
        });
        if (changed) {
          storage.setItem('ferty_products', JSON.stringify(merged));
        }
      }
    } catch (_) {}
  }

  if (Array.isArray(updatedCustomers) && updatedCustomers.length > 0) {
    try {
      const raw = storage.getItem('ferty_customers');
      const localCusts = raw ? JSON.parse(raw) : [];
      if (Array.isArray(localCusts) && localCusts.length > 0) {
        const unsyncedCustIds = new Set<string>();
        for (const q of remainingUnsyncedQueue) {
          if (q.status === 'SYNCED') continue;
          if ((q.entityType === 'CUSTOMER' || q.entityType === 'DEBT_PAYMENT') && q.payload?.customerId) {
            unsyncedCustIds.add(String(q.payload.customerId));
          } else if (q.entityType === 'CUSTOMER' && q.entityId) {
            unsyncedCustIds.add(q.entityId);
          } else if (q.entityType === 'SALE' && (q.payload?.customerId || q.payload?.customer?.id)) {
            unsyncedCustIds.add(String(q.payload.customerId || q.payload.customer.id));
          }
        }
        const serverMap = new Map(updatedCustomers.map(c => [c.id, c.currentDebt]));
        let changed = false;
        const merged = localCusts.map((c: any) => {
          if (c && !unsyncedCustIds.has(c.id) && serverMap.has(c.id)) {
            const authoritativeDebt = serverMap.get(c.id)!;
            if (c.currentDebt !== authoritativeDebt) {
              changed = true;
              const next = { ...c, currentDebt: authoritativeDebt };
              idbPutRecord(STORES.CUSTOMERS, next).catch(() => {});
              return next;
            }
          }
          return c;
        });
        if (changed) {
          storage.setItem('ferty_customers', JSON.stringify(merged));
        }
      }
    } catch (_) {}
  }
}

export async function processSyncQueue(options?: {
  forceRetryFailed?: boolean;
}): Promise<{ synced: number; failed: number; syncedCount: number }> {
  if (isOffline()) {
    return { synced: 0, failed: 0, syncedCount: 0 };
  }

  if (syncInFlightPromise) {
    return syncInFlightPromise;
  }

  syncInFlightPromise = (async () => {
    try {
      if (hasIndexedDBSupport() && !idbHydrated) {
        await hydrateOfflineQueueFromIndexedDB();
      }

      const queue = [...getOfflineQueue()];
      const toProcess = queue
        .filter(
          q =>
            q.status === 'PENDING' ||
            (q.status === 'FAILED' &&
              (options?.forceRetryFailed || (q.retryCount || 0) < MAX_SYNC_RETRIES))
        )
        .sort((a, b) => a.createdAt - b.createdAt);

      if (toProcess.length === 0) {
        return { synced: 0, failed: 0, syncedCount: 0 };
      }

      const storage = getStorageSafe();
      const token = storage ? storage.getItem('ferty_auth_token') : null;
      const attemptTime = Date.now();

      try {
        const res = await fetch('/api/sync/batch', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({ operations: toProcess })
        });

        let data: any = null;
        try {
          data = await res.json();
        } catch (_) {}

        if (res.ok && data && Array.isArray(data.processed)) {
          const syncedSaleIds = new Set<string>();

          for (const item of data.processed) {
            const target = queue.find(q => q.id === item.id);
            if (!target) continue;
            target.status = item.status;
            target.lastAttemptAt = attemptTime;
            if (item.status === 'SYNCED') {
              target.error = undefined;
              if (target.entityType === 'SALE' && target.entityId) {
                syncedSaleIds.add(target.entityId);
              }
            } else {
              target.retryCount = (target.retryCount || 0) + 1;
              target.error = item.error || 'Échec de synchronisation serveur';
            }
          }

          markLocalSalesAsSynced(syncedSaleIds);
          reconcileServerStocksAndDebts(data.updatedProducts, data.updatedCustomers, queue);
          lastSyncTimestamp = Date.now();
          saveOfflineQueue(queue);
          notifyListeners();

          const synced = data.processed.filter((p: any) => p.status === 'SYNCED').length;
          const failed = data.processed.filter((p: any) => p.status === 'FAILED').length;
          return { synced, failed, syncedCount: synced };
        }

        // Réponse HTTP d'erreur : marquer FAILED avec incrément retryCount pour nouvelle tentative ultérieure
        const errMsg = data?.error || `Erreur serveur HTTP ${res.status}`;
        for (const op of toProcess) {
          op.status = 'FAILED';
          op.retryCount = (op.retryCount || 0) + 1;
          op.lastAttemptAt = attemptTime;
          op.error = errMsg;
        }
        saveOfflineQueue(queue);
        notifyListeners();
        return { synced: 0, failed: toProcess.length, syncedCount: 0 };
      } catch (err: any) {
        // Panne réseau : marquer FAILED avec retryCount pour reprise automatique au retour réseau
        const netMsg = err?.message || 'Réseau indisponible';
        for (const op of toProcess) {
          op.status = 'FAILED';
          op.retryCount = (op.retryCount || 0) + 1;
          op.lastAttemptAt = attemptTime;
          op.error = netMsg;
        }
        saveOfflineQueue(queue);
        notifyListeners();
        return { synced: 0, failed: toProcess.length, syncedCount: 0 };
      }
    } finally {
      syncInFlightPromise = null;
    }
  })();

  return syncInFlightPromise;
}
