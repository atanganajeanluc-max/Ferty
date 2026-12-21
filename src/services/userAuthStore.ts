/**
 * FERTY - Utilitaires de Hachage Sécurisé PBKDF2-SHA512
 *
 * SÉCURITÉ :
 * 1. Hachage salé PBKDF2 avec 100 000 itérations et SHA-512.
 * 2. Comparaison en temps constant (timingSafeEqual) pour parer aux attaques temporelles.
 * 3. Aucun compte ni PIN de démonstration n'est créé ou stocké dans ce module.
 * 4. La source principale des utilisateurs est désormais Supabase PostgreSQL + Auth.
 */

import crypto from 'crypto';
import { NormalizedRole } from '../types';

export interface PersistentUserRecord {
  id: string;
  username: string;
  name: string;
  pinHash: string;
  salt: string;
  iterations: number;
  role: NormalizedRole;
  boutiqueId: string;
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
}

const DEFAULT_ITERATIONS = 100000;
const KEY_LENGTH = 64; // 512 bits
const DIGEST = 'sha512';

/**
 * Hache un code PIN ou mot de passe avec PBKDF2-SHA512 et sel cryptographique aléatoire
 */
export function hashPin(pin: string, saltHex?: string): { hash: string; salt: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.pbkdf2Sync(
    pin,
    salt,
    DEFAULT_ITERATIONS,
    KEY_LENGTH,
    DIGEST
  );
  return {
    hash: derivedKey.toString('hex'),
    salt
  };
}

/**
 * Vérifie un PIN contre son hachage avec comparaison en temps constant (crypto.timingSafeEqual)
 */
export function verifyPinHash(pin: string, storedHash: string, saltHex: string, iterations = DEFAULT_ITERATIONS): boolean {
  if (!pin || !storedHash || !saltHex) return false;
  try {
    const derivedKey = crypto.pbkdf2Sync(
      pin,
      saltHex,
      iterations,
      KEY_LENGTH,
      DIGEST
    );
    const hashBuffer = Buffer.from(storedHash, 'hex');
    if (derivedKey.length !== hashBuffer.length) {
      return false;
    }
    return crypto.timingSafeEqual(derivedKey, hashBuffer);
  } catch {
    return false;
  }
}

/**
 * La source principale des utilisateurs est exclusivement Supabase PostgreSQL + Auth.
 * Aucun fichier JSON local ni compte de démonstration n'est chargé au démarrage.
 */
export function loadUsersFromStore(): PersistentUserRecord[] {
  return [];
}

export function isProductionEnvironment(): boolean {
  return process.env.NODE_ENV === 'production';
}

export function hasActiveDemoAccounts(users: PersistentUserRecord[]): boolean {
  const demoUsernames = ['owner', 'cashier', 'admin', 'tester', 'moussa', 'marie', 'paul', 'ferty_admin'];
  return users.some(u => demoUsernames.includes(u.username.toLowerCase()) && u.isActive);
}
