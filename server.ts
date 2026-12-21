/**
 * FERTY - Serveur Sécurisé Multi-Tenant, Synchronisation & Licences Ed25519
 */

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { FERTY_PLANS, PlanId, SubscriptionState } from './src/config/plans.js';
import { FERTY_OFFICIAL_ED25519_PUBLIC_KEY_SPKI } from './src/config/cryptoKeys.js';
import {
  loadUsersFromStore,
  hasActiveDemoAccounts
} from './src/services/userAuthStore.js';
import {
  isSupabaseServerConfigured,
  getSupabaseAdmin,
  registerBoutiqueInSupabase,
  verifySupabaseUserCredentials,
  createEmployeeInSupabase,
  loadTenantWorkspaceServer,
  mapSubscriptionRow,
  syncBatchOperationsInSupabase
} from './src/services/supabaseServer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

export function parseExactOrigin(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.includes('*')) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

// Configuration CORS stricte : comparaison exacte d'origines uniquement (aucun joker, aucun sous-domaine générique)
const DEFAULT_AISTUDIO_ORIGINS = [
  'https://ais-pre-onhsoa6f6hvznsvmymdr5y-114942385371.europe-west2.run.app',
  'https://ais-dev-onhsoa6f6hvznsvmymdr5y-114942385371.europe-west2.run.app'
];

function buildAllowedOrigins(): Set<string> {
  const origins = new Set<string>();
  for (const def of DEFAULT_AISTUDIO_ORIGINS) {
    const exact = parseExactOrigin(def);
    if (exact) origins.add(exact);
  }
  if (!IS_PROD) {
    origins.add(`http://localhost:${PORT}`);
    origins.add(`http://127.0.0.1:${PORT}`);
  }
  if (process.env.ALLOWED_ORIGINS) {
    for (const entry of process.env.ALLOWED_ORIGINS.split(',')) {
      const exact = parseExactOrigin(entry);
      if (exact) origins.add(exact);
    }
  }
  if (process.env.APP_URL) {
    const appOrigin = parseExactOrigin(process.env.APP_URL);
    if (appOrigin) {
      origins.add(appOrigin);
      if (appOrigin.startsWith('https://ais-dev-')) {
        const sharedCounterpart = parseExactOrigin(appOrigin.replace('https://ais-dev-', 'https://ais-pre-'));
        if (sharedCounterpart) origins.add(sharedCounterpart);
      } else if (appOrigin.startsWith('https://ais-pre-')) {
        const devCounterpart = parseExactOrigin(appOrigin.replace('https://ais-pre-', 'https://ais-dev-'));
        if (devCounterpart) origins.add(devCounterpart);
      }
    }
  }
  return origins;
}

const ALLOWED_ORIGINS = buildAllowedOrigins();

export function isCorsOriginAllowed(rawOrigin: string, actualServerPort?: number): boolean {
  const exactOrigin = parseExactOrigin(rawOrigin);
  if (!exactOrigin) return false;
  if (ALLOWED_ORIGINS.has(exactOrigin)) return true;

  // En développement/test local uniquement, autoriser la même origine liée au port TCP réel du serveur
  // (sans jamais faire confiance aux en-têtes falsifiables Host ou X-Forwarded-Host)
  if (!IS_PROD && typeof actualServerPort === 'number' && actualServerPort > 0) {
    if (
      exactOrigin === `http://127.0.0.1:${actualServerPort}` ||
      exactOrigin === `http://localhost:${actualServerPort}`
    ) {
      return true;
    }
  }

  return false;
}

app.use(
  cors((req, callback) => {
    const rawOrigin = req.headers.origin;
    if (!rawOrigin) {
      return callback(null, { origin: true, credentials: true });
    }

    const serverAddr = (req.socket as any)?.server?.address?.();
    const actualServerPort =
      serverAddr && typeof serverAddr === 'object' && typeof serverAddr.port === 'number'
        ? serverAddr.port
        : undefined;

    if (isCorsOriginAllowed(rawOrigin, actualServerPort)) {
      return callback(null, {
        origin: true,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-Id', 'X-Boutique-Id', 'X-Signature-Sha256']
      });
    }

    return callback(null, { origin: false });
  })
);

app.use(express.json({ limit: '10mb' }));

// -------------------------------------------------------------
// Clés Cryptographiques Asymétriques Ed25519 (Secret Env Uniquement)
// -------------------------------------------------------------
let ed25519Keys: {
  publicKeySpkiBase64: string;
  privateKeyPkcs8Base64: string;
} | null = null;

export function loadEd25519KeysFromEnv() {
  const envPrivKey = process.env.FERTY_ED25519_PRIVATE_KEY?.trim();
  if (!envPrivKey) {
    ed25519Keys = null;
    console.error(
      '[FERTY Keys] FERTY_ED25519_PRIVATE_KEY absent : émission/signature de licences désactivée tant que le secret n’est pas configuré.'
    );
    return;
  }

  try {
    const privKeyObj = crypto.createPrivateKey({
      key: Buffer.from(envPrivKey, 'base64'),
      format: 'der',
      type: 'pkcs8'
    });
    const pubKeyObj = crypto.createPublicKey(privKeyObj);
    const pubSpki = pubKeyObj.export({ type: 'spki', format: 'der' });
    ed25519Keys = {
      publicKeySpkiBase64: pubSpki.toString('base64'),
      privateKeyPkcs8Base64: envPrivKey
    };
  } catch (err: any) {
    ed25519Keys = null;
    console.error(
      '[FERTY Keys] Format FERTY_ED25519_PRIVATE_KEY invalide (PKCS#8 DER Base64 attendu) : signature désactivée.',
      err?.message || ''
    );
  }
}
loadEd25519KeysFromEnv();

export function signLicenseEd25519(payload: string): string {
  if (!ed25519Keys?.privateKeyPkcs8Base64) {
    throw new Error('Clé privée Ed25519 non disponible pour la signature.');
  }
  const privKey = crypto.createPrivateKey({
    key: Buffer.from(ed25519Keys.privateKeyPkcs8Base64, 'base64'),
    format: 'der',
    type: 'pkcs8'
  });
  return crypto.sign(null, Buffer.from(payload, 'utf8'), privKey).toString('base64');
}

// -------------------------------------------------------------
// Sessions & Rate Limiting
// -------------------------------------------------------------
interface Session {
  id: string;
  userId: string;
  username: string;
  role: string;
  boutiqueId: string;
  tenantId: string;
  expiresAt: number;
}
const activeSessions = new Map<string, Session>();
const failedLoginAttempts = new Map<string, { count: number; lockedUntil: number }>();

function authenticate(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentification requise.' });
  }
  const token = authHeader.split(' ')[1];
  const session = activeSessions.get(token);
  if (!session || Date.now() > session.expiresAt) {
    if (session) activeSessions.delete(token);
    return res.status(401).json({ error: 'Session expirée ou invalide.' });
  }
  (req as any).user = session;
  next();
}

// -------------------------------------------------------------
// Persistance Multi-Tenant (Supabase principal, store mémoire/disque pour tests isolés uniquement)
// -------------------------------------------------------------
const TENANT_STORE_PATH = path.resolve(process.cwd(), 'data/ferty_tenants.json');
export interface TenantData {
  id: string;
  name: string;
  subscription: SubscriptionState;
  boutiques: Array<{ id: string; name: string }>;
  sales: any[];
  products?: any[];
  customers?: any[];
  debtPayments?: any[];
  expenses?: any[];
  settings?: Record<string, any>;
  syncedOpIds: string[];
}
let tenantStore: Record<string, TenantData> = {};

export function registerIsolatedTestSyncContext(tenant: TenantData, session: Omit<Session, 'id' | 'expiresAt'>): string {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Interdit en production.');
  }
  tenantStore[tenant.id] = {
    ...tenant,
    products: tenant.products || [],
    customers: tenant.customers || [],
    debtPayments: tenant.debtPayments || [],
    expenses: tenant.expenses || [],
    settings: tenant.settings || {},
    sales: tenant.sales || [],
    syncedOpIds: tenant.syncedOpIds || []
  };
  const token = crypto.randomBytes(24).toString('hex');
  activeSessions.set(token, {
    ...session,
    id: token,
    expiresAt: Date.now() + 3600 * 1000
  });
  return token;
}

export function getIsolatedTestTenantSnapshot(tenantId: string): TenantData | undefined {
  if (process.env.NODE_ENV === 'production') return undefined;
  return tenantStore[tenantId];
}

function initTenantStore() {
  if (process.env.NODE_ENV === 'production' || isSupabaseServerConfigured()) return;
  try {
    if (fs.existsSync(TENANT_STORE_PATH)) {
      tenantStore = JSON.parse(fs.readFileSync(TENANT_STORE_PATH, 'utf8'));
    }
  } catch (err: any) {
    console.error('[TenantStore] Erreur chargement store:', err?.message || 'Erreur inconnue');
  }
}

export function persistTenantStoreToDisk(): boolean {
  if (process.env.NODE_ENV === 'production') {
    return false;
  }
  try {
    const dir = path.dirname(TENANT_STORE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tempFile = `${TENANT_STORE_PATH}.tmp.${Date.now()}`;
    const fd = fs.openSync(tempFile, 'w');
    fs.writeFileSync(fd, JSON.stringify(tenantStore, null, 2), 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fs.renameSync(tempFile, TENANT_STORE_PATH);
    return true;
  } catch (err: any) {
    console.error('[TenantStore] Échec fsync disque:', err?.message || 'Erreur inconnue');
    return false;
  }
}
initTenantStore();

// -------------------------------------------------------------
// Validation Environnement Production (Fail-Safe)
// -------------------------------------------------------------
export function validateProductionEnvironment(): { safe: boolean; errors: string[] } {
  const errors: string[] = [];
  const users = loadUsersFromStore();

  if (hasActiveDemoAccounts(users)) {
    errors.push('Comptes de démonstration actifs en production.');
  }
  if (!isSupabaseServerConfigured()) {
    errors.push('Configuration Supabase serveur absente (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).');
  }
  if (!process.env.FERTY_ED25519_PRIVATE_KEY || !ed25519Keys?.privateKeyPkcs8Base64) {
    errors.push('Secret FERTY_ED25519_PRIVATE_KEY absent ou invalide.');
  } else if (ed25519Keys.publicKeySpkiBase64 !== FERTY_OFFICIAL_ED25519_PUBLIC_KEY_SPKI) {
    errors.push('La clé publique dérivée de FERTY_ED25519_PRIVATE_KEY ne correspond pas à src/config/cryptoKeys.ts.');
  }
  if (!process.env.MOMO_WEBHOOK_SECRET) {
    errors.push('Secret de webhook Mobile Money MOMO_WEBHOOK_SECRET absent.');
  }
  if (!process.env.FERTY_ADMIN_PASSWORD) {
    errors.push('Mot de passe administrateur FERTY_ADMIN_PASSWORD absent.');
  }

  return {
    safe: errors.length === 0,
    errors
  };
}

type OuiNon = 'oui' | 'non';
const toOuiNon = (cond: boolean): OuiNon => (cond ? 'oui' : 'non');

export function getEnvironmentHealthChecks() {
  const hasEnv = (name: string): OuiNon => toOuiNon(Boolean(process.env[name]?.trim()));

  return {
    secrets: {
      SUPABASE_URL: hasEnv('SUPABASE_URL'),
      VITE_SUPABASE_URL: hasEnv('VITE_SUPABASE_URL'),
      SUPABASE_ANON_KEY: hasEnv('SUPABASE_ANON_KEY'),
      VITE_SUPABASE_ANON_KEY: hasEnv('VITE_SUPABASE_ANON_KEY'),
      SUPABASE_SERVICE_ROLE_KEY: hasEnv('SUPABASE_SERVICE_ROLE_KEY'),
      DATABASE_URL: hasEnv('DATABASE_URL'),
      ALLOWED_ORIGINS: hasEnv('ALLOWED_ORIGINS'),
      FERTY_ADMIN_PASSWORD: hasEnv('FERTY_ADMIN_PASSWORD'),
      MOMO_WEBHOOK_SECRET: hasEnv('MOMO_WEBHOOK_SECRET'),
      FERTY_ED25519_PRIVATE_KEY: hasEnv('FERTY_ED25519_PRIVATE_KEY')
    },
    cleEd25519Valide: toOuiNon(Boolean(ed25519Keys?.privateKeyPkcs8Base64)),
    clePubliqueEd25519CorrespondCryptoKeys: toOuiNon(
      Boolean(ed25519Keys?.publicKeySpkiBase64) &&
        ed25519Keys?.publicKeySpkiBase64 === FERTY_OFFICIAL_ED25519_PUBLIC_KEY_SPKI
    ),
    supabaseServeurPret: toOuiNon(isSupabaseServerConfigured()),
    supabaseClientBuildVarsPresent: toOuiNon(
      Boolean(process.env.VITE_SUPABASE_URL?.trim() && process.env.VITE_SUPABASE_ANON_KEY?.trim())
    )
  };
}

function verifyAdminPassword(candidate: string): boolean {
  const expected = (process.env.FERTY_ADMIN_PASSWORD || '').trim();
  if (!expected || !candidate) return false;
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

// -------------------------------------------------------------
// Routes API
// -------------------------------------------------------------

// 1A. Inscription d'une nouvelle boutique (Propriétaire + PIN choisi)
app.post('/api/auth/register-boutique', async (req, res) => {
  if (!isSupabaseServerConfigured()) {
    return res.status(503).json({
      error: 'Base de données Supabase non configurée sur le serveur (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).'
    });
  }

  const clientIp = req.ip || '127.0.0.1';
  const attempts = failedLoginAttempts.get(`reg:${clientIp}`) || { count: 0, lockedUntil: 0 };
  if (Date.now() < attempts.lockedUntil) {
    const waitSec = Math.ceil((attempts.lockedUntil - Date.now()) / 1000);
    return res.status(429).json({ error: `Trop de créations depuis cette adresse. Patientez ${waitSec}s.` });
  }

  try {
    const { businessName, city, phone, ownerName, username, email, pin } = req.body || {};
    const result = await registerBoutiqueInSupabase({
      businessName: String(businessName || ''),
      city: String(city || 'Yaoundé'),
      phone: String(phone || ''),
      ownerName: String(ownerName || ''),
      username: String(username || ''),
      email: email ? String(email) : undefined,
      pin: String(pin || '')
    });

    const sessionId = crypto.randomBytes(32).toString('hex');
    const session: Session = {
      id: sessionId,
      userId: result.userRow.id,
      username: result.userRow.username,
      role: 'OWNER',
      boutiqueId: result.userRow.boutique_id || result.workspace.boutiques[0]?.id || '',
      tenantId: result.userRow.tenant_id,
      expiresAt: Date.now() + 8 * 3600 * 1000
    };
    activeSessions.set(sessionId, session);

    attempts.count += 1;
    if (attempts.count >= 10) {
      attempts.lockedUntil = Date.now() + 15 * 60 * 1000;
    }
    failedLoginAttempts.set(`reg:${clientIp}`, attempts);

    res.status(201).json({
      success: true,
      token: sessionId,
      expiresAt: session.expiresAt,
      supabaseSession: result.supabaseSession,
      user: {
        id: result.userRow.id,
        username: result.userRow.username,
        fullName: result.userRow.name,
        role: 'OWNER',
        phone: result.userRow.phone || undefined,
        email: result.userRow.email || undefined,
        boutiqueId: session.boutiqueId,
        boutiqueIds: [session.boutiqueId],
        tenantId: result.userRow.tenant_id,
        isBlocked: false
      },
      tenant: result.workspace.tenant,
      boutiques: result.workspace.boutiques,
      subscription: result.workspace.subscription,
      users: result.workspace.users
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Impossible de créer la boutique.' });
  }
});

// 1B. Authentification (Supabase PostgreSQL + Auth + PBKDF2-SHA512)
app.post('/api/auth/login', async (req, res) => {
  const rawIdentifier = String(req.body?.identifier || req.body?.username || req.body?.phone || '').trim();
  const rawPin = String(req.body?.pin || req.body?.password || '').trim();

  if (!rawIdentifier || !rawPin) {
    return res.status(400).json({ error: 'Identifiant et code PIN requis.' });
  }

  const clientIp = req.ip || '127.0.0.1';
  const attempts = failedLoginAttempts.get(clientIp) || { count: 0, lockedUntil: 0 };
  if (Date.now() < attempts.lockedUntil) {
    const waitSec = Math.ceil((attempts.lockedUntil - Date.now()) / 1000);
    return res.status(429).json({ error: `Trop de tentatives. Veuillez patienter ${waitSec} secondes.` });
  }

  // Connexion Administrateur Plateforme via secret serveur FERTY_ADMIN_PASSWORD uniquement
  if (rawIdentifier.toLowerCase() === 'ferty_admin') {
    if (!verifyAdminPassword(rawPin)) {
      attempts.count += 1;
      if (attempts.count >= 5) attempts.lockedUntil = Date.now() + 15 * 60 * 1000;
      failedLoginAttempts.set(clientIp, attempts);
      return res.status(401).json({ error: 'Identifiants administrateur incorrects ou FERTY_ADMIN_PASSWORD non configuré.' });
    }
    failedLoginAttempts.delete(clientIp);
    const sessionId = crypto.randomBytes(32).toString('hex');
    const session: Session = {
      id: sessionId,
      userId: 'ferty-platform-admin',
      username: 'ferty_admin',
      role: 'FERTY_ADMIN',
      boutiqueId: 'ferty-hq',
      tenantId: 'ferty-hq',
      expiresAt: Date.now() + 8 * 3600 * 1000
    };
    activeSessions.set(sessionId, session);
    return res.json({
      success: true,
      token: sessionId,
      expiresAt: session.expiresAt,
      supabaseSession: null,
      user: {
        id: session.userId,
        username: session.username,
        fullName: 'Direction FERTY (Plateforme)',
        role: 'FERTY_ADMIN',
        boutiqueId: 'ferty-hq',
        boutiqueIds: [],
        tenantId: 'ferty-hq',
        isBlocked: false
      },
      boutiques: [],
      users: []
    });
  }

  if (!isSupabaseServerConfigured()) {
    return res.status(503).json({
      error: 'Serveur Supabase non configuré : définissez SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY.'
    });
  }

  try {
    const authRes = await verifySupabaseUserCredentials(rawIdentifier, rawPin);
    if (!authRes.ok) {
      if (authRes.code === 'ACCOUNT_BLOCKED') {
        return res.status(403).json({
          error: 'ACCOUNT_BLOCKED',
          message: authRes.message
        });
      }
      attempts.count += 1;
      if (attempts.count >= 5) {
        attempts.lockedUntil = Date.now() + 15 * 60 * 1000;
      }
      failedLoginAttempts.set(clientIp, attempts);
      return res.status(401).json({ error: 'Identifiant ou code PIN incorrect.' });
    }

    failedLoginAttempts.delete(clientIp);

    const sessionId = crypto.randomBytes(32).toString('hex');
    const defaultBoutiqueId =
      authRes.user.boutique_id || authRes.workspace.boutiques[0]?.id || '';
    const session: Session = {
      id: sessionId,
      userId: authRes.user.id,
      username: authRes.user.username,
      role: authRes.user.role,
      boutiqueId: defaultBoutiqueId,
      tenantId: authRes.user.tenant_id,
      expiresAt: Date.now() + 8 * 3600 * 1000
    };
    activeSessions.set(sessionId, session);

    return res.json({
      success: true,
      token: sessionId,
      expiresAt: session.expiresAt,
      supabaseSession: authRes.supabaseSession,
      user: {
        id: authRes.user.id,
        username: authRes.user.username,
        fullName: authRes.user.name,
        role: authRes.user.role,
        phone: authRes.user.phone || undefined,
        email: authRes.user.email || undefined,
        boutiqueId: defaultBoutiqueId,
        boutiqueIds:
          authRes.user.role === 'OWNER'
            ? authRes.workspace.boutiques.map((b: any) => b.id)
            : [defaultBoutiqueId],
        tenantId: authRes.user.tenant_id,
        isBlocked: false
      },
      tenant: authRes.workspace.tenant,
      boutiques: authRes.workspace.boutiques,
      subscription: authRes.workspace.subscription,
      users: authRes.workspace.users
    });
  } catch (err: any) {
    console.error('[FERTY Auth] Erreur connexion Supabase:', err?.message || 'Erreur inconnue');
    return res.status(500).json({ error: 'Erreur lors de la vérification des identifiants.' });
  }
});

app.post('/api/admin/login', (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '').trim();
  const clientIp = req.ip || '127.0.0.1';
  const attempts = failedLoginAttempts.get(`adm:${clientIp}`) || { count: 0, lockedUntil: 0 };

  if (Date.now() < attempts.lockedUntil) {
    const waitSec = Math.ceil((attempts.lockedUntil - Date.now()) / 1000);
    return res.status(429).json({ success: false, message: `Trop de tentatives. Patientez ${waitSec}s.` });
  }

  if (username !== 'ferty_admin' || !verifyAdminPassword(password)) {
    attempts.count += 1;
    if (attempts.count >= 5) attempts.lockedUntil = Date.now() + 15 * 60 * 1000;
    failedLoginAttempts.set(`adm:${clientIp}`, attempts);
    return res.status(401).json({ success: false, message: 'Identifiants administrateur invalides.' });
  }

  failedLoginAttempts.delete(`adm:${clientIp}`);
  const sessionId = crypto.randomBytes(32).toString('hex');
  activeSessions.set(sessionId, {
    id: sessionId,
    userId: 'ferty-platform-admin',
    username: 'ferty_admin',
    role: 'FERTY_ADMIN',
    boutiqueId: 'ferty-hq',
    tenantId: 'ferty-hq',
    expiresAt: Date.now() + 8 * 3600 * 1000
  });
  return res.json({ success: true, token: sessionId });
});

app.get('/api/auth/me', authenticate, async (req, res) => {
  const session = (req as any).user as Session;
  if (session.role === 'FERTY_ADMIN') {
    return res.json({ success: true, role: 'FERTY_ADMIN', isBlocked: false });
  }
  if (!isSupabaseServerConfigured()) {
    return res.status(503).json({ error: 'Supabase non configuré.' });
  }
  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data: userRow, error } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('id', session.userId)
      .eq('tenant_id', session.tenantId)
      .single();

    if (error || !userRow || !userRow.is_active) {
      return res.status(401).json({ error: 'Compte introuvable ou désactivé.' });
    }
    const workspace = await loadTenantWorkspaceServer(userRow);
    if (userRow.is_blocked || workspace.tenant.is_blocked) {
      return res.status(403).json({
        error: 'ACCOUNT_BLOCKED',
        message: userRow.block_reason || workspace.tenant.block_reason || 'Compte suspendu.'
      });
    }
    return res.json({
      success: true,
      user: {
        id: userRow.id,
        username: userRow.username,
        fullName: userRow.name,
        role: userRow.role,
        phone: userRow.phone || undefined,
        boutiqueId: userRow.boutique_id,
        boutiqueIds:
          userRow.role === 'OWNER'
            ? workspace.boutiques.map((b: any) => b.id)
            : [userRow.boutique_id],
        tenantId: userRow.tenant_id,
        isBlocked: false
      },
      boutiques: workspace.boutiques,
      subscription: workspace.subscription,
      users: workspace.users
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erreur synchronisation profil.' });
  }
});

// 1C. Création et gestion des employés par le propriétaire authentifié
app.post('/api/users/employees', authenticate, async (req, res) => {
  const session = (req as any).user as Session;
  if (session.role !== 'OWNER') {
    return res.status(403).json({ error: 'Seul le propriétaire peut créer des employés.' });
  }
  if (!isSupabaseServerConfigured()) {
    return res.status(503).json({ error: 'Supabase non configuré sur le serveur.' });
  }

  try {
    const { fullName, username, phone, role, boutiqueId, pin } = req.body || {};
    const employee = await createEmployeeInSupabase({
      tenantId: session.tenantId,
      boutiqueId: String(boutiqueId || session.boutiqueId),
      fullName: String(fullName || ''),
      username: String(username || ''),
      phone: String(phone || ''),
      role: String(role || 'CASHIER'),
      pin: String(pin || '')
    });
    return res.status(201).json({ success: true, employee });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Impossible de créer l’employé.' });
  }
});

// 1D. Création d'une boutique supplémentaire (PRO uniquement)
app.post('/api/boutiques', authenticate, async (req, res) => {
  const session = (req as any).user as Session;
  if (session.role !== 'OWNER') {
    return res.status(403).json({ error: 'Seul le propriétaire peut ajouter une boutique.' });
  }
  if (!isSupabaseServerConfigured()) {
    return res.status(503).json({ error: 'Supabase non configuré sur le serveur.' });
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { name, city, address, phone } = req.body || {};
    const cleanName = String(name || '').trim();
    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Nom de boutique invalide.' });
    }

    const { data: subRow } = await supabaseAdmin
      .from('subscriptions')
      .select('plan_id')
      .eq('tenant_id', session.tenantId)
      .single();
    const planId = (subRow?.plan_id as PlanId) || 'START';
    const planConfig = FERTY_PLANS[planId];

    const { count } = await supabaseAdmin
      .from('boutiques')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', session.tenantId);

    if ((count || 0) >= planConfig.maxBoutiques) {
      return res.status(403).json({
        error: `Quota boutiques atteint (${planConfig.maxBoutiques} max pour ${planConfig.name}).`
      });
    }

    const boutiqueId = `b-${crypto.randomBytes(5).toString('hex')}`;
    const code = `BTK-0${(count || 0) + 1}`;
    const { error: insertErr } = await supabaseAdmin.from('boutiques').insert({
      id: boutiqueId,
      tenant_id: session.tenantId,
      name: cleanName,
      code,
      city: String(city || 'Yaoundé').trim(),
      address: String(address || '').trim(),
      phone: String(phone || '').trim(),
      is_default: false
    });
    if (insertErr) throw new Error(insertErr.message);

    await supabaseAdmin.from('store_settings').insert({
      boutique_id: boutiqueId,
      tenant_id: session.tenantId,
      store_name: cleanName,
      slogan: 'Le commerce, en toute simplicité.',
      city: String(city || 'Yaoundé').trim(),
      phone: String(phone || '').trim(),
      tax_rate_percent: 0,
      currency: 'FCFA',
      receipt_header: `${cleanName}\n${String(city || 'Yaoundé').trim()}`,
      receipt_footer: 'Merci pour votre visite !'
    });

    return res.status(201).json({
      success: true,
      boutique: {
        id: boutiqueId,
        name: cleanName,
        code,
        city: String(city || 'Yaoundé').trim(),
        address: String(address || '').trim(),
        phone: String(phone || '').trim(),
        isDefault: false
      }
    });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Impossible de créer la boutique.' });
  }
});

app.post('/api/auth/logout', authenticate, (req, res) => {
  const token = (req.headers.authorization || '').split(' ')[1];
  if (token) activeSessions.delete(token);
  res.json({ success: true, message: 'Session révoquée avec succès.' });
});

// 2. Émission de licence Ed25519 sécurisée
app.post('/api/license/issue', authenticate, async (req, res) => {
  const session = (req as any).user as Session;
  const requestedBoutiqueId = req.body.boutiqueId || session.boutiqueId;

  // Isolation multi-tenant stricte
  if (session.role !== 'FERTY_ADMIN' && session.role !== 'OWNER' && session.boutiqueId !== requestedBoutiqueId) {
    return res.status(403).json({ error: 'Accès inter-boutique formellement interdit.' });
  }

  let sub: SubscriptionState | null = null;
  if (isSupabaseServerConfigured()) {
    const supabaseAdmin = getSupabaseAdmin();
    if (session.role === 'OWNER') {
      const { data: ownBoutique } = await supabaseAdmin
        .from('boutiques')
        .select('id')
        .eq('id', requestedBoutiqueId)
        .eq('tenant_id', session.tenantId)
        .single();
      if (!ownBoutique) {
        return res.status(403).json({ error: 'Accès inter-boutique formellement interdit.' });
      }
    }
    const { data: subRow } = await supabaseAdmin
      .from('subscriptions')
      .select('*')
      .eq('tenant_id', session.tenantId)
      .single();
    if (subRow) {
      sub = await mapSubscriptionRow(subRow);
    }
  } else {
    const tenant = tenantStore[session.tenantId];
    if (tenant) sub = tenant.subscription;
  }

  if (!sub) {
    return res.status(404).json({ error: 'Dossier abonnement introuvable.' });
  }

  const now = Date.now();
  const expiresAt = sub.status === 'TRIAL_ACTIVE' ? sub.trialExpiresAt : sub.currentPeriodExpiresAt;

  if (sub.status !== 'ACTIVE' && sub.status !== 'TRIAL_ACTIVE') {
    return res.status(403).json({
      error: 'Émission de licence refusée : aucun abonnement payé ou essai actif.',
      status: sub.status
    });
  }

  if (!expiresAt || expiresAt <= now) {
    return res.status(403).json({
      error: 'Émission de licence refusée : période d’abonnement ou d’essai expirée.',
      status: 'EXPIRED'
    });
  }

  if (!ed25519Keys?.privateKeyPkcs8Base64) {
    return res.status(503).json({
      error: 'Signature de licence indisponible : secret FERTY_ED25519_PRIVATE_KEY non configuré.'
    });
  }

  const deviceFingerprint = String(req.body?.deviceFingerprint || 'device-default').trim().slice(0, 128) || 'device-default';
  const nonce = crypto.randomBytes(16).toString('hex');

  // Payload signé avec les valeurs STRICTEMENT validées par le serveur
  const payloadToSign = `${requestedBoutiqueId}|${sub.planId}|${sub.status}|${expiresAt}|${deviceFingerprint}|${nonce}`;
  const signature = signLicenseEd25519(payloadToSign);

  res.json({
    boutiqueId: requestedBoutiqueId,
    planId: sub.planId,
    status: sub.status,
    issuedAt: now,
    expiresAt,
    nonce,
    deviceFingerprint,
    signature
  });
});

// 3. Paiements Mobile Money Cameroun
const processedPaymentRefs = new Set<string>();

// Activation persistée : transaction (anti-rejeu par référence unique) puis abonnement
async function activateSubscriptionInSupabase(p: {
  tenantId: string; planId: PlanId; reference: string; operator: string;
  amountFCFA: number; phone: string; verifiedBy: string;
}): Promise<{ ok: boolean; status: number; error?: string }> {
  const db = getSupabaseAdmin();
  const now = new Date();
  const { data: existing, error: readErr } = await db.from('payment_transactions')
    .select('id, status, tenant_id').eq('transaction_reference', p.reference).maybeSingle();
  if (readErr) return { ok: false, status: 503, error: 'Lecture du paiement impossible.' };
  if (existing && (existing.status === 'REJECTED' || existing.tenant_id !== p.tenantId)) {
    return { ok: false, status: 409, error: 'Référence déjà utilisée ou rejetée.' };
  }
  const { data: sub } = await db.from('subscriptions')
    .select('last_payment_reference').eq('tenant_id', p.tenantId).maybeSingle();
  if (!sub) return { ok: false, status: 404, error: 'Abonnement introuvable.' };
  if (existing?.status === 'CONFIRMED' && sub.last_payment_reference === p.reference) {
    return { ok: false, status: 409, error: 'Transaction déjà traitée.' };
  }
  const tx = {
    tenant_id: p.tenantId, plan_id: p.planId, operator: p.operator,
    transaction_reference: p.reference, phone_number: p.phone,
    amount_fcfa: p.amountFCFA, currency: 'XAF', status: 'CONFIRMED',
    verified_by: p.verifiedBy, verified_at: now.toISOString()
  };
  const { error: txErr } = existing
    ? await db.from('payment_transactions').update(tx).eq('id', existing.id)
    : await db.from('payment_transactions').insert({ id: crypto.randomUUID(), ...tx });
  if (txErr) return { ok: false, status: 409, error: 'Enregistrement du paiement refusé.' };
  const { error: subErr } = await db.from('subscriptions').update({
    plan_id: p.planId, status: 'ACTIVE',
    current_period_expires_at: new Date(now.getTime() + 30 * 86400000).toISOString(),
    last_payment_reference: p.reference, last_payment_operator: p.operator,
    updated_at: now.toISOString()
  }).eq('tenant_id', p.tenantId);
  if (subErr) return { ok: false, status: 500, error: 'Abonnement non activé. Relancez la validation.' };
  return { ok: true, status: 200 };
}

app.post('/api/subscription/confirm', async (req, res) => {
  const { transactionReference, operator, amountFCFA, currency, planId, tenantId } = req.body;
  const signatureHeader = req.headers['x-signature-sha256'] as string;

  if (!transactionReference) {
    return res.status(400).json({ error: 'Référence de transaction requise.' });
  }

  // Anti-Replay strict
  if (processedPaymentRefs.has(transactionReference)) {
    return res.status(409).json({
      error: 'Transaction déjà traitée (Anti-Replay). Activation en double interdite.',
      errorCode: 'DUPLICATE_TRANSACTION'
    });
  }

  const webhookSecret = process.env.MOMO_WEBHOOK_SECRET;
  let isCryptographicallyVerified = false;

  if (webhookSecret && signatureHeader) {
    const computedSig = crypto.createHmac('sha256', webhookSecret)
      .update(JSON.stringify(req.body))
      .digest('hex');
    const sigBuf = Buffer.from(signatureHeader);
    const compBuf = Buffer.from(computedSig);
    if (sigBuf.length === compBuf.length && crypto.timingSafeEqual(sigBuf, compBuf)) {
      isCryptographicallyVerified = true;
    }
  }

  // En l'absence de preuve cryptographique / webhook validé, conserver PENDING_VERIFICATION
  if (!isCryptographicallyVerified) {
    return res.status(202).json({
      success: false,
      status: 'PENDING_VERIFICATION',
      transactionReference,
      message: 'Paiement en attente de vérification par l’opérateur Mobile Money. Aucune activation anticipée.'
    });
  }

  // Validation montant et devise
  const expectedPlan = FERTY_PLANS[planId as PlanId];
  if (!expectedPlan || currency !== 'XAF' || amountFCFA < expectedPlan.priceMonthlyFCFA) {
    return res.status(400).json({
      error: 'Montant, devise ou package non conforme.',
      errorCode: 'INVALID_PAYMENT_PAYLOAD'
    });
  }

  if (process.env.NODE_ENV === 'production' && !isSupabaseServerConfigured()) {
    return res.status(503).json({
      error: 'Base de données Supabase indisponible en production. Aucune écriture locale autorisée.'
    });
  }

  if (isSupabaseServerConfigured()) {
    const result = await activateSubscriptionInSupabase({
      tenantId: String(tenantId || ''), planId: planId as PlanId,
      reference: String(transactionReference), operator: String(operator || ''),
      amountFCFA: Number(amountFCFA), phone: String(req.body.phoneNumber || 'non renseigné'),
      verifiedBy: 'WEBHOOK'
    });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
  }

  processedPaymentRefs.add(transactionReference);

  // Mise à jour de l'abonnement (hors production uniquement si store de test)
  const targetTenantId = tenantId || 'b-default';
  if (process.env.NODE_ENV !== 'production' && tenantStore[targetTenantId]) {
    tenantStore[targetTenantId].subscription = {
      planId: planId as PlanId,
      status: 'ACTIVE',
      startedAt: Date.now(),
      trialExpiresAt: Date.now() + 14 * 86400000,
      currentPeriodExpiresAt: Date.now() + 30 * 86400000,
      explicitAutoRenewConsent: false,
      lastPaymentReference: transactionReference,
      lastPaymentOperator: operator
    };
    persistTenantStoreToDisk();
  }

  res.json({
    success: true,
    status: 'ACTIVE',
    transactionReference,
    message: 'Paiement confirmé et abonnement activé avec succès.'
  });
});

// Paiement manuel : déclaration par le propriétaire, validation par l'administrateur
app.post('/api/payments/declare', authenticate, async (req, res) => {
  const session = (req as any).user as Session;
  const { planId, operator, reference, phone } = req.body || {};
  const plan = FERTY_PLANS[planId as PlanId];
  const ref = String(reference || '').trim();
  if (session.role !== 'OWNER') return res.status(403).json({ error: 'Seul le propriétaire peut payer.' });
  if (!plan || !['MTN_MOMO', 'ORANGE_MONEY'].includes(operator) || !/^[A-Za-z0-9._-]{6,64}$/.test(ref) || !String(phone || '').trim()) {
    return res.status(400).json({ error: 'Vérifiez le numéro et la référence.' });
  }
  if (!isSupabaseServerConfigured()) return res.status(503).json({ error: 'Service indisponible.' });
  const { error } = await getSupabaseAdmin().from('payment_transactions').insert({
    id: crypto.randomUUID(), tenant_id: session.tenantId, plan_id: planId, operator,
    transaction_reference: ref, phone_number: String(phone).trim().slice(0, 32),
    amount_fcfa: plan.priceMonthlyFCFA, currency: 'XAF', status: 'PENDING_VERIFICATION'
  });
  if (error) return res.status(409).json({ error: 'Référence déjà envoyée ou refusée.' });
  res.status(201).json({ success: true });
});

app.get('/api/admin/payments/pending', authenticate, async (req, res) => {
  if ((req as any).user.role !== 'FERTY_ADMIN') return res.status(403).json({ error: 'Accès refusé.' });
  if (!isSupabaseServerConfigured()) return res.status(503).json({ error: 'Service indisponible.' });
  const { data, error } = await getSupabaseAdmin().from('payment_transactions')
    .select('*').eq('status', 'PENDING_VERIFICATION').order('created_at');
  if (error) return res.status(500).json({ error: 'Lecture impossible.' });
  res.json({ payments: data });
});

app.post('/api/admin/payments/:id/reject', authenticate, async (req, res) => {
  const session = (req as any).user as Session;
  if (session.role !== 'FERTY_ADMIN') return res.status(403).json({ error: 'Accès refusé.' });
  if (!isSupabaseServerConfigured()) return res.status(503).json({ error: 'Service indisponible.' });
  const { error } = await getSupabaseAdmin().from('payment_transactions')
    .update({ status: 'REJECTED', verified_by: session.username, verified_at: new Date().toISOString() })
    .eq('transaction_reference', req.params.id).eq('status', 'PENDING_VERIFICATION');
  if (error) return res.status(500).json({ error: 'Rejet impossible.' });
  res.json({ success: true });
});

// Validation manuelle par un administrateur autorisé
app.post('/api/admin/payments/:id/verify', authenticate, async (req, res) => {
  const session = (req as any).user as Session;
  if (session.role !== 'FERTY_ADMIN') {
    return res.status(403).json({ error: 'Action réservée aux administrateurs de la plateforme.' });
  }

  const txRef = req.params.id;
  const { planId, tenantId } = req.body;

  if (processedPaymentRefs.has(txRef)) {
    return res.status(409).json({ error: 'Transaction déjà traitée.' });
  }

  if (process.env.NODE_ENV === 'production' && !isSupabaseServerConfigured()) {
    return res.status(503).json({
      error: 'Base de données Supabase indisponible en production. Aucune écriture locale autorisée.'
    });
  }

  if (isSupabaseServerConfigured()) {
    const plan = FERTY_PLANS[planId as PlanId];
    if (!tenantId || !plan) return res.status(400).json({ error: 'tenantId et planId valides requis.' });
    const result = await activateSubscriptionInSupabase({
      tenantId: String(tenantId), planId: planId as PlanId, reference: String(txRef),
      operator: 'MANUAL_ADMIN', amountFCFA: plan.priceMonthlyFCFA,
      phone: String(req.body.phoneNumber || 'non renseigné'), verifiedBy: session.username
    });
    if (!result.ok) return res.status(result.status).json({ error: result.error });
  }

  processedPaymentRefs.add(txRef);
  const targetTenantId = tenantId || session.tenantId || 'b-default';

  if (process.env.NODE_ENV !== 'production' && tenantStore[targetTenantId]) {
    tenantStore[targetTenantId].subscription = {
      planId: (planId as PlanId) || 'BUSINESS',
      status: 'ACTIVE',
      startedAt: Date.now(),
      trialExpiresAt: Date.now() + 14 * 86400000,
      currentPeriodExpiresAt: Date.now() + 30 * 86400000,
      explicitAutoRenewConsent: false,
      lastPaymentReference: txRef,
      lastPaymentOperator: 'MANUAL_ADMIN'
    };
    persistTenantStoreToDisk();
  }

  res.json({
    success: true,
    status: 'ACTIVE',
    verifiedBy: session.username,
    verifiedAt: Date.now()
  });
});

function hasCrossTenantOrBoutiqueConflict(
  collectionKey: 'sales' | 'products' | 'customers' | 'debtPayments' | 'expenses',
  entityId: string,
  expectedTenantId: string,
  expectedBoutiqueId: string
): boolean {
  for (const t of Object.values(tenantStore)) {
    const list = (t[collectionKey] || []) as any[];
    const match = list.find((item: any) => item && String(item.id) === entityId);
    if (match) {
      if (t.id !== expectedTenantId) return true;
      if (match.boutiqueId && String(match.boutiqueId) !== expectedBoutiqueId) return true;
    }
  }
  return false;
}

// 4. Synchronisation Idempotente multi-entités (Supabase obligatoire en production, store isolé en test uniquement)
app.post('/api/sync/batch', authenticate, async (req, res) => {
  const session = (req as any).user as Session;
  const { operations } = req.body;

  if (!Array.isArray(operations)) {
    return res.status(400).json({ error: 'Format invalide : operations[] requis.' });
  }

  if (isSupabaseServerConfigured()) {
    try {
      const syncResult = await syncBatchOperationsInSupabase(session, operations);
      return res.json({
        success: true,
        processed: syncResult.processed,
        updatedProducts: syncResult.updatedProducts,
        updatedCustomers: syncResult.updatedCustomers,
        serverTimestamp: Date.now()
      });
    } catch (err: any) {
      return res.status(503).json({
        error: err?.message || 'Erreur de synchronisation serveur Supabase. Opérations conservées en attente.',
        processed: operations.map((o: any) => ({
          id: o?.id,
          status: 'FAILED' as const,
          error: 'SUPABASE_SYNC_FAILED'
        }))
      });
    }
  }

  // En production, ne JAMAIS écrire dans les fichiers JSON si Supabase est absent ou en panne
  if (process.env.NODE_ENV === 'production') {
    return res.status(503).json({
      error: 'Base de données Supabase absente ou indisponible en production. Opérations conservées en attente sur le terminal.',
      processed: operations.map((o: any) => ({
        id: o?.id,
        status: 'FAILED' as const,
        error: 'SUPABASE_UNAVAILABLE_PENDING'
      }))
    });
  }

  const tenant = tenantStore[session.tenantId];
  if (!tenant) {
    return res.status(404).json({ error: 'Tenant introuvable.' });
  }

  tenant.sales ||= [];
  tenant.products ||= [];
  tenant.customers ||= [];
  tenant.debtPayments ||= [];
  tenant.expenses ||= [];
  tenant.settings ||= {};
  tenant.syncedOpIds ||= [];

  const processed: Array<{ id: string; status: 'SYNCED' | 'FAILED'; error?: string }> = [];
  const updatedProductsMap = new Map<string, number>();
  const updatedCustomersMap = new Map<string, number>();

  for (const op of operations) {
    if (!op || !op.id || !op.payload) {
      if (op?.id) processed.push({ id: op.id, status: 'FAILED', error: 'Opération incomplète.' });
      continue;
    }

    const opId = String(op.id);

    // Conflit d'identifiant d'opération avec un autre tenant
    const foreignOp = Object.values(tenantStore).some(
      t => t.id !== session.tenantId && Array.isArray(t.syncedOpIds) && t.syncedOpIds.includes(opId)
    );
    if (foreignOp) {
      processed.push({ id: opId, status: 'FAILED', error: 'Conflit identifiant opération inter-boutique.' });
      continue;
    }

    // Idempotence stricte : si déjà synchronisé, ne jamais dupliquer ni re-décrémenter
    if (tenant.syncedOpIds.includes(opId)) {
      processed.push({ id: opId, status: 'SYNCED' });
      continue;
    }

    const targetBoutiqueId = String(op.payload.boutiqueId || session.boutiqueId);
    const belongsToTenant =
      tenant.boutiques.length > 0 && tenant.boutiques.some(b => b.id === targetBoutiqueId);
    if (!belongsToTenant) {
      processed.push({ id: opId, status: 'FAILED', error: 'Boutique étrangère au commerce.' });
      continue;
    }
    if (session.role !== 'FERTY_ADMIN' && session.role !== 'OWNER' && targetBoutiqueId !== session.boutiqueId) {
      processed.push({ id: opId, status: 'FAILED', error: 'Boutique interdite.' });
      continue;
    }

    if (op.entityType === 'SALE') {
      const s = op.payload;
      const saleId = String(s.id);
      const customerId = s.customerId || s.customer?.id || null;
      if (s.paymentMethod === 'CREDIT' && !customerId) {
        processed.push({ id: opId, status: 'FAILED', error: 'Client obligatoire pour vente à crédit.' });
        continue;
      }

      if (hasCrossTenantOrBoutiqueConflict('sales', saleId, session.tenantId, targetBoutiqueId)) {
        processed.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur cette vente.' });
        continue;
      }
      if (
        customerId &&
        hasCrossTenantOrBoutiqueConflict('customers', String(customerId), session.tenantId, targetBoutiqueId)
      ) {
        processed.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur ce client.' });
        continue;
      }

      const soldQtyByProduct = new Map<string, number>();
      let itemConflict = false;
      if (Array.isArray(s.items)) {
        for (const it of s.items) {
          const pid = it?.productId || it?.product?.id;
          if (pid) {
            const pidStr = String(pid);
            if (hasCrossTenantOrBoutiqueConflict('products', pidStr, session.tenantId, targetBoutiqueId)) {
              itemConflict = true;
              break;
            }
            const qty = Math.max(1, Math.round(Number(it.quantity || 1)));
            soldQtyByProduct.set(pidStr, (soldQtyByProduct.get(pidStr) || 0) + qty);
          }
        }
      }
      if (itemConflict) {
        processed.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur un produit vendu.' });
        continue;
      }

      const existingIdx = tenant.sales.findIndex((existing: any) => existing.id === saleId);
      const saleAlreadyExisted = existingIdx >= 0;
      if (saleAlreadyExisted) tenant.sales[existingIdx] = { ...s, boutiqueId: targetBoutiqueId, syncStatus: 'SYNCED' };
      else tenant.sales.push({ ...s, boutiqueId: targetBoutiqueId, syncStatus: 'SYNCED' });

      if (!saleAlreadyExisted) {
        for (const [pid, soldQty] of soldQtyByProduct.entries()) {
          const prod = tenant.products.find(
            (p: any) => String(p.id) === pid && (!p.boutiqueId || String(p.boutiqueId) === targetBoutiqueId)
          );
          if (prod) {
            const nextStock = Math.max(0, Math.round(Number(prod.currentStock || 0)) - soldQty);
            prod.currentStock = nextStock;
            prod.updatedAt = Date.now();
            updatedProductsMap.set(pid, nextStock);
          }
        }

        const balanceDue = Math.round(
          Number(s.balanceDue ?? (s.paymentMethod === 'CREDIT' ? s.finalTotal || 0 : 0))
        );
        if (balanceDue > 0 && customerId) {
          const cust = tenant.customers.find(
            (c: any) =>
              String(c.id) === String(customerId) &&
              (!c.boutiqueId || String(c.boutiqueId) === targetBoutiqueId)
          );
          if (cust) {
            const nextDebt = Math.max(0, Math.round(Number(cust.currentDebt || 0)) + balanceDue);
            cust.currentDebt = nextDebt;
            updatedCustomersMap.set(String(customerId), nextDebt);
          }
        }
      }

      tenant.syncedOpIds.push(opId);
      processed.push({ id: opId, status: 'SYNCED' });
    } else if (op.entityType === 'PRODUCT') {
      const p = op.payload;
      const prodId = String(p.id);
      if (hasCrossTenantOrBoutiqueConflict('products', prodId, session.tenantId, targetBoutiqueId)) {
        processed.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur ce produit.' });
        continue;
      }
      const idx = tenant.products.findIndex((existing: any) => existing.id === prodId);
      let nextStock: number;
      if (idx < 0) {
        nextStock = Math.max(0, Math.round(Number(p.currentStock || 0)));
        const { stockDelta: _omit, ...cleanProd } = p;
        tenant.products.push({ ...cleanProd, boutiqueId: targetBoutiqueId, currentStock: nextStock });
      } else {
        const existingProd = tenant.products[idx];
        if (typeof p.stockDelta === 'number' && Number.isFinite(p.stockDelta)) {
          nextStock = Math.max(0, Math.round(Number(existingProd.currentStock || 0)) + Math.round(p.stockDelta));
        } else {
          nextStock = Math.max(0, Math.round(Number(existingProd.currentStock || 0)));
        }
        const { stockDelta: _omit, ...cleanProd } = p;
        tenant.products[idx] = { ...cleanProd, boutiqueId: targetBoutiqueId, currentStock: nextStock };
      }
      updatedProductsMap.set(prodId, nextStock);
      tenant.syncedOpIds.push(opId);
      processed.push({ id: opId, status: 'SYNCED' });
    } else if (op.entityType === 'CUSTOMER') {
      const c = op.payload;
      const custId = String(c.id);
      if (hasCrossTenantOrBoutiqueConflict('customers', custId, session.tenantId, targetBoutiqueId)) {
        processed.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur ce client.' });
        continue;
      }
      const idx = tenant.customers.findIndex((existing: any) => existing.id === custId);
      let nextDebt: number;
      if (idx < 0) {
        nextDebt = Math.max(0, Math.round(Number(c.currentDebt || 0)));
        tenant.customers.push({ ...c, boutiqueId: targetBoutiqueId, currentDebt: nextDebt });
      } else {
        nextDebt = Math.max(0, Math.round(Number(tenant.customers[idx].currentDebt || 0)));
        tenant.customers[idx] = { ...c, boutiqueId: targetBoutiqueId, currentDebt: nextDebt };
      }
      updatedCustomersMap.set(custId, nextDebt);
      tenant.syncedOpIds.push(opId);
      processed.push({ id: opId, status: 'SYNCED' });
    } else if (op.entityType === 'DEBT_PAYMENT') {
      const dp = op.payload;
      const dpId = String(dp.id);
      if (hasCrossTenantOrBoutiqueConflict('debtPayments', dpId, session.tenantId, targetBoutiqueId)) {
        processed.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur ce paiement de dette.' });
        continue;
      }
      if (hasCrossTenantOrBoutiqueConflict('customers', String(dp.customerId), session.tenantId, targetBoutiqueId)) {
        processed.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur ce client.' });
        continue;
      }
      const cust = tenant.customers.find(
        (c: any) =>
          String(c.id) === String(dp.customerId) &&
          (!c.boutiqueId || String(c.boutiqueId) === targetBoutiqueId)
      );
      if (!cust) {
        processed.push({ id: opId, status: 'FAILED', error: 'Client introuvable pour ce remboursement.' });
        continue;
      }
      const idx = tenant.debtPayments.findIndex((existing: any) => existing.id === dpId);
      const alreadyExisted = idx >= 0;
      if (alreadyExisted) tenant.debtPayments[idx] = { ...dp, boutiqueId: targetBoutiqueId };
      else tenant.debtPayments.push({ ...dp, boutiqueId: targetBoutiqueId });

      if (!alreadyExisted) {
        const payAmount = Math.max(1, Math.round(Number(dp.amount || 0)));
        const nextDebt = Math.max(0, Math.round(Number(cust.currentDebt || 0)) - payAmount);
        cust.currentDebt = nextDebt;
        updatedCustomersMap.set(String(dp.customerId), nextDebt);
      }
      tenant.syncedOpIds.push(opId);
      processed.push({ id: opId, status: 'SYNCED' });
    } else if (op.entityType === 'EXPENSE') {
      const exp = op.payload;
      const expId = String(exp.id);
      if (hasCrossTenantOrBoutiqueConflict('expenses', expId, session.tenantId, targetBoutiqueId)) {
        processed.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur cette dépense.' });
        continue;
      }
      const idx = tenant.expenses.findIndex((existing: any) => existing.id === expId);
      if (idx >= 0) tenant.expenses[idx] = { ...exp, boutiqueId: targetBoutiqueId };
      else tenant.expenses.push({ ...exp, boutiqueId: targetBoutiqueId });
      tenant.syncedOpIds.push(opId);
      processed.push({ id: opId, status: 'SYNCED' });
    } else if (op.entityType === 'SETTINGS') {
      tenant.settings[targetBoutiqueId] = op.payload;
      tenant.syncedOpIds.push(opId);
      processed.push({ id: opId, status: 'SYNCED' });
    } else {
      processed.push({ id: opId, status: 'FAILED', error: `Type non supporté: ${op.entityType}` });
    }
  }

  // Persistance physique OBLIGATOIRE avec fsync (uniquement hors production)
  const persisted = persistTenantStoreToDisk();
  if (!persisted) {
    return res.status(500).json({
      error: 'Échec d’écriture physique sur le stockage serveur. Aucune opération validée.',
      processed: operations.map((o: any) => ({ id: o?.id, status: 'FAILED', error: 'FSYNC_DISK_FAILED' }))
    });
  }

  return res.json({
    success: true,
    processed,
    updatedProducts: Array.from(updatedProductsMap.entries()).map(([id, currentStock]) => ({
      id,
      currentStock
    })),
    updatedCustomers: Array.from(updatedCustomersMap.entries()).map(([id, currentDebt]) => ({
      id,
      currentDebt
    })),
    serverTimestamp: Date.now()
  });
});

// Clé publique officielle pour les clients
app.get('/api/license/public-key', (req, res) => {
  res.json({
    algorithm: 'Ed25519',
    format: 'SPKI',
    publicKey: ed25519Keys?.publicKeySpkiBase64 || ''
  });
});

// Santé serveur & contrôle production (valeurs oui/non uniquement, aucun secret affiché)
app.get('/api/health', (req, res) => {
  const prodCheck = validateProductionEnvironment();
  res.json({
    status: 'healthy',
    mode: process.env.NODE_ENV || 'development',
    productionReady: prodCheck.safe,
    productionIssues: prodCheck.errors,
    checks: getEnvironmentHealthChecks(),
    timestamp: Date.now()
  });
});

// Blocage explicite 404 pour chemins sensibles, archives, APK et /audit (jamais de fallback SPA 200 ni de téléchargement)
const BLOCKED_PUBLIC_EXTENSIONS = /\.(txt|zip|apk|tar|gz|tgz|rar|7z|sql|bak|env|pem|key|der|log)$/i;
app.use((req, res, next) => {
  const reqPath = req.path || '/';
  if (
    reqPath === '/audit' ||
    reqPath.startsWith('/audit/') ||
    reqPath.startsWith('/data/') ||
    reqPath.startsWith('/migrations/') ||
    reqPath === '/server.ts' ||
    reqPath.startsWith('/.env') ||
    BLOCKED_PUBLIC_EXTENSIONS.test(reqPath)
  ) {
    return res.status(404).type('text/plain; charset=utf-8').send('404 Introuvable');
  }
  next();
});

// Configuration Vite Middleware en dev ou distribution statique
async function setupViteOrStatic() {
  if (!IS_PROD) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          return res.status(404).json({ error: 'Route API introuvable.' });
        }
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }
}

const isDirectExecution = process.argv[1] && process.argv[1].endsWith('server.ts');

if (isDirectExecution) {
  setupViteOrStatic().then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`[FERTY POS SaaS] Serveur démarré sur http://0.0.0.0:${PORT} (Mode: ${process.env.NODE_ENV || 'development'})`);
    });
  });
}

export default app;
