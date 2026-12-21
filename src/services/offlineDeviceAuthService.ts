/**
 * FERTY - Déverrouillage Hors-Ligne Sécurisé sur Appareil
 *
 * RÈGLES DE SÉCURITÉ :
 * 1. Aucun PIN ni compte codé en dur n'existe dans l'application.
 * 2. La connexion hors-ligne est STRICTEMENT refusée tant qu'une première
 *    connexion en ligne réussie n'a pas eu lieu sur cet appareil pour cet utilisateur.
 * 3. Le PIN n'est JAMAIS stocké en clair : seul un vérificateur salé PBKDF2-SHA256
 *    (100 000 itérations, sel aléatoire 16 octets) est conservé localement.
 * 4. En cas de blocage serveur (403 ACCOUNT_BLOCKED), le jeton local est immédiatement révoqué.
 */

import { AppUser } from '../types';
import { STORES, idbClearStore } from './indexedDbService';
import { clearOfflineQueueCache } from './offlineSyncService';

const DEVICE_ENROLLED_KEY = 'ferty_device_enrolled_users';
const ACTIVE_TENANT_CACHE_KEY = 'ferty_active_tenant_id';
const PBKDF2_ITERATIONS = 100000;

export interface EnrolledDeviceCredential {
  userId: string;
  username: string;
  fullName: string;
  role: AppUser['role'];
  phone?: string;
  email?: string;
  tenantId: string;
  boutiqueIds: string[];
  saltHex: string;
  verifierHex: string;
  iterations: number;
  enrolledAt: number;
  lastOnlineAuthAt: number;
  isBlocked: boolean;
}

function getStorageSafe(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
  } catch (_) {}
  try {
    if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) return (globalThis as any).localStorage;
  } catch (_) {}
  return null;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomSaltHex(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
    return toHex(bytes);
  }
  if (typeof process !== 'undefined' && process.versions?.node) {
    const getModule = (process as any).getBuiltinModule;
    const nodeCrypto = typeof getModule === 'function' ? getModule('crypto') : null;
    if (nodeCrypto) {
      return nodeCrypto.randomBytes(16).toString('hex');
    }
  }
  throw new Error('Générateur aléatoire cryptographique indisponible.');
}

async function derivePinHex(pin: string, saltHex: string, iterations: number): Promise<string> {
  // Web Crypto API (Navigateur moderne & Android WebView)
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode(pin),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const saltBytes = fromHex(saltHex);
    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes.buffer.slice(saltBytes.byteOffset, saltBytes.byteOffset + saltBytes.byteLength) as ArrayBuffer,
        iterations,
        hash: 'SHA-256'
      },
      keyMaterial,
      256
    );
    return toHex(new Uint8Array(derivedBits));
  }

  // Fallback Node.js (tests automatisés uniquement)
  if (typeof process !== 'undefined' && process.versions?.node) {
    const getModule = (process as any).getBuiltinModule;
    const nodeCrypto = typeof getModule === 'function' ? getModule('crypto') : null;
    if (nodeCrypto) {
      return nodeCrypto.pbkdf2Sync(pin, Buffer.from(saltHex, 'hex'), iterations, 32, 'sha256').toString('hex');
    }
  }

  throw new Error('Moteur PBKDF2 indisponible dans cet environnement.');
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function normalizePhone(raw: string): string {
  let digits = String(raw || '').replace(/[^0-9]/g, '');
  if (digits.startsWith('00237')) digits = digits.slice(5);
  else if (digits.startsWith('237') && digits.length >= 11) digits = digits.slice(3);
  return digits;
}

export function loadEnrolledDeviceCredentials(): EnrolledDeviceCredential[] {
  const storage = getStorageSafe();
  if (!storage) return [];
  try {
    const raw = storage.getItem(DEVICE_ENROLLED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveEnrolledDeviceCredentials(list: EnrolledDeviceCredential[]): void {
  const storage = getStorageSafe();
  if (!storage) return;
  try {
    storage.setItem(DEVICE_ENROLLED_KEY, JSON.stringify(list));
  } catch (_) {}
}

/**
 * À appeler UNIQUEMENT après une authentification serveur réussie.
 * Ne stocke jamais le PIN en clair.
 */
export async function enrollDeviceOfflineCredential(user: AppUser, pin: string): Promise<void> {
  const cleanPin = String(pin || '').trim();
  if (!cleanPin) return;

  const saltHex = randomSaltHex();
  const verifierHex = await derivePinHex(cleanPin, saltHex, PBKDF2_ITERATIONS);
  const now = Date.now();
  const tenantId = user.accountId || (user.boutiqueIds && user.boutiqueIds[0]) || 'default';

  const record: EnrolledDeviceCredential = {
    userId: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    phone: user.phone,
    email: user.email,
    tenantId,
    boutiqueIds: user.boutiqueIds || [],
    saltHex,
    verifierHex,
    iterations: PBKDF2_ITERATIONS,
    enrolledAt: now,
    lastOnlineAuthAt: now,
    isBlocked: false
  };

  const existing = loadEnrolledDeviceCredentials().filter(
    item => item.userId !== user.id && item.username.toLowerCase() !== user.username.toLowerCase()
  );
  existing.push(record);
  saveEnrolledDeviceCredentials(existing);
}

/**
 * Révoque l'accès hors-ligne d'un utilisateur sur cet appareil (ex: compte bloqué par admin).
 */
export function revokeDeviceOfflineCredential(identifierOrUserId: string): void {
  const needle = String(identifierOrUserId || '').trim().toLowerCase();
  const digits = normalizePhone(identifierOrUserId);
  const list = loadEnrolledDeviceCredentials().filter(item => {
    const sameId = item.userId.toLowerCase() === needle;
    const sameUser = item.username.toLowerCase() === needle;
    const sameEmail = item.email && item.email.toLowerCase() === needle;
    const itemDigits = normalizePhone(item.phone || '');
    const samePhone = digits.length >= 6 && itemDigits === digits;
    return !(sameId || sameUser || sameEmail || samePhone);
  });
  saveEnrolledDeviceCredentials(list);
}

/**
 * Isole le cache local entre deux boutiques distinctes sur le même terminal.
 */
export function switchDeviceTenantCache(newTenantId: string): boolean {
  const storage = getStorageSafe();
  if (!storage || !newTenantId) return false;
  const previousTenant = storage.getItem(ACTIVE_TENANT_CACHE_KEY);
  if (previousTenant && previousTenant !== newTenantId) {
    const keysToPurge = [
      'ferty_boutiques',
      'ferty_products',
      'ferty_customers',
      'ferty_sales',
      'ferty_expenses',
      'ferty_settings',
      'ferty_users',
      'ferty_subscription',
      'ferty_offline_license',
      'ferty_verified_sig',
      'ferty_sync_queue',
      'ferty_synced_ids',
      'ferty_last_sync_timestamp'
    ];
    keysToPurge.forEach(k => {
      try { storage.removeItem(k); } catch (_) {}
    });
    clearOfflineQueueCache();
    idbClearStore(STORES.SALES).catch(() => {});
    idbClearStore(STORES.PRODUCTS).catch(() => {});
    idbClearStore(STORES.CUSTOMERS).catch(() => {});
    idbClearStore(STORES.EXPENSES).catch(() => {});
    idbClearStore(STORES.SYNC_QUEUE).catch(() => {});
    storage.setItem(ACTIVE_TENANT_CACHE_KEY, newTenantId);
    return true;
  }
  storage.setItem(ACTIVE_TENANT_CACHE_KEY, newTenantId);
  return false;
}

export type OfflineLoginResult =
  | { ok: true; user: AppUser; tenantId: string }
  | {
      ok: false;
      reason: 'NO_ONLINE_ENROLLMENT' | 'NOT_ENROLLED' | 'INVALID_PIN' | 'BLOCKED';
      message: string;
    };

/**
 * Vérification locale hors-ligne sans aucun PIN en clair ni compte codé en dur.
 */
export async function verifyDeviceOfflineLogin(identifier: string, pin: string): Promise<OfflineLoginResult> {
  const enrolled = loadEnrolledDeviceCredentials();
  if (enrolled.length === 0) {
    return {
      ok: false,
      reason: 'NO_ONLINE_ENROLLMENT',
      message: 'Première connexion en ligne requise sur cet appareil avant d’utiliser le mode hors-ligne.'
    };
  }

  const trimmed = String(identifier || '').trim();
  const lower = trimmed.toLowerCase();
  const digits = normalizePhone(trimmed);

  const match = enrolled.find(item => {
    if (item.username.toLowerCase() === lower) return true;
    if (item.email && item.email.toLowerCase() === lower) return true;
    if (digits.length >= 6) {
      const itemDigits = normalizePhone(item.phone || '');
      return (
        itemDigits === digits ||
        (digits.length >= 8 && itemDigits.endsWith(digits)) ||
        (itemDigits.length >= 8 && digits.endsWith(itemDigits))
      );
    }
    return false;
  });

  if (!match) {
    return {
      ok: false,
      reason: 'NOT_ENROLLED',
      message: 'Ce compte ne s’est pas encore connecté en ligne sur cet appareil.'
    };
  }

  if (match.isBlocked) {
    return {
      ok: false,
      reason: 'BLOCKED',
      message: 'Ce compte a été suspendu. Connexion internet requise.'
    };
  }

  const candidateHex = await derivePinHex(String(pin || '').trim(), match.saltHex, match.iterations);
  if (!constantTimeHexEqual(candidateHex, match.verifierHex)) {
    return {
      ok: false,
      reason: 'INVALID_PIN',
      message: 'Code PIN incorrect pour cet appareil.'
    };
  }

  return {
    ok: true,
    tenantId: match.tenantId,
    user: {
      id: match.userId,
      username: match.username,
      fullName: match.fullName,
      role: match.role,
      phone: match.phone,
      email: match.email,
      boutiqueIds: match.boutiqueIds,
      accountId: match.tenantId,
      isBlocked: false
    }
  };
}
