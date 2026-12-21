/**
 * FERTY - Configuration Cryptographique Asymétrique (Client & Hors-Ligne)
 *
 * SÉCURITÉ ARCHITECTURALE :
 * 1. La clé PRIVÉE Ed25519 réside EXCLUSIVEMENT sur le serveur FERTY et n'est jamais exposée.
 * 2. Seule la clé PUBLIQUE officielle est intégrée ici pour la vérification hors ligne.
 * 3. Aucun secret partagé ni sel de signature n'existe côté client.
 * 4. N'accepte aucune signature ou clé de secours en production.
 */

export const FERTY_OFFICIAL_ED25519_PUBLIC_KEY_SPKI =
  'MCowBQYDK2VwAyEAIVFpMIPcg504oFu2ERFwbQDf9hnVt/ebz9k95EfgZc8=';

/**
 * Retourne la clé publique officielle Ed25519.
 * En production, retourne EXCLUSIVEMENT FERTY_OFFICIAL_ED25519_PUBLIC_KEY_SPKI.
 * En mode test automatisé (NODE_ENV !== 'production' et VITE PROD !== true),
 * autorise une clé publique de session de test explicitement injectée par le runner.
 */
export function getActiveEd25519PublicKeySpki(): string {
  const isNodeProd =
    typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'production';
  const isViteProd =
    typeof import.meta !== 'undefined' &&
    Boolean((import.meta as any).env && (import.meta as any).env.PROD === true);

  if (!isNodeProd && !isViteProd) {
    if (
      typeof import.meta !== 'undefined' &&
      (import.meta as any).env &&
      (import.meta as any).env.VITE_TEST_ED25519_PUBLIC_KEY
    ) {
      return String((import.meta as any).env.VITE_TEST_ED25519_PUBLIC_KEY).trim();
    }
    if (typeof process !== 'undefined' && process.env && process.env.FERTY_TEST_ED25519_PUBLIC_KEY) {
      return String(process.env.FERTY_TEST_ED25519_PUBLIC_KEY).trim();
    }
  }

  return FERTY_OFFICIAL_ED25519_PUBLIC_KEY_SPKI;
}

/**
 * Décode une chaîne base64 en Uint8Array de manière universelle (Browser & Node)
 */
export function base64ToUint8Array(base64: string): Uint8Array {
  const clean = String(base64 || '').trim();
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Vérification cryptographique standard asymétrique Ed25519
 * Fonctionne dans le navigateur via Web Crypto API (SubtleCrypto)
 * et dans les environnements de test / Node via le module crypto
 */
export async function verifyEd25519Signature(
  payloadUtf8: string,
  signatureBase64: string,
  publicKeySpkiBase64: string = getActiveEd25519PublicKeySpki()
): Promise<boolean> {
  if (!signatureBase64 || !payloadUtf8 || !publicKeySpkiBase64) return false;

  try {
    const sigBytes = base64ToUint8Array(signatureBase64);
    const pubBytes = base64ToUint8Array(publicKeySpkiBase64);
    const dataBytes = new TextEncoder().encode(payloadUtf8);

    // Web Crypto API standard (Browser & Node 20+)
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      try {
        const cryptoKey = await crypto.subtle.importKey(
          'spki',
          pubBytes,
          { name: 'Ed25519' },
          false,
          ['verify']
        );
        return await crypto.subtle.verify(
          { name: 'Ed25519' },
          cryptoKey,
          sigBytes,
          dataBytes
        );
      } catch {
        // Fallback Node crypto ci-dessous si SubtleCrypto ne supporte pas Ed25519
      }
    }

    // Environnement Node.js
    if (typeof process !== 'undefined' && process.versions && process.versions.node) {
      const getModule = (process as any).getBuiltinModule;
      const cryptoModule = typeof getModule === 'function' ? getModule('crypto') : null;
      if (cryptoModule) {
        const pubKey = cryptoModule.createPublicKey({
          key: Buffer.from(pubBytes),
          format: 'der',
          type: 'spki'
        });
        return cryptoModule.verify(null, Buffer.from(dataBytes), pubKey, Buffer.from(sigBytes));
      }
    }
  } catch {
    return false;
  }

  return false;
}
