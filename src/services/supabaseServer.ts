/**
 * FERTY - Client Supabase Serveur (Strictement réservé au backend Express)
 *
 * SÉCURITÉ :
 * - Utilise SUPABASE_SERVICE_ROLE_KEY exclusivement côté serveur (jamais exposé côté navigateur).
 * - Gère l'inscription des boutiques, la création des employés et l'authentification Supabase Auth.
 * - Chaque requête est cloisonnée par tenant_id / boutique_id issu de l'utilisateur authentifié.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { hashPin, verifyPinHash } from './userAuthStore.js';
import { createInitialSubscription, FERTY_PLANS, PlanId, SubscriptionState } from '../config/plans.js';
import { normalizeUserRole, NormalizedRole } from '../types.js';

let cachedAdminClient: SupabaseClient | null = null;
let cachedAnonClient: SupabaseClient | null = null;

function getSupabaseUrl(): string {
  return (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
}

function getSupabaseServiceRoleKey(): string {
  return (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
}

function getSupabaseAnonKey(): string {
  return (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
}

export function isSupabaseServerConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabaseServiceRoleKey());
}

export function getSupabaseAdmin(): SupabaseClient {
  if (!cachedAdminClient) {
    const url = getSupabaseUrl();
    const key = getSupabaseServiceRoleKey();
    if (!url || !key) {
      throw new Error('Configuration Supabase serveur manquante (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).');
    }
    cachedAdminClient = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });
  }
  return cachedAdminClient;
}

export function getSupabaseAnon(): SupabaseClient {
  if (!cachedAnonClient) {
    const url = getSupabaseUrl();
    const key = getSupabaseAnonKey();
    if (!url || !key) {
      throw new Error('Configuration Supabase Auth manquante (SUPABASE_URL / SUPABASE_ANON_KEY).');
    }
    cachedAnonClient = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });
  }
  return cachedAnonClient;
}

export function normalizeCameroonDigits(raw: string): string {
  let digits = String(raw || '').replace(/[^0-9]/g, '');
  if (digits.startsWith('00237')) digits = digits.slice(5);
  else if (digits.startsWith('237') && digits.length >= 11) digits = digits.slice(3);
  return digits;
}

export function isValidPinFormat(pin: string): boolean {
  const clean = String(pin || '').trim();
  return clean.length >= 4 && clean.length <= 32 && !/\s/.test(clean);
}

/**
 * Dérive un mot de passe fort déterministe pour Supabase Auth à partir du secret serveur
 * et du PIN choisi par l'utilisateur (aucun PIN en clair n'est jamais stocké).
 */
export function deriveSupabaseAuthPassword(userId: string, pin: string): string {
  const pepper = getSupabaseServiceRoleKey() || process.env.FERTY_AUTH_PEPPER || '';
  if (!pepper) {
    throw new Error('Secret serveur manquant pour la dérivation Auth.');
  }
  return crypto
    .createHmac('sha256', pepper)
    .update(`ferty-auth-v1:${userId}:${pin}`)
    .digest('hex');
}

function buildAuthEmail(userId: string, providedEmail?: string): string {
  const clean = String(providedEmail || '').trim().toLowerCase();
  if (clean && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    return clean;
  }
  return `${userId.toLowerCase()}@users.ferty.local`;
}

export interface SupabaseUserRow {
  id: string;
  auth_user_id: string | null;
  tenant_id: string;
  boutique_id: string | null;
  username: string;
  name: string;
  email: string | null;
  phone: string | null;
  pin_hash: string;
  salt: string;
  iterations: number;
  role: NormalizedRole;
  is_active: boolean;
  is_blocked: boolean;
  block_reason: string | null;
}

export async function findSupabaseUserByIdentifier(identifier: string): Promise<SupabaseUserRow | null> {
  const supabase = getSupabaseAdmin();
  const trimmed = String(identifier || '').trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  const digits = normalizeCameroonDigits(trimmed);

  // 1. Recherche par username ou email exact (insensible à la casse)
  const { data: byNameOrEmail, error: err1 } = await supabase
    .from('users')
    .select('*')
    .or(`username.ilike.${lower},email.ilike.${lower}`)
    .limit(5);

  if (!err1 && byNameOrEmail && byNameOrEmail.length > 0) {
    const exact = byNameOrEmail.find(
      (u: any) =>
        String(u.username || '').toLowerCase() === lower ||
        String(u.email || '').toLowerCase() === lower
    );
    if (exact) return exact as SupabaseUserRow;
  }

  // 2. Recherche par téléphone (formats locaux ou +237)
  if (digits.length >= 6) {
    const { data: allByPhone, error: err2 } = await supabase
      .from('users')
      .select('*')
      .not('phone', 'is', null)
      .limit(500);

    if (!err2 && allByPhone) {
      const match = allByPhone.find((u: any) => {
        const uDigits = normalizeCameroonDigits(u.phone || '');
        return (
          uDigits === digits ||
          (digits.length >= 8 && uDigits.endsWith(digits)) ||
          (uDigits.length >= 8 && digits.endsWith(uDigits))
        );
      });
      if (match) return match as SupabaseUserRow;
    }
  }

  return null;
}

export async function mapSubscriptionRow(row: any): Promise<SubscriptionState> {
  if (!row) return createInitialSubscription();
  return {
    planId: (row.plan_id as PlanId) || 'START',
    status: row.status || 'TRIAL_ACTIVE',
    startedAt: new Date(row.started_at).getTime(),
    trialExpiresAt: row.trial_expires_at ? new Date(row.trial_expires_at).getTime() : Date.now(),
    currentPeriodExpiresAt: new Date(row.current_period_expires_at).getTime(),
    explicitAutoRenewConsent: Boolean(row.explicit_auto_renew_consent),
    lastPaymentReference: row.last_payment_reference || undefined,
    lastPaymentOperator: row.last_payment_operator || undefined
  };
}

export async function loadTenantWorkspaceServer(user: SupabaseUserRow) {
  const supabase = getSupabaseAdmin();

  const { data: tenant, error: tenantErr } = await supabase
    .from('tenants')
    .select('*')
    .eq('id', user.tenant_id)
    .single();

  if (tenantErr || !tenant) {
    throw new Error('Dossier commerce introuvable.');
  }

  const { data: boutiquesRows } = await supabase
    .from('boutiques')
    .select('*')
    .eq('tenant_id', user.tenant_id)
    .order('created_at', { ascending: true });

  const { data: subRow } = await supabase
    .from('subscriptions')
    .select('*')
    .eq('tenant_id', user.tenant_id)
    .single();

  // Un OWNER voit les employés de son tenant ; un CASHIER ne reçoit que son propre profil
  let usersRows: any[] = [user];
  if (user.role === 'OWNER' || user.role === 'FERTY_ADMIN') {
    const { data: teamRows } = await supabase
      .from('users')
      .select('id, tenant_id, boutique_id, username, name, email, phone, role, is_active, is_blocked, block_reason, created_at')
      .eq('tenant_id', user.tenant_id)
      .order('created_at', { ascending: true });
    if (teamRows) usersRows = teamRows;
  }

  const subscription = await mapSubscriptionRow(subRow);
  const boutiques = (boutiquesRows || []).map((b: any) => ({
    id: b.id,
    name: b.name,
    code: b.code || 'BTK-01',
    city: b.city || 'Yaoundé',
    address: b.address || '',
    phone: b.phone || tenant.phone || '',
    isDefault: Boolean(b.is_default)
  }));

  const users = usersRows.map((u: any) => ({
    id: u.id,
    username: u.username,
    fullName: u.name,
    role: normalizeUserRole(u.role),
    phone: u.phone || undefined,
    email: u.email || undefined,
    boutiqueIds: u.boutique_id ? [u.boutique_id] : boutiques.map((b: any) => b.id),
    active: u.is_active !== false,
    isBlocked: Boolean(u.is_blocked),
    blockReason: u.block_reason || undefined,
    accountId: u.tenant_id
  }));

  return {
    tenant,
    boutiques,
    subscription,
    users
  };
}

export async function signInSupabaseAuthForUser(user: SupabaseUserRow, pin: string) {
  const supabaseAdmin = getSupabaseAdmin();
  const authPassword = deriveSupabaseAuthPassword(user.id, pin);
  let authEmail = buildAuthEmail(user.id, user.email || undefined);

  if (!user.auth_user_id) {
    const { data: createdAuth, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      email: authEmail,
      password: authPassword,
      email_confirm: true,
      user_metadata: {
        ferty_user_id: user.id,
        tenant_id: user.tenant_id,
        boutique_id: user.boutique_id,
        role: user.role
      }
    });
    if (createErr || !createdAuth?.user) {
      throw new Error(`Impossible d'initialiser Supabase Auth : ${createErr?.message || 'erreur inconnue'}`);
    }
    await supabaseAdmin
      .from('users')
      .update({ auth_user_id: createdAuth.user.id })
      .eq('id', user.id);
    user.auth_user_id = createdAuth.user.id;
  } else {
    const { data: authData } = await supabaseAdmin.auth.admin.getUserById(user.auth_user_id);
    if (authData?.user?.email) {
      authEmail = authData.user.email;
    }
    // Synchronise le mot de passe dérivé si nécessaire sans jamais stocker le PIN
    await supabaseAdmin.auth.admin.updateUserById(user.auth_user_id, {
      password: authPassword
    });
  }

  if (!getSupabaseAnonKey()) {
    return null;
  }

  const anonClient = getSupabaseAnon();
  const { data: signInData, error: signInErr } = await anonClient.auth.signInWithPassword({
    email: authEmail,
    password: authPassword
  });

  if (signInErr || !signInData.session) {
    throw new Error(`Échec session Supabase Auth : ${signInErr?.message || 'session vide'}`);
  }

  return {
    access_token: signInData.session.access_token,
    refresh_token: signInData.session.refresh_token,
    expires_at: signInData.session.expires_at
  };
}

export interface RegisterBoutiqueInput {
  businessName: string;
  city: string;
  phone: string;
  ownerName: string;
  username: string;
  email?: string;
  pin: string;
}

export async function registerBoutiqueInSupabase(input: RegisterBoutiqueInput) {
  const supabaseAdmin = getSupabaseAdmin();

  const businessName = input.businessName.trim();
  const city = (input.city || 'Yaoundé').trim();
  const phone = input.phone.trim();
  const ownerName = input.ownerName.trim();
  const username = input.username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
  const email = input.email?.trim().toLowerCase() || undefined;
  const pin = input.pin.trim();

  if (businessName.length < 2 || ownerName.length < 2 || username.length < 3) {
    throw new Error('Nom de boutique, nom du propriétaire et identifiant (min. 3 caractères) requis.');
  }
  if (normalizeCameroonDigits(phone).length < 8) {
    throw new Error('Numéro de téléphone invalide (minimum 8 chiffres).');
  }
  if (!isValidPinFormat(pin)) {
    throw new Error('Le code PIN doit contenir entre 4 et 32 caractères sans espace.');
  }

  // Vérifier unicité username / téléphone / email
  const existingByName = await findSupabaseUserByIdentifier(username);
  if (existingByName) {
    throw new Error('Cet identifiant est déjà utilisé. Choisissez un autre identifiant.');
  }
  const existingByPhone = await findSupabaseUserByIdentifier(phone);
  if (existingByPhone) {
    throw new Error('Ce numéro de téléphone est déjà associé à un compte.');
  }
  if (email) {
    const existingByEmail = await findSupabaseUserByIdentifier(email);
    if (existingByEmail) {
      throw new Error('Cette adresse e-mail est déjà utilisée.');
    }
  }

  const suffix = crypto.randomBytes(5).toString('hex');
  const tenantId = `t-${suffix}`;
  const boutiqueId = `b-${suffix}`;
  const userId = `u-${suffix}`;
  const subId = `sub-${suffix}`;
  const authEmail = buildAuthEmail(userId, email);
  const derivedPassword = deriveSupabaseAuthPassword(userId, pin);
  const { hash, salt } = hashPin(pin);
  const initialSub = createInitialSubscription();

  // 1. Créer le compte Supabase Auth
  const { data: authCreated, error: authErr } = await supabaseAdmin.auth.admin.createUser({
    email: authEmail,
    password: derivedPassword,
    email_confirm: true,
    user_metadata: {
      ferty_user_id: userId,
      tenant_id: tenantId,
      boutique_id: boutiqueId,
      role: 'OWNER'
    }
  });

  if (authErr || !authCreated?.user) {
    throw new Error(`Erreur création compte Auth : ${authErr?.message || 'inconnue'}`);
  }

  const authUserId = authCreated.user.id;

  try {
    // 2. Tenant
    const { error: tenantErr } = await supabaseAdmin.from('tenants').insert({
      id: tenantId,
      name: businessName,
      phone,
      email: email || null,
      city,
      owner_auth_user_id: authUserId,
      is_blocked: false
    });
    if (tenantErr) throw new Error(`Erreur création tenant : ${tenantErr.message}`);

    // 3. Boutique principale
    const { error: boutiqueErr } = await supabaseAdmin.from('boutiques').insert({
      id: boutiqueId,
      tenant_id: tenantId,
      name: businessName,
      code: 'BTK-01',
      city,
      address: city,
      phone,
      is_default: true
    });
    if (boutiqueErr) throw new Error(`Erreur création boutique : ${boutiqueErr.message}`);

    // 4. Paramètres initiaux
    await supabaseAdmin.from('store_settings').insert({
      boutique_id: boutiqueId,
      tenant_id: tenantId,
      store_name: businessName,
      slogan: 'Le commerce, en toute simplicité.',
      city,
      phone,
      tax_rate_percent: 0,
      currency: 'FCFA',
      receipt_header: `${businessName}\n${city}\nTél: ${phone}`,
      receipt_footer: 'Merci pour votre visite !'
    });

    // 5. Abonnement essai 14 jours
    const { error: subErr } = await supabaseAdmin.from('subscriptions').insert({
      id: subId,
      tenant_id: tenantId,
      plan_id: initialSub.planId,
      status: initialSub.status,
      started_at: new Date(initialSub.startedAt).toISOString(),
      trial_expires_at: new Date(initialSub.trialExpiresAt).toISOString(),
      current_period_expires_at: new Date(initialSub.currentPeriodExpiresAt).toISOString(),
      explicit_auto_renew_consent: false
    });
    if (subErr) throw new Error(`Erreur création abonnement : ${subErr.message}`);

    // 6. Utilisateur OWNER (PIN haché PBKDF2-SHA512 uniquement)
    const userRow: SupabaseUserRow = {
      id: userId,
      auth_user_id: authUserId,
      tenant_id: tenantId,
      boutique_id: boutiqueId,
      username,
      name: ownerName,
      email: email || null,
      phone,
      pin_hash: hash,
      salt,
      iterations: 100000,
      role: 'OWNER',
      is_active: true,
      is_blocked: false,
      block_reason: null
    };

    const { error: userErr } = await supabaseAdmin.from('users').insert(userRow);
    if (userErr) throw new Error(`Erreur création propriétaire : ${userErr.message}`);

    // 7. Session Supabase Auth
    const supabaseSession = await signInSupabaseAuthForUser(userRow, pin);
    const workspace = await loadTenantWorkspaceServer(userRow);

    return {
      userRow,
      supabaseSession,
      workspace
    };
  } catch (err) {
    // Rollback atomique en cas d'erreur
    await supabaseAdmin.from('tenants').delete().eq('id', tenantId);
    await supabaseAdmin.auth.admin.deleteUser(authUserId);
    throw err;
  }
}

export interface CreateEmployeeInput {
  tenantId: string;
  boutiqueId: string;
  fullName: string;
  username: string;
  phone: string;
  role: string;
  pin: string;
}

export async function createEmployeeInSupabase(input: CreateEmployeeInput) {
  const supabaseAdmin = getSupabaseAdmin();

  const fullName = input.fullName.trim();
  const username = input.username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
  const phone = input.phone.trim();
  const pin = input.pin.trim();
  const requestedRole = normalizeUserRole(input.role);

  // Un propriétaire ne peut jamais créer un FERTY_ADMIN
  const safeRole: NormalizedRole = requestedRole === 'OWNER' ? 'OWNER' : 'CASHIER';

  if (fullName.length < 2 || username.length < 3) {
    throw new Error('Nom complet et identifiant (min. 3 caractères) requis.');
  }
  if (!isValidPinFormat(pin)) {
    throw new Error('Le code PIN choisi pour l’employé doit contenir entre 4 et 32 caractères sans espace.');
  }

  // Vérifier que la boutique appartient bien au tenant authentifié
  const { data: boutique, error: bErr } = await supabaseAdmin
    .from('boutiques')
    .select('id, tenant_id')
    .eq('id', input.boutiqueId)
    .eq('tenant_id', input.tenantId)
    .single();

  if (bErr || !boutique) {
    throw new Error('Boutique introuvable ou n’appartenant pas à votre commerce.');
  }

  // Vérifier quota du forfait réel en base
  const { data: subRow } = await supabaseAdmin
    .from('subscriptions')
    .select('plan_id')
    .eq('tenant_id', input.tenantId)
    .single();
  const planId = (subRow?.plan_id as PlanId) || 'START';
  const planConfig = FERTY_PLANS[planId];

  const { count } = await supabaseAdmin
    .from('users')
    .select('id', { count: 'exact', head: true })
    .eq('tenant_id', input.tenantId)
    .eq('is_active', true);

  if ((count || 0) >= planConfig.maxUsers) {
    throw new Error(
      `Quota utilisateurs atteint (${planConfig.maxUsers} max pour ${planConfig.name}). Passez à l'offre supérieure.`
    );
  }

  const existingByName = await findSupabaseUserByIdentifier(username);
  if (existingByName) {
    throw new Error('Cet identifiant employé est déjà utilisé.');
  }
  if (phone && normalizeCameroonDigits(phone).length >= 8) {
    const existingByPhone = await findSupabaseUserByIdentifier(phone);
    if (existingByPhone) {
      throw new Error('Ce numéro de téléphone est déjà utilisé.');
    }
  }

  const userId = `u-${crypto.randomBytes(5).toString('hex')}`;
  const authEmail = buildAuthEmail(userId);
  const derivedPassword = deriveSupabaseAuthPassword(userId, pin);
  const { hash, salt } = hashPin(pin);

  const { data: authCreated, error: authErr } = await supabaseAdmin.auth.admin.createUser({
    email: authEmail,
    password: derivedPassword,
    email_confirm: true,
    user_metadata: {
      ferty_user_id: userId,
      tenant_id: input.tenantId,
      boutique_id: input.boutiqueId,
      role: safeRole
    }
  });

  if (authErr || !authCreated?.user) {
    throw new Error(`Erreur création compte employé Auth : ${authErr?.message || 'inconnue'}`);
  }

  const authUserId = authCreated.user.id;
  const userRow: SupabaseUserRow = {
    id: userId,
    auth_user_id: authUserId,
    tenant_id: input.tenantId,
    boutique_id: input.boutiqueId,
    username,
    name: fullName,
    email: null,
    phone: phone || null,
    pin_hash: hash,
    salt,
    iterations: 100000,
    role: safeRole,
    is_active: true,
    is_blocked: false,
    block_reason: null
  };

  const { error: insertErr } = await supabaseAdmin.from('users').insert(userRow);
  if (insertErr) {
    await supabaseAdmin.auth.admin.deleteUser(authUserId);
    throw new Error(`Erreur enregistrement employé : ${insertErr.message}`);
  }

  return {
    id: userRow.id,
    username: userRow.username,
    fullName: userRow.name,
    role: userRow.role,
    phone: userRow.phone || undefined,
    boutiqueIds: [input.boutiqueId],
    active: true,
    isBlocked: false,
    accountId: input.tenantId
  };
}

export async function verifySupabaseUserCredentials(identifier: string, pin: string) {
  const user = await findSupabaseUserByIdentifier(identifier);
  if (!user) return { ok: false as const, code: 'INVALID_CREDENTIALS' as const };

  if (user.is_blocked) {
    return {
      ok: false as const,
      code: 'ACCOUNT_BLOCKED' as const,
      message: user.block_reason || 'Ce profil est suspendu par l’administration FERTY.'
    };
  }

  if (!user.is_active) {
    return { ok: false as const, code: 'INACTIVE' as const };
  }

  const supabaseAdmin = getSupabaseAdmin();
  const { data: tenant } = await supabaseAdmin
    .from('tenants')
    .select('is_blocked, block_reason')
    .eq('id', user.tenant_id)
    .single();

  if (tenant?.is_blocked) {
    return {
      ok: false as const,
      code: 'ACCOUNT_BLOCKED' as const,
      message: tenant.block_reason || 'Ce commerce est suspendu par l’administration FERTY.'
    };
  }

  const pinMatches = verifyPinHash(pin, user.pin_hash, user.salt, user.iterations || 100000);
  if (!pinMatches) {
    return { ok: false as const, code: 'INVALID_CREDENTIALS' as const };
  }

  const supabaseSession = await signInSupabaseAuthForUser(user, pin);
  const workspace = await loadTenantWorkspaceServer(user);

  return {
    ok: true as const,
    user,
    supabaseSession,
    workspace
  };
}

export interface BatchSyncSessionContext {
  userId: string;
  role: string;
  boutiqueId: string;
  tenantId: string;
}

export interface BatchSyncOperationInput {
  id: string;
  entityType: 'SALE' | 'PRODUCT' | 'CUSTOMER' | 'DEBT_PAYMENT' | 'EXPENSE' | 'SETTINGS';
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  entityId?: string;
  payload: any;
}

export interface BatchSyncResultItem {
  id: string;
  status: 'SYNCED' | 'FAILED';
  error?: string;
}

export interface BatchSyncServerResponse {
  processed: BatchSyncResultItem[];
  updatedProducts: Array<{ id: string; currentStock: number }>;
  updatedCustomers: Array<{ id: string; currentDebt: number }>;
}

async function checkSupabaseRowOwnership(
  supabaseAdmin: SupabaseClient,
  table: string,
  idColumn: string,
  idValue: string,
  expectedTenantId: string,
  expectedBoutiqueId?: string
): Promise<{ exists: boolean; row: any | null; forbidden: boolean }> {
  const { data, error } = await supabaseAdmin
    .from(table)
    .select('*')
    .eq(idColumn, idValue)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return { exists: false, row: null, forbidden: false };

  const wrongTenant = data.tenant_id !== expectedTenantId;
  const wrongBoutique = Boolean(expectedBoutiqueId && data.boutique_id !== expectedBoutiqueId);
  return {
    exists: true,
    row: data,
    forbidden: wrongTenant || wrongBoutique
  };
}

export async function syncBatchOperationsInSupabase(
  session: BatchSyncSessionContext,
  operations: BatchSyncOperationInput[]
): Promise<BatchSyncServerResponse> {
  const supabaseAdmin = getSupabaseAdmin();
  const results: BatchSyncResultItem[] = [];
  const updatedProductsMap = new Map<string, number>();
  const updatedCustomersMap = new Map<string, number>();

  // Charger les boutiques autorisées pour ce tenant
  const { data: tenantBoutiques, error: btkErr } = await supabaseAdmin
    .from('boutiques')
    .select('id')
    .eq('tenant_id', session.tenantId);

  if (btkErr) {
    throw new Error(`Impossible de vérifier les boutiques du tenant : ${btkErr.message}`);
  }

  const allowedBoutiqueIds = new Set<string>(
    (tenantBoutiques || []).map((b: any) => String(b.id))
  );

  const isBoutiqueAllowed = (btkId: string): boolean => {
    if (!btkId || !allowedBoutiqueIds.has(btkId)) return false;
    if (session.role !== 'OWNER' && session.role !== 'FERTY_ADMIN' && btkId !== session.boutiqueId) {
      return false;
    }
    return true;
  };

  for (const op of operations) {
    if (!op || !op.id || !op.payload) {
      if (op?.id) results.push({ id: op.id, status: 'FAILED', error: 'Opération incomplète.' });
      continue;
    }

    const opId = String(op.id);
    const targetBoutiqueId = String(op.payload.boutiqueId || session.boutiqueId);

    // Cashiers may submit new sales only. Product, customer, stock, expense,
    // settings and other administrative mutations require an owner/admin.
    if (session.role === 'CASHIER' && !['SALE', 'DEBT_PAYMENT'].includes(op.entityType)) {
      results.push({ id: opId, status: 'FAILED', error: 'Droit insuffisant : cette opération est réservée au propriétaire.' });
      continue;
    }

    if (!isBoutiqueAllowed(targetBoutiqueId)) {
      results.push({ id: opId, status: 'FAILED', error: 'Accès boutique interdit.' });
      continue;
    }

    // Idempotence durable via offline_sync_log
    const { data: existingLog } = await supabaseAdmin
      .from('offline_sync_log')
      .select('id, tenant_id, boutique_id, success')
      .eq('operation_id', opId)
      .maybeSingle();

    if (existingLog) {
      if (existingLog.tenant_id !== session.tenantId || existingLog.boutique_id !== targetBoutiqueId) {
        results.push({ id: opId, status: 'FAILED', error: 'Conflit identifiant opération inter-boutique.' });
      } else if (existingLog.success) {
        results.push({ id: opId, status: 'SYNCED' });
      }
      if (
        existingLog.tenant_id !== session.tenantId ||
        existingLog.boutique_id !== targetBoutiqueId ||
        existingLog.success
      ) {
        continue;
      }
    }

    try {
      if (op.entityType === 'SALE') {
        const s = op.payload;
        const saleId = String(s.id);
        const customerId = s.customerId || s.customer?.id || null;
        if (s.paymentMethod === 'CREDIT' && !customerId) {
          results.push({ id: opId, status: 'FAILED', error: 'Client obligatoire pour vente à crédit.' });
          continue;
        }

        const saleCheck = await checkSupabaseRowOwnership(
          supabaseAdmin,
          'sales',
          'id',
          saleId,
          session.tenantId,
          targetBoutiqueId
        );
        if (saleCheck.forbidden) {
          results.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur cette vente.' });
          continue;
        }
        if (session.role === 'CASHIER' && saleCheck.exists) {
          results.push({ id: opId, status: 'FAILED', error: 'Un caissier ne peut pas modifier une vente déjà synchronisée.' });
          continue;
        }

        let custCheck: { exists: boolean; row: any | null; forbidden: boolean } | null = null;
        if (customerId) {
          custCheck = await checkSupabaseRowOwnership(
            supabaseAdmin,
            'customers',
            'id',
            String(customerId),
            session.tenantId,
            targetBoutiqueId
          );
          if (custCheck.forbidden) {
            results.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur ce client.' });
            continue;
          }
        }

        // Vérifier l'appartenance de chaque produit et ligne de vente avant toute écriture
        const soldQtyByProduct = new Map<string, number>();
        const productRowsById = new Map<string, any>();
        let itemOwnershipError: string | null = null;

        if (Array.isArray(s.items) && s.items.length > 0) {
          for (let idx = 0; idx < s.items.length; idx++) {
            const it = s.items[idx];
            const itemId = String(it.id || `${saleId}-it-${idx + 1}`);
            const itemCheck = await checkSupabaseRowOwnership(
              supabaseAdmin,
              'sale_items',
              'id',
              itemId,
              session.tenantId,
              targetBoutiqueId
            );
            if (itemCheck.forbidden) {
              itemOwnershipError = 'Accès inter-boutique refusé sur une ligne de vente.';
              break;
            }
            if (session.role === 'CASHIER' && itemCheck.exists) {
              itemOwnershipError = 'Un caissier ne peut pas modifier une ligne de vente déjà enregistrée.';
              break;
            }

            const pid = it.productId || it.product?.id || null;
            if (pid) {
              const pidStr = String(pid);
              if (!productRowsById.has(pidStr)) {
                const prodCheck = await checkSupabaseRowOwnership(
                  supabaseAdmin,
                  'products',
                  'id',
                  pidStr,
                  session.tenantId,
                  targetBoutiqueId
                );
                if (prodCheck.forbidden) {
                  itemOwnershipError = 'Accès inter-boutique refusé sur un produit vendu.';
                  break;
                }
                if (prodCheck.exists) {
                  productRowsById.set(pidStr, prodCheck.row);
                }
              }
              const qty = Math.max(1, Math.round(Number(it.quantity || 1)));
              soldQtyByProduct.set(pidStr, (soldQtyByProduct.get(pidStr) || 0) + qty);
            }
          }
        }

        if (itemOwnershipError) {
          results.push({ id: opId, status: 'FAILED', error: itemOwnershipError });
          continue;
        }

        const nowIso = new Date().toISOString();
        const computedBalanceDue = Math.round(
          Number(s.balanceDue ?? (s.paymentMethod === 'CREDIT' ? s.finalTotal || 0 : 0))
        );

        const { error: saleErr } = await supabaseAdmin.from('sales').upsert({
          id: saleId,
          tenant_id: session.tenantId,
          boutique_id: targetBoutiqueId,
          sale_number: String(s.saleNumber || saleId),
          customer_id: customerId,
          customer_name: s.customerName || s.customer?.name || 'Client comptoir',
          total_gross: Math.round(Number(s.totalGross ?? s.subtotal ?? s.finalTotal ?? 0)),
          subtotal: Math.round(Number(s.subtotal ?? s.finalTotal ?? 0)),
          discount_amount: Math.round(Number(s.discountAmount || 0)),
          tax_amount: Math.round(Number(s.taxAmount || 0)),
          final_total: Math.round(Number(s.finalTotal || 0)),
          amount_paid: Math.round(Number(s.amountPaid ?? (s.paymentMethod === 'CREDIT' ? 0 : s.finalTotal || 0))),
          amount_tendered: Math.round(Number(s.amountTendered || 0)),
          change_given: Math.round(Number(s.changeGiven || 0)),
          balance_due: computedBalanceDue,
          payment_method: String(s.paymentMethod || 'CASH'),
          status: String(s.status || 'COMPLETED'),
          cancel_reason: s.cancelReason || null,
          cashier_name: String(s.cashierName || 'Caisse'),
          cashier_role: s.cashierRole || null,
          offline_created: Boolean(s.offlineCreated),
          local_confirmed_at: s.localConfirmedAt ? new Date(s.localConfirmedAt).toISOString() : nowIso,
          sync_status: 'SYNCED',
          synced_at: nowIso,
          created_at: s.createdAt ? new Date(s.createdAt).toISOString() : nowIso
        });
        if (saleErr) throw new Error(saleErr.message);

        if (Array.isArray(s.items) && s.items.length > 0) {
          const itemRows = s.items.map((it: any, idx: number) => ({
            id: String(it.id || `${saleId}-it-${idx + 1}`),
            tenant_id: session.tenantId,
            boutique_id: targetBoutiqueId,
            sale_id: saleId,
            product_id: it.productId || it.product?.id || null,
            product_name: String(it.productName || it.product?.name || 'Article'),
            unit: String(it.unit || it.product?.unit || 'pièce'),
            unit_price: Math.round(Number(it.unitPrice || 0)),
            purchase_price_snapshot: Math.round(Number(it.purchasePriceSnapshot ?? it.product?.purchasePrice ?? 0)),
            quantity: Math.max(1, Math.round(Number(it.quantity || 1))),
            total_amount: Math.round(Number(it.totalAmount ?? it.lineTotal ?? 0))
          }));
          const { error: itemsErr } = await supabaseAdmin.from('sale_items').upsert(itemRows);
          if (itemsErr) throw new Error(itemsErr.message);
        }

        // Décrémentation atomique et cumulative des stocks + incrémentation dette (uniquement si nouvelle vente serveur)
        if (!saleCheck.exists) {
          for (const [pid, soldQty] of soldQtyByProduct.entries()) {
            const prodRow = productRowsById.get(pid);
            if (prodRow) {
              const currentStock = Math.max(0, Math.round(Number(prodRow.current_stock || 0)));
              const nextStock = Math.max(0, currentStock - soldQty);
              const { error: stockErr } = await supabaseAdmin
                .from('products')
                .update({ current_stock: nextStock, updated_at: nowIso })
                .eq('id', pid)
                .eq('tenant_id', session.tenantId)
                .eq('boutique_id', targetBoutiqueId);
              if (stockErr) throw new Error(stockErr.message);
              updatedProductsMap.set(pid, nextStock);
            }
          }

          if (computedBalanceDue > 0 && customerId && custCheck?.exists && custCheck.row) {
            const currentDebt = Math.max(0, Math.round(Number(custCheck.row.current_debt || 0)));
            const nextDebt = currentDebt + computedBalanceDue;
            const { error: debtErr } = await supabaseAdmin
              .from('customers')
              .update({ current_debt: nextDebt, updated_at: nowIso })
              .eq('id', String(customerId))
              .eq('tenant_id', session.tenantId)
              .eq('boutique_id', targetBoutiqueId);
            if (debtErr) throw new Error(debtErr.message);
            updatedCustomersMap.set(String(customerId), nextDebt);
          }
        }
      } else if (op.entityType === 'PRODUCT') {
        const p = op.payload;
        const prodId = String(p.id);
        const prodCheck = await checkSupabaseRowOwnership(
          supabaseAdmin,
          'products',
          'id',
          prodId,
          session.tenantId,
          targetBoutiqueId
        );
        if (prodCheck.forbidden) {
          results.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur ce produit.' });
          continue;
        }

        let nextStock: number;
        if (!prodCheck.exists) {
          nextStock = Math.max(0, Math.round(Number(p.currentStock || 0)));
        } else if (typeof p.stockDelta === 'number' && Number.isFinite(p.stockDelta)) {
          nextStock = Math.max(
            0,
            Math.round(Number(prodCheck.row.current_stock || 0)) + Math.round(p.stockDelta)
          );
        } else {
          // Ne jamais écraser le stock serveur lors d'une simple mise à jour de fiche produit
          nextStock = Math.max(0, Math.round(Number(prodCheck.row.current_stock || 0)));
        }

        const { error: prodErr } = await supabaseAdmin.from('products').upsert({
          id: prodId,
          tenant_id: session.tenantId,
          boutique_id: targetBoutiqueId,
          name: String(p.name),
          barcode: p.barcode || null,
          sku: p.sku || null,
          category: String(p.category || 'Divers'),
          unit: String(p.unit || 'pièce'),
          purchase_price: Math.max(0, Math.round(Number(p.purchasePrice || 0))),
          selling_price: Math.max(0, Math.round(Number(p.sellingPrice || 0))),
          wholesale_price: p.wholesalePrice !== undefined ? Math.max(0, Math.round(Number(p.wholesalePrice))) : null,
          min_stock_quantity: Math.round(Number(p.minStockQuantity || 0)),
          current_stock: nextStock,
          is_archived: Boolean(p.isArchived),
          updated_at: new Date(p.updatedAt || Date.now()).toISOString()
        });
        if (prodErr) throw new Error(prodErr.message);
        updatedProductsMap.set(prodId, nextStock);
      } else if (op.entityType === 'CUSTOMER') {
        const c = op.payload;
        const custId = String(c.id);
        const custCheck = await checkSupabaseRowOwnership(
          supabaseAdmin,
          'customers',
          'id',
          custId,
          session.tenantId,
          targetBoutiqueId
        );
        if (custCheck.forbidden) {
          results.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur ce client.' });
          continue;
        }

        const nextDebt = custCheck.exists
          ? Math.max(0, Math.round(Number(custCheck.row.current_debt || 0)))
          : Math.max(0, Math.round(Number(c.currentDebt || 0)));

        const { error: custErr } = await supabaseAdmin.from('customers').upsert({
          id: custId,
          tenant_id: session.tenantId,
          boutique_id: targetBoutiqueId,
          name: String(c.name),
          phone: String(c.phone || ''),
          address: String(c.address || ''),
          credit_limit: Math.max(0, Math.round(Number(c.creditLimit || 0))),
          current_debt: nextDebt,
          updated_at: new Date().toISOString()
        });
        if (custErr) throw new Error(custErr.message);
        updatedCustomersMap.set(custId, nextDebt);
      } else if (op.entityType === 'DEBT_PAYMENT') {
        const dp = op.payload;
        const dpId = String(dp.id);
        const dpCheck = await checkSupabaseRowOwnership(
          supabaseAdmin,
          'debt_payments',
          'id',
          dpId,
          session.tenantId,
          targetBoutiqueId
        );
        if (dpCheck.forbidden) {
          results.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur ce paiement de dette.' });
          continue;
        }
        if (session.role === 'CASHIER' && dpCheck.exists) {
          results.push({ id: opId, status: 'FAILED', error: 'Un caissier ne peut pas modifier un paiement de dette déjà enregistré.' });
          continue;
        }

        const custCheck = await checkSupabaseRowOwnership(
          supabaseAdmin,
          'customers',
          'id',
          String(dp.customerId),
          session.tenantId,
          targetBoutiqueId
        );
        if (custCheck.forbidden || !custCheck.exists) {
          results.push({
            id: opId,
            status: 'FAILED',
            error: custCheck.forbidden
              ? 'Accès inter-boutique refusé sur le client du remboursement.'
              : 'Client introuvable pour ce remboursement.'
          });
          continue;
        }

        if (dp.saleId) {
          const saleCheck = await checkSupabaseRowOwnership(
            supabaseAdmin,
            'sales',
            'id',
            String(dp.saleId),
            session.tenantId,
            targetBoutiqueId
          );
          if (saleCheck.forbidden) {
            results.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur la vente liée.' });
            continue;
          }
        }

        const payAmount = Math.max(1, Math.round(Number(dp.amount || 0)));
        const { error: dpErr } = await supabaseAdmin.from('debt_payments').upsert({
          id: dpId,
          tenant_id: session.tenantId,
          boutique_id: targetBoutiqueId,
          customer_id: String(dp.customerId),
          sale_id: dp.saleId || null,
          amount: payAmount,
          payment_method: String(dp.paymentMethod || 'CASH'),
          recorded_by: String(dp.recordedBy || 'Caisse'),
          created_at: new Date(dp.createdAt || Date.now()).toISOString()
        });
        if (dpErr) throw new Error(dpErr.message);

        if (!dpCheck.exists && custCheck.row) {
          const currentDebt = Math.max(0, Math.round(Number(custCheck.row.current_debt || 0)));
          const nextDebt = Math.max(0, currentDebt - payAmount);
          const { error: updDebtErr } = await supabaseAdmin
            .from('customers')
            .update({
              current_debt: nextDebt,
              updated_at: new Date().toISOString()
            })
            .eq('id', String(dp.customerId))
            .eq('tenant_id', session.tenantId)
            .eq('boutique_id', targetBoutiqueId);
          if (updDebtErr) throw new Error(updDebtErr.message);
          updatedCustomersMap.set(String(dp.customerId), nextDebt);
        }
      } else if (op.entityType === 'EXPENSE') {
        const e = op.payload;
        const expId = String(e.id);
        const expCheck = await checkSupabaseRowOwnership(
          supabaseAdmin,
          'expenses',
          'id',
          expId,
          session.tenantId,
          targetBoutiqueId
        );
        if (expCheck.forbidden) {
          results.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur cette dépense.' });
          continue;
        }
        const { error: expErr } = await supabaseAdmin.from('expenses').upsert({
          id: expId,
          tenant_id: session.tenantId,
          boutique_id: targetBoutiqueId,
          category: String(e.category || 'Divers'),
          description: String(e.description || ''),
          amount: Math.max(0, Math.round(Number(e.amount || 0))),
          payment_method: String(e.paymentMethod || 'CASH'),
          cashier_name: String(e.cashierName || 'Caisse'),
          created_at: new Date(e.createdAt || Date.now()).toISOString()
        });
        if (expErr) throw new Error(expErr.message);
      } else if (op.entityType === 'SETTINGS') {
        const st = op.payload;
        const stCheck = await checkSupabaseRowOwnership(
          supabaseAdmin,
          'store_settings',
          'boutique_id',
          targetBoutiqueId,
          session.tenantId,
          targetBoutiqueId
        );
        if (stCheck.forbidden) {
          results.push({ id: opId, status: 'FAILED', error: 'Accès inter-boutique refusé sur ces paramètres.' });
          continue;
        }
        const { error: stErr } = await supabaseAdmin.from('store_settings').upsert({
          boutique_id: targetBoutiqueId,
          tenant_id: session.tenantId,
          store_name: String(st.storeName || 'FERTY Commerce'),
          slogan: String(st.slogan || ''),
          city: String(st.city || 'Yaoundé'),
          phone: String(st.phone || ''),
          tax_rate_percent: Number(st.taxRatePercent || 0),
          currency: String(st.currency || 'FCFA'),
          receipt_header: String(st.receiptHeader || ''),
          receipt_footer: String(st.receiptFooter || ''),
          updated_at: new Date().toISOString()
        });
        if (stErr) throw new Error(stErr.message);
      } else {
        results.push({ id: opId, status: 'FAILED', error: `Type non supporté: ${op.entityType}` });
        continue;
      }

      const payloadHash = crypto
        .createHash('sha256')
        .update(JSON.stringify(op.payload))
        .digest('hex');

      await supabaseAdmin.from('offline_sync_log').upsert({
        id: `log-${crypto.createHash('sha256').update(opId).digest('hex').slice(0, 48)}`,
        tenant_id: session.tenantId,
        boutique_id: targetBoutiqueId,
        operation_id: opId,
        entity_type: String(op.entityType),
        action: String(op.action || 'CREATE'),
        payload_hash: payloadHash,
        processed_at: new Date().toISOString(),
        success: true
      });

      results.push({ id: opId, status: 'SYNCED' });
    } catch (err: any) {
      results.push({ id: opId, status: 'FAILED', error: err?.message || 'Erreur persistance Supabase' });
    }
  }

  return {
    processed: results,
    updatedProducts: Array.from(updatedProductsMap.entries()).map(([id, currentStock]) => ({
      id,
      currentStock
    })),
    updatedCustomers: Array.from(updatedCustomersMap.entries()).map(([id, currentDebt]) => ({
      id,
      currentDebt
    }))
  };
}
