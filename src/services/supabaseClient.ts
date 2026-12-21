/**
 * FERTY - Client Supabase Navigateur (Clé Publishable / Anon uniquement)
 *
 * SÉCURITÉ :
 * - Utilise exclusivement VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY.
 * - Toutes les lectures/écritures passent par la session authentifiée et les règles RLS PostgreSQL.
 * - Aucune clé service_role n'est présente côté navigateur.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  AppUser,
  Boutique,
  Customer,
  Expense,
  Product,
  Sale,
  StoreSettings,
  Supplier,
  normalizeUserRole
} from '../types';
import { createInitialSubscription, PlanId, SubscriptionState } from '../config/plans';

let browserClient: SupabaseClient | null = null;

function getEnv(name: string): string {
  try {
    return ((import.meta as any).env?.[name] || '').trim();
  } catch {
    return '';
  }
}

export function isSupabaseClientConfigured(): boolean {
  return Boolean(getEnv('VITE_SUPABASE_URL') && getEnv('VITE_SUPABASE_ANON_KEY'));
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseClientConfigured()) return null;
  if (!browserClient) {
    browserClient = createClient(getEnv('VITE_SUPABASE_URL'), getEnv('VITE_SUPABASE_ANON_KEY'), {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false
      }
    });
  }
  return browserClient;
}

export async function applySupabaseSession(session?: {
  access_token: string;
  refresh_token: string;
} | null): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !session?.access_token || !session?.refresh_token) return;
  await client.auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token
  });
}

export async function clearSupabaseSession(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.auth.signOut();
  } catch (_) {}
}

export interface RemoteWorkspaceSnapshot {
  boutiques: Boutique[];
  settings: StoreSettings | null;
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  sales: Sale[];
  expenses: Expense[];
  users: AppUser[];
  subscription: SubscriptionState | null;
}

export async function fetchWorkspaceFromSupabase(boutiqueId?: string): Promise<RemoteWorkspaceSnapshot | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data: sessionRes } = await client.auth.getSession();
  if (!sessionRes.session) return null;

  const [
    boutiquesRes,
    usersRes,
    subRes,
    productsRes,
    customersRes,
    suppliersRes,
    salesRes,
    expensesRes,
    settingsRes
  ] = await Promise.all([
    client.from('boutiques').select('*').order('created_at', { ascending: true }),
    client.from('users').select('id, tenant_id, boutique_id, username, name, email, phone, role, is_active, is_blocked, block_reason'),
    client.from('subscriptions').select('*').limit(1),
    boutiqueId
      ? client.from('products').select('*').eq('boutique_id', boutiqueId).order('name', { ascending: true })
      : client.from('products').select('*').order('name', { ascending: true }),
    boutiqueId
      ? client.from('customers').select('*').eq('boutique_id', boutiqueId).order('name', { ascending: true })
      : client.from('customers').select('*').order('name', { ascending: true }),
    boutiqueId
      ? client.from('suppliers').select('*').eq('boutique_id', boutiqueId).order('name', { ascending: true })
      : client.from('suppliers').select('*').order('name', { ascending: true }),
    boutiqueId
      ? client.from('sales').select('*, sale_items(*)').eq('boutique_id', boutiqueId).order('created_at', { ascending: false }).limit(200)
      : client.from('sales').select('*, sale_items(*)').order('created_at', { ascending: false }).limit(200),
    boutiqueId
      ? client.from('expenses').select('*').eq('boutique_id', boutiqueId).order('created_at', { ascending: false }).limit(200)
      : client.from('expenses').select('*').order('created_at', { ascending: false }).limit(200),
    boutiqueId
      ? client.from('store_settings').select('*').eq('boutique_id', boutiqueId).limit(1)
      : client.from('store_settings').select('*').limit(1)
  ]);

  const boutiques: Boutique[] = (boutiquesRes.data || []).map((b: any) => ({
    id: b.id,
    name: b.name,
    code: b.code || 'BTK-01',
    city: b.city || 'Yaoundé',
    address: b.address || '',
    phone: b.phone || '',
    isDefault: Boolean(b.is_default)
  }));

  const users: AppUser[] = (usersRes.data || []).map((u: any) => ({
    id: u.id,
    username: u.username,
    fullName: u.name,
    role: normalizeUserRole(u.role),
    phone: u.phone || undefined,
    email: u.email || undefined,
    boutiqueIds: u.boutique_id ? [u.boutique_id] : boutiques.map(b => b.id),
    active: u.is_active !== false,
    isBlocked: Boolean(u.is_blocked),
    blockReason: u.block_reason || undefined,
    accountId: u.tenant_id
  }));

  const subRow = subRes.data?.[0];
  const subscription: SubscriptionState | null = subRow
    ? {
        planId: (subRow.plan_id as PlanId) || 'START',
        status: subRow.status || 'TRIAL_ACTIVE',
        startedAt: new Date(subRow.started_at).getTime(),
        trialExpiresAt: subRow.trial_expires_at ? new Date(subRow.trial_expires_at).getTime() : Date.now(),
        currentPeriodExpiresAt: new Date(subRow.current_period_expires_at).getTime(),
        explicitAutoRenewConsent: Boolean(subRow.explicit_auto_renew_consent),
        lastPaymentReference: subRow.last_payment_reference || undefined,
        lastPaymentOperator: subRow.last_payment_operator || undefined
      }
    : createInitialSubscription();

  const products: Product[] = (productsRes.data || []).map((p: any) => ({
    id: p.id,
    boutiqueId: p.boutique_id,
    name: p.name,
    barcode: p.barcode || '',
    sku: p.sku || '',
    category: p.category || 'Divers',
    unit: p.unit || 'pièce',
    purchasePrice: Number(p.purchase_price || 0),
    sellingPrice: Number(p.selling_price || 0),
    wholesalePrice: Number(p.wholesale_price ?? p.selling_price ?? 0),
    minStockQuantity: Number(p.min_stock_quantity || 0),
    currentStock: Number(p.current_stock || 0),
    isArchived: Boolean(p.is_archived),
    updatedAt: p.updated_at ? new Date(p.updated_at).getTime() : Date.now()
  }));

  const customers: Customer[] = (customersRes.data || []).map((c: any) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    address: c.address || '',
    creditLimit: Number(c.credit_limit || 0),
    currentDebt: Number(c.current_debt || 0)
  }));

  const suppliers: Supplier[] = (suppliersRes.data || []).map((s: any) => ({
    id: s.id,
    name: s.name,
    phone: s.phone,
    address: s.address || '',
    currentDebt: Number(s.current_debt || 0)
  }));

  const sales: Sale[] = (salesRes.data || []).map((s: any) => ({
    id: s.id,
    boutiqueId: s.boutique_id,
    saleNumber: s.sale_number,
    customerId: s.customer_id || null,
    customerName: s.customer_name || undefined,
    totalGross: Number(s.total_gross || s.final_total || 0),
    subtotal: Number(s.subtotal || 0),
    discountAmount: Number(s.discount_amount || 0),
    taxAmount: Number(s.tax_amount || 0),
    finalTotal: Number(s.final_total || 0),
    amountPaid: Number(s.amount_paid || 0),
    amountTendered: Number(s.amount_tendered || 0),
    changeGiven: Number(s.change_given || 0),
    balanceDue: Number(s.balance_due || 0),
    paymentMethod: s.payment_method,
    status: s.status || 'COMPLETED',
    cancelReason: s.cancel_reason || null,
    cashierName: s.cashier_name,
    cashierRole: s.cashier_role || undefined,
    createdAt: new Date(s.created_at).getTime(),
    items: (s.sale_items || []).map((it: any) => ({
      id: it.id,
      productId: it.product_id,
      productName: it.product_name,
      unit: it.unit,
      unitPrice: Number(it.unit_price),
      purchasePriceSnapshot: Number(it.purchase_price_snapshot || 0),
      quantity: Number(it.quantity),
      totalAmount: Number(it.total_amount)
    })),
    syncStatus: s.sync_status,
    localConfirmedAt: s.local_confirmed_at ? new Date(s.local_confirmed_at).getTime() : undefined,
    offlineCreated: Boolean(s.offline_created)
  }));

  const expenses: Expense[] = (expensesRes.data || []).map((e: any) => ({
    id: e.id,
    boutiqueId: e.boutique_id,
    category: e.category,
    description: e.description || '',
    amount: Number(e.amount || 0),
    paymentMethod: e.payment_method,
    cashierName: e.cashier_name,
    createdAt: new Date(e.created_at).getTime()
  }));

  const st = settingsRes.data?.[0];
  const settings: StoreSettings | null = st
    ? {
        storeName: st.store_name,
        slogan: st.slogan || 'Le commerce, en toute simplicité.',
        city: st.city || 'Yaoundé',
        phone: st.phone || '',
        taxRatePercent: Number(st.tax_rate_percent || 0),
        currency: st.currency || 'FCFA',
        receiptHeader: st.receipt_header || '',
        receiptFooter: st.receipt_footer || ''
      }
    : null;

  return {
    boutiques,
    settings,
    products,
    customers,
    suppliers,
    sales,
    expenses,
    users,
    subscription
  };
}

export async function syncProductToSupabase(product: Product, tenantId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !tenantId) return;
  await client.from('products').upsert({
    id: product.id,
    tenant_id: tenantId,
    boutique_id: product.boutiqueId,
    name: product.name,
    barcode: product.barcode || null,
    sku: product.sku || null,
    category: product.category,
    unit: product.unit,
    purchase_price: Math.round(product.purchasePrice),
    selling_price: Math.round(product.sellingPrice),
    wholesale_price: Math.round(product.wholesalePrice),
    min_stock_quantity: Math.round(product.minStockQuantity),
    current_stock: Math.round(product.currentStock),
    is_archived: Boolean(product.isArchived),
    updated_at: new Date(product.updatedAt || Date.now()).toISOString()
  });
}

export async function syncCustomerToSupabase(customer: Customer, tenantId: string, boutiqueId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !tenantId || !boutiqueId) return;
  await client.from('customers').upsert({
    id: customer.id,
    tenant_id: tenantId,
    boutique_id: boutiqueId,
    name: customer.name,
    phone: customer.phone,
    address: customer.address || '',
    credit_limit: Math.round(customer.creditLimit),
    current_debt: Math.round(customer.currentDebt),
    updated_at: new Date().toISOString()
  });
}

export async function syncExpenseToSupabase(expense: Expense, tenantId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !tenantId) return;
  await client.from('expenses').upsert({
    id: expense.id,
    tenant_id: tenantId,
    boutique_id: expense.boutiqueId,
    category: expense.category,
    description: expense.description || '',
    amount: Math.round(expense.amount),
    payment_method: expense.paymentMethod,
    cashier_name: expense.cashierName,
    created_at: new Date(expense.createdAt || Date.now()).toISOString()
  });
}

export async function syncStoreSettingsToSupabase(
  settings: StoreSettings,
  tenantId: string,
  boutiqueId: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !tenantId || !boutiqueId) return;
  await client.from('store_settings').upsert({
    boutique_id: boutiqueId,
    tenant_id: tenantId,
    store_name: settings.storeName,
    slogan: settings.slogan,
    city: settings.city,
    phone: settings.phone,
    tax_rate_percent: settings.taxRatePercent,
    currency: settings.currency,
    receipt_header: settings.receiptHeader,
    receipt_footer: settings.receiptFooter,
    updated_at: new Date().toISOString()
  });
}
