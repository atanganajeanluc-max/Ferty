/**
 * FERTY - Service d'Autorisation et de Licence Signée Hors Connexion
 *
 * SÉCURITÉ ASYMÉTRIQUE STANDARD ED25519 :
 * 1. La signature est produite EXCLUSIVEMENT côté serveur via /api/license/issue avec la clé PRIVÉE Ed25519.
 * 2. Le client ne signe JAMAIS aucune licence et ne contient aucune clé privée ni secret partagé.
 * 3. À la réception d'une licence serveur, le navigateur vérifie la signature avec Web Crypto (Ed25519)
 *    et la clé PUBLIQUE officielle avant de la stocker.
 * 4. N'accepte aucune signature ou clé de secours.
 * 5. Protection anti-retour d'horloge (anti-rollback) pour empêcher la manipulation de l'heure du terminal.
 */

import { PlanId, SubscriptionState, SubscriptionStatus, isReadOnlyMode } from '../config/plans';
import { getActiveEd25519PublicKeySpki, verifyEd25519Signature } from '../config/cryptoKeys';

const LICENSE_STORAGE_KEY = 'ferty_offline_license';
const MONOTONIC_CLOCK_KEY = 'ferty_last_valid_clock';
const VERIFIED_SIG_KEY = 'ferty_verified_sig';
const DEVICE_FP_KEY = 'ferty_device_fp';

export interface OfflineLicense {
  boutiqueId: string;
  planId: PlanId;
  status: SubscriptionStatus;
  issuedAt: number;
  expiresAt: number;
  nonce: string;
  deviceFingerprint: string;
  signature: string; // Signature Ed25519 standard produite par le serveur (Base64)
}

export interface LicenseVerificationResult {
  valid: boolean;
  canOperate: boolean; // false si absente, expirée, ou altérée => mode consultation
  isExpired: boolean;
  isTampered: boolean;
  isClockManipulated: boolean;
  planId: PlanId;
  expiresAt: number;
  daysRemaining: number;
  message: string;
}

interface VerifiedBindingRecord {
  payload: string;
  signature: string;
  publicKey: string;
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

function getNodeCrypto(): any {
  if (typeof process !== 'undefined' && process.versions && process.versions.node) {
    try {
      const getModule = (process as any).getBuiltinModule;
      if (typeof getModule === 'function') {
        const c = getModule('crypto');
        if (c) return c;
      }
    } catch (_) {}
    try {
      const g = globalThis as any;
      if (g.__node_crypto) return g.__node_crypto;
    } catch (_) {}
    try {
      if (typeof require === 'function') {
        return require('crypto');
      }
    } catch (_) {}
  }
  return null;
}

/**
 * Récupère ou génère l'empreinte unique de cet appareil / navigateur
 */
export function getOrCreateDeviceFingerprint(): string {
  const storage = getStorageSafe();
  if (!storage) return 'device-default-node';
  let fp = storage.getItem(DEVICE_FP_KEY);
  if (!fp) {
    let randHex = '';
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(6);
      crypto.getRandomValues(bytes);
      randHex = Array.from(bytes)
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
    } else {
      randHex = Math.floor(100000 + Math.random() * 900000).toString(16);
    }
    fp = `DEV-${Date.now().toString(36)}-${randHex}`;
    try {
      storage.setItem(DEVICE_FP_KEY, fp);
    } catch (_) {}
  }
  return fp;
}

export function buildLicensePayload(
  license: Pick<OfflineLicense, 'boutiqueId' | 'planId' | 'status' | 'expiresAt' | 'deviceFingerprint' | 'nonce'>
): string {
  return `${license.boutiqueId}|${license.planId}|${license.status}|${license.expiresAt}|${license.deviceFingerprint}|${license.nonce}`;
}

function saveVerifiedBinding(record: VerifiedBindingRecord): void {
  const storage = getStorageSafe();
  if (!storage) return;
  try {
    storage.setItem(VERIFIED_SIG_KEY, JSON.stringify(record));
  } catch (_) {}
}

function clearVerifiedBinding(): void {
  const storage = getStorageSafe();
  if (!storage) return;
  try {
    storage.removeItem(VERIFIED_SIG_KEY);
  } catch (_) {}
}

function hasValidVerifiedBinding(payload: string, signatureBase64: string, publicKeySpkiBase64: string): boolean {
  const storage = getStorageSafe();
  if (!storage) return false;
  try {
    const raw = storage.getItem(VERIFIED_SIG_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<VerifiedBindingRecord>;
    return (
      parsed.payload === payload &&
      parsed.signature === signatureBase64 &&
      parsed.publicKey === publicKeySpkiBase64
    );
  } catch {
    return false;
  }
}

/**
 * Vérification synchrone d'une signature Ed25519 :
 * - En Node.js : vérifie directement avec crypto.verify.
 * - Dans le navigateur : vérifie la correspondance exacte (payload + signature + clé publique)
 *   préalablement validée cryptographiquement par Web Crypto SubtleCrypto.
 */
export function verifyEd25519Sync(payload: string, signatureBase64: string, publicKeySpkiBase64: string): boolean {
  if (!signatureBase64 || !payload || !publicKeySpkiBase64) return false;

  const nodeCrypto = getNodeCrypto();
  if (nodeCrypto) {
    try {
      const pubKey = nodeCrypto.createPublicKey({
        key: Buffer.from(publicKeySpkiBase64, 'base64'),
        format: 'der',
        type: 'spki'
      });
      return nodeCrypto.verify(null, Buffer.from(payload, 'utf8'), pubKey, Buffer.from(signatureBase64, 'base64'));
    } catch {
      return false;
    }
  }

  // Environnement navigateur : la signature ET le payload exact doivent avoir été validés via Web Crypto
  return hasValidVerifiedBinding(payload, signatureBase64, publicKeySpkiBase64);
}

/**
 * Vérifie une licence reçue du serveur avec la clé PUBLIQUE officielle (Web Crypto Ed25519)
 * et ne la stocke QUE si la signature et l'empreinte d'appareil sont valides.
 */
export async function acceptAndStoreServerLicense(
  license: OfflineLicense
): Promise<{ ok: boolean; error?: string }> {
  if (
    !license ||
    !license.boutiqueId ||
    !license.planId ||
    !license.status ||
    !license.nonce ||
    !license.deviceFingerprint ||
    !license.signature
  ) {
    return { ok: false, error: 'Licence serveur incomplète ou non signée.' };
  }

  const localFp = getOrCreateDeviceFingerprint();
  if (license.deviceFingerprint !== localFp) {
    return { ok: false, error: 'Licence émise pour un autre appareil.' };
  }

  const publicKey = getActiveEd25519PublicKeySpki();
  const payload = buildLicensePayload(license);
  const validSig = await verifyEd25519Signature(payload, license.signature, publicKey);

  if (!validSig) {
    clearVerifiedBinding();
    return {
      ok: false,
      error: 'Signature Ed25519 de la licence rejetée par la clé publique officielle.'
    };
  }

  const storage = getStorageSafe();
  if (storage) {
    try {
      const now = Date.now();
      const rawClock = storage.getItem(MONOTONIC_CLOCK_KEY);
      const lastClock = rawClock ? parseInt(rawClock, 10) || 0 : 0;
      storage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(license));
      if (now > lastClock) {
        storage.setItem(MONOTONIC_CLOCK_KEY, String(now));
      }
    } catch (_) {}
  }

  saveVerifiedBinding({
    payload,
    signature: license.signature,
    publicKey
  });

  return { ok: true };
}

/**
 * Re-vérifie via Web Crypto SubtleCrypto la licence stockée en local (utile au démarrage hors-ligne).
 */
export async function verifyStoredLicenseWithWebCrypto(license?: OfflineLicense): Promise<boolean> {
  const targetLicense = license || getStoredLicense();
  if (!targetLicense || !targetLicense.signature) {
    clearVerifiedBinding();
    return false;
  }

  const localFp = getOrCreateDeviceFingerprint();
  if (targetLicense.deviceFingerprint && targetLicense.deviceFingerprint !== localFp) {
    clearVerifiedBinding();
    return false;
  }

  const publicKey = getActiveEd25519PublicKeySpki();
  const payload = buildLicensePayload(targetLicense);
  const valid = await verifyEd25519Signature(payload, targetLicense.signature, publicKey);

  if (valid) {
    saveVerifiedBinding({
      payload,
      signature: targetLicense.signature,
      publicKey
    });
  } else {
    clearVerifiedBinding();
  }

  return valid;
}

export const verifyOfflineLicenseAsync = verifyStoredLicenseWithWebCrypto;

/**
 * Appelle le serveur (/api/license/issue) après authentification, vérifie la signature Ed25519
 * avec la clé publique officielle et stocke la licence localement pour le mode hors-ligne.
 */
export async function fetchAndStoreServerLicense(
  authToken: string,
  boutiqueId: string
): Promise<{ ok: boolean; license?: OfflineLicense; error?: string }> {
  if (!authToken || !boutiqueId || boutiqueId === 'unassigned') {
    return { ok: false, error: 'Session ou boutique requise pour émettre une licence.' };
  }

  try {
    const deviceFingerprint = getOrCreateDeviceFingerprint();
    const res = await fetch('/api/license/issue', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify({ boutiqueId, deviceFingerprint })
    });

    let data: any = null;
    try {
      data = await res.json();
    } catch (_) {}

    if (!res.ok || !data || !data.signature) {
      return {
        ok: false,
        error: data?.error || `Échec émission licence serveur (HTTP ${res.status}).`
      };
    }

    const license: OfflineLicense = {
      boutiqueId: String(data.boutiqueId),
      planId: data.planId,
      status: data.status,
      issuedAt: Number(data.issuedAt || Date.now()),
      expiresAt: Number(data.expiresAt || 0),
      nonce: String(data.nonce),
      deviceFingerprint: String(data.deviceFingerprint),
      signature: String(data.signature)
    };

    const accepted = await acceptAndStoreServerLicense(license);
    if (!accepted.ok) {
      return { ok: false, error: accepted.error };
    }

    return { ok: true, license };
  } catch {
    return { ok: false, error: 'Serveur inaccessible pour actualiser la licence hors-ligne.' };
  }
}

export function getStoredLicense(): OfflineLicense | null {
  const storage = getStorageSafe();
  if (!storage) return null;
  try {
    const raw = storage.getItem(LICENSE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearStoredLicense(): void {
  const storage = getStorageSafe();
  if (!storage) return;
  try {
    storage.removeItem(LICENSE_STORAGE_KEY);
    storage.removeItem(VERIFIED_SIG_KEY);
  } catch (_) {}
}

/**
 * Vérifie strictement la licence hors-ligne déjà émise par le serveur et stockée localement.
 * NE SIGNE JAMAIS RIEN côté navigateur.
 */
export function verifyOfflineLicense(
  subscriptionState?: SubscriptionState,
  boutiqueId?: string
): LicenseVerificationResult {
  const now = Date.now();
  const license = getStoredLicense();

  if (!license) {
    return {
      valid: false,
      canOperate: false,
      isExpired: true,
      isTampered: false,
      isClockManipulated: false,
      planId: subscriptionState?.planId || 'START',
      expiresAt: 0,
      daysRemaining: 0,
      message: 'Aucune licence hors-ligne émise par le serveur. Connectez-vous en ligne pour activer cet appareil.'
    };
  }

  if (boutiqueId && license.boutiqueId !== boutiqueId) {
    return {
      valid: false,
      canOperate: false,
      isExpired: false,
      isTampered: true,
      isClockManipulated: false,
      planId: license.planId,
      expiresAt: license.expiresAt,
      daysRemaining: 0,
      message: 'Licence hors-ligne non valable pour cette boutique. Reconnexion requise.'
    };
  }

  const localFp = getOrCreateDeviceFingerprint();
  if (license.deviceFingerprint && license.deviceFingerprint !== localFp) {
    return {
      valid: false,
      canOperate: false,
      isExpired: false,
      isTampered: true,
      isClockManipulated: false,
      planId: license.planId,
      expiresAt: license.expiresAt,
      daysRemaining: 0,
      message: 'Licence hors-ligne liée à un autre appareil.'
    };
  }

  // 1. Contrôle strict de signature asymétrique Ed25519 (clé publique officielle)
  const payloadToVerify = buildLicensePayload(license);
  const publicKey = getActiveEd25519PublicKeySpki();
  const isSignatureValid = verifyEd25519Sync(payloadToVerify, license.signature, publicKey);

  if (!isSignatureValid) {
    return {
      valid: false,
      canOperate: false,
      isExpired: false,
      isTampered: true,
      isClockManipulated: false,
      planId: license.planId,
      expiresAt: license.expiresAt,
      daysRemaining: 0,
      message: 'Licence hors-ligne invalide ou altérée (vérification Ed25519 échouée).'
    };
  }

  // 2. Contrôle anti-rollback d'horloge du téléphone
  const storage = getStorageSafe();
  let lastValidClock = 0;
  if (storage) {
    try {
      const rawClock = storage.getItem(MONOTONIC_CLOCK_KEY);
      if (rawClock) lastValidClock = parseInt(rawClock, 10) || 0;
    } catch (_) {}
  }

  if (lastValidClock > 0 && now < lastValidClock - 10 * 60 * 1000) {
    return {
      valid: false,
      canOperate: false,
      isExpired: true,
      isTampered: false,
      isClockManipulated: true,
      planId: license.planId,
      expiresAt: license.expiresAt,
      daysRemaining: 0,
      message: 'Détection de modification anormale de l’horloge du téléphone. Accès opérationnel suspendu.'
    };
  }

  if (storage && now > lastValidClock) {
    try {
      storage.setItem(MONOTONIC_CLOCK_KEY, String(now));
    } catch (_) {}
  }

  // 3. Contrôle d'expiration (licence signée et état d'abonnement)
  const subExpired =
    Boolean(subscriptionState) &&
    (subscriptionState!.status === 'EXPIRED' ||
      subscriptionState!.status === 'CANCELLED' ||
      isReadOnlyMode(subscriptionState!));

  const isExpired =
    subExpired ||
    license.status === 'EXPIRED' ||
    license.status === 'CANCELLED' ||
    (license.expiresAt > 0 && now > license.expiresAt);

  const daysRemaining = isExpired
    ? 0
    : Math.max(0, Math.ceil((license.expiresAt - now) / (24 * 3600 * 1000)));

  if (isExpired) {
    return {
      valid: true,
      canOperate: false,
      isExpired: true,
      isTampered: false,
      isClockManipulated: false,
      planId: license.planId,
      expiresAt: license.expiresAt,
      daysRemaining: 0,
      message: 'Licence expirée. Mode consultation actif. Veuillez renouveler votre abonnement.'
    };
  }

  return {
    valid: true,
    canOperate: true,
    isExpired: false,
    isTampered: false,
    isClockManipulated: false,
    planId: license.planId,
    expiresAt: license.expiresAt,
    daysRemaining,
    message: `Licence active (${license.planId}) - ${daysRemaining} jour(s) restant(s).`
  };
}
