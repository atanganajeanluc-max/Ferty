-- FERTY : installation complète. À exécuter UNE fois sur une base vide (Supabase > SQL Editor)

-- ============================================================
-- FERTY POS & SaaS Cameroun — Migration Supabase (PostgreSQL + RLS)
-- Base : src/db/schema.sql + tables opérationnelles POS + Row Level Security
-- Isolation stricte multi-tenant (tenant_id) et multi-boutique (boutique_id)
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. TABLES PRINCIPALES (Tenant, Boutiques, Utilisateurs, Abonnements)
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.tenants (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  email VARCHAR(255),
  city VARCHAR(100) NOT NULL DEFAULT 'Yaoundé',
  owner_auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  block_reason TEXT,
  blocked_at TIMESTAMPTZ,
  blocked_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.boutiques (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  name VARCHAR(255) NOT NULL,
  code VARCHAR(64),
  city VARCHAR(100) NOT NULL DEFAULT 'Yaoundé',
  address TEXT,
  phone VARCHAR(32),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.users (
  id VARCHAR(64) PRIMARY KEY,
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  tenant_id VARCHAR(64) NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  boutique_id VARCHAR(64) REFERENCES public.boutiques(id) ON DELETE SET NULL,
  username VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(32),
  pin_hash VARCHAR(256) NOT NULL,
  salt VARCHAR(64) NOT NULL,
  iterations INTEGER NOT NULL DEFAULT 100000,
  role VARCHAR(32) NOT NULL CHECK (role IN ('OWNER', 'CASHIER', 'FERTY_ADMIN', 'TESTER')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  block_reason TEXT,
  blocked_at TIMESTAMPTZ,
  blocked_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,
  plan_id VARCHAR(32) NOT NULL CHECK (plan_id IN ('START', 'BUSINESS', 'PRO')),
  status VARCHAR(32) NOT NULL CHECK (status IN ('TRIAL_ACTIVE', 'ACTIVE', 'PAST_DUE', 'EXPIRED', 'SUSPENDED', 'CANCELLED')),
  started_at TIMESTAMPTZ NOT NULL,
  trial_expires_at TIMESTAMPTZ,
  current_period_expires_at TIMESTAMPTZ NOT NULL,
  explicit_auto_renew_consent BOOLEAN NOT NULL DEFAULT FALSE,
  last_payment_reference VARCHAR(128),
  last_payment_operator VARCHAR(32),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  plan_id VARCHAR(32) NOT NULL CHECK (plan_id IN ('START', 'BUSINESS', 'PRO')),
  operator VARCHAR(32) NOT NULL CHECK (operator IN ('MTN_MOMO', 'ORANGE_MONEY', 'MANUAL_ADMIN')),
  transaction_reference VARCHAR(128) NOT NULL UNIQUE, -- Anti-Replay strict
  phone_number VARCHAR(32) NOT NULL,
  amount_fcfa INTEGER NOT NULL CHECK (amount_fcfa > 0),
  currency VARCHAR(8) NOT NULL DEFAULT 'XAF' CHECK (currency = 'XAF'),
  status VARCHAR(32) NOT NULL CHECK (status IN ('PENDING_VERIFICATION', 'CONFIRMED', 'REJECTED')),
  verified_by VARCHAR(64),
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- 2. TABLES MÉTIER POS (Produits, Clients, Fournisseurs, Ventes, Stocks, Caisse)
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.products (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  boutique_id VARCHAR(64) NOT NULL REFERENCES public.boutiques(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  barcode VARCHAR(64),
  sku VARCHAR(64),
  category VARCHAR(100) NOT NULL,
  unit VARCHAR(32) NOT NULL DEFAULT 'pièce',
  purchase_price INTEGER NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  selling_price INTEGER NOT NULL CHECK (selling_price >= 0),
  wholesale_price INTEGER CHECK (wholesale_price IS NULL OR wholesale_price >= 0),
  min_stock_quantity INTEGER NOT NULL DEFAULT 0,
  current_stock INTEGER NOT NULL DEFAULT 0,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.customers (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  boutique_id VARCHAR(64) NOT NULL REFERENCES public.boutiques(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  address TEXT DEFAULT '',
  credit_limit INTEGER NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),
  current_debt INTEGER NOT NULL DEFAULT 0 CHECK (current_debt >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.suppliers (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  boutique_id VARCHAR(64) NOT NULL REFERENCES public.boutiques(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  address TEXT DEFAULT '',
  current_debt INTEGER NOT NULL DEFAULT 0 CHECK (current_debt >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sales (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  boutique_id VARCHAR(64) NOT NULL REFERENCES public.boutiques(id) ON DELETE RESTRICT,
  sale_number VARCHAR(64) NOT NULL,
  customer_id VARCHAR(64) REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name VARCHAR(255),
  total_gross INTEGER NOT NULL DEFAULT 0,
  subtotal INTEGER NOT NULL,
  discount_amount INTEGER NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount INTEGER NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  final_total INTEGER NOT NULL CHECK (final_total >= 0),
  amount_paid INTEGER NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  amount_tendered INTEGER NOT NULL DEFAULT 0 CHECK (amount_tendered >= 0),
  change_given INTEGER NOT NULL DEFAULT 0 CHECK (change_given >= 0),
  balance_due INTEGER NOT NULL DEFAULT 0 CHECK (balance_due >= 0),
  payment_method VARCHAR(32) NOT NULL CHECK (payment_method IN ('CASH', 'MOMO', 'ORANGE_MONEY', 'CREDIT', 'SPLIT')),
  status VARCHAR(16) NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED', 'CANCELLED')),
  cancel_reason TEXT,
  cashier_name VARCHAR(255) NOT NULL,
  cashier_role VARCHAR(32),
  offline_created BOOLEAN NOT NULL DEFAULT FALSE,
  local_confirmed_at TIMESTAMPTZ,
  sync_status VARCHAR(32) NOT NULL CHECK (sync_status IN ('LOCAL_SAVED', 'PENDING', 'SYNCED', 'CONFLICT', 'FAILED')),
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sale_items (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  boutique_id VARCHAR(64) NOT NULL REFERENCES public.boutiques(id) ON DELETE RESTRICT,
  sale_id VARCHAR(64) NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  product_id VARCHAR(64) REFERENCES public.products(id) ON DELETE SET NULL,
  product_name VARCHAR(255) NOT NULL,
  unit VARCHAR(32) NOT NULL DEFAULT 'pièce',
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  purchase_price_snapshot INTEGER NOT NULL DEFAULT 0 CHECK (purchase_price_snapshot >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  total_amount INTEGER NOT NULL CHECK (total_amount >= 0)
);

CREATE TABLE IF NOT EXISTS public.stock_movements (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  boutique_id VARCHAR(64) NOT NULL REFERENCES public.boutiques(id) ON DELETE CASCADE,
  product_id VARCHAR(64) NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  product_name VARCHAR(255) NOT NULL,
  type VARCHAR(32) NOT NULL CHECK (type IN ('PURCHASE', 'SALE', 'ADJUSTMENT_ADD', 'ADJUSTMENT_SUB', 'LOSS', 'CANCEL_SALE')),
  quantity INTEGER NOT NULL,
  previous_stock INTEGER NOT NULL,
  new_stock INTEGER NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  user_name VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.debt_payments (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  boutique_id VARCHAR(64) NOT NULL REFERENCES public.boutiques(id) ON DELETE CASCADE,
  customer_id VARCHAR(64) NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  sale_id VARCHAR(64) REFERENCES public.sales(id) ON DELETE SET NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  payment_method VARCHAR(32) NOT NULL CHECK (payment_method IN ('CASH', 'MOMO', 'ORANGE_MONEY')),
  recorded_by VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.expenses (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  boutique_id VARCHAR(64) NOT NULL REFERENCES public.boutiques(id) ON DELETE CASCADE,
  category VARCHAR(100) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL CHECK (amount >= 0),
  payment_method VARCHAR(32) NOT NULL,
  cashier_name VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cash_closings (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  boutique_id VARCHAR(64) NOT NULL REFERENCES public.boutiques(id) ON DELETE CASCADE,
  opening_cash INTEGER NOT NULL DEFAULT 0,
  sales_cash_total INTEGER NOT NULL DEFAULT 0,
  total_expenses_cash INTEGER NOT NULL DEFAULT 0,
  theoretical_cash INTEGER NOT NULL DEFAULT 0,
  actual_cash_counted INTEGER NOT NULL DEFAULT 0,
  discrepancy INTEGER NOT NULL DEFAULT 0,
  note TEXT DEFAULT '',
  cashier_name VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.store_settings (
  boutique_id VARCHAR(64) PRIMARY KEY REFERENCES public.boutiques(id) ON DELETE CASCADE,
  tenant_id VARCHAR(64) NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  store_name VARCHAR(255) NOT NULL,
  slogan VARCHAR(255) DEFAULT '',
  city VARCHAR(100) NOT NULL DEFAULT 'Yaoundé',
  phone VARCHAR(32) DEFAULT '',
  tax_rate_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
  currency VARCHAR(8) NOT NULL DEFAULT 'FCFA',
  receipt_header TEXT DEFAULT '',
  receipt_footer TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- 3. SYNCHRONISATION HORS-LIGNE & JOURNAL D'AUDIT
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.offline_sync_log (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  boutique_id VARCHAR(64) NOT NULL REFERENCES public.boutiques(id) ON DELETE CASCADE,
  operation_id VARCHAR(128) NOT NULL UNIQUE, -- Idempotence stricte
  entity_type VARCHAR(32) NOT NULL,
  action VARCHAR(32) NOT NULL,
  payload_hash VARCHAR(64) NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  success BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id BIGSERIAL PRIMARY KEY,
  tenant_id VARCHAR(64),
  user_id VARCHAR(64),
  action VARCHAR(128) NOT NULL,
  resource VARCHAR(128) NOT NULL,
  details JSONB,
  ip_address VARCHAR(45),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- 4. INDEXES DE PERFORMANCE & ISOLATION MULTI-TENANT
-- ------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_boutiques_tenant_id ON public.boutiques(tenant_id);
CREATE INDEX IF NOT EXISTS idx_users_tenant_id ON public.users(tenant_id);
CREATE INDEX IF NOT EXISTS idx_users_boutique_id ON public.users(boutique_id);
CREATE INDEX IF NOT EXISTS idx_users_auth_user_id ON public.users(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_products_tenant_boutique ON public.products(tenant_id, boutique_id);
CREATE INDEX IF NOT EXISTS idx_customers_tenant_boutique ON public.customers(tenant_id, boutique_id);
CREATE INDEX IF NOT EXISTS idx_suppliers_tenant_boutique ON public.suppliers(tenant_id, boutique_id);
CREATE INDEX IF NOT EXISTS idx_sales_tenant_boutique_created ON public.sales(tenant_id, boutique_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON public.sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON public.stock_movements(tenant_id, boutique_id, product_id);
CREATE INDEX IF NOT EXISTS idx_debt_payments_customer ON public.debt_payments(tenant_id, boutique_id, customer_id);
CREATE INDEX IF NOT EXISTS idx_expenses_tenant_boutique ON public.expenses(tenant_id, boutique_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cash_closings_tenant_boutique ON public.cash_closings(tenant_id, boutique_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_offline_sync_log_tenant ON public.offline_sync_log(tenant_id, boutique_id);
CREATE INDEX IF NOT EXISTS idx_payment_tx_tenant ON public.payment_transactions(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant ON public.audit_logs(tenant_id, created_at DESC);

-- ------------------------------------------------------------
-- 5. FONCTIONS HELPER RLS (SECURITY DEFINER — sans récursion sur users)
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.ferty_current_tenant_id()
RETURNS VARCHAR(64)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.tenant_id
  FROM public.users u
  JOIN public.tenants t ON t.id = u.tenant_id
  WHERE u.auth_user_id = auth.uid()
    AND u.is_active = TRUE
    AND u.is_blocked = FALSE
    AND t.is_blocked = FALSE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.ferty_current_boutique_id()
RETURNS VARCHAR(64)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.boutique_id
  FROM public.users u
  JOIN public.tenants t ON t.id = u.tenant_id
  WHERE u.auth_user_id = auth.uid()
    AND u.is_active = TRUE
    AND u.is_blocked = FALSE
    AND t.is_blocked = FALSE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.ferty_current_role()
RETURNS VARCHAR(32)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.role
  FROM public.users u
  JOIN public.tenants t ON t.id = u.tenant_id
  WHERE u.auth_user_id = auth.uid()
    AND u.is_active = TRUE
    AND u.is_blocked = FALSE
    AND t.is_blocked = FALSE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.ferty_can_access_boutique(
  target_boutique_id VARCHAR(64),
  target_tenant_id VARCHAR(64)
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND target_tenant_id = public.ferty_current_tenant_id()
    AND EXISTS (
      SELECT 1
      FROM public.boutiques b
      WHERE b.id = target_boutique_id
        AND b.tenant_id = target_tenant_id
    )
    AND (
      public.ferty_current_role() = 'OWNER'
      OR target_boutique_id = public.ferty_current_boutique_id()
    );
$$;

REVOKE ALL ON FUNCTION public.ferty_current_tenant_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ferty_current_boutique_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ferty_current_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ferty_can_access_boutique(VARCHAR, VARCHAR) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.ferty_current_tenant_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.ferty_current_boutique_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.ferty_current_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.ferty_can_access_boutique(VARCHAR, VARCHAR) TO authenticated, service_role;

-- ------------------------------------------------------------
-- 6. ACTIVATION OBLIGATOIRE DE RLS SUR CHAQUE TABLE
-- ------------------------------------------------------------

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.boutiques ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debt_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_closings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offline_sync_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------
-- 7. POLITIQUES RLS PAR TABLE (Isolation stricte — aucun accès anon)
-- ------------------------------------------------------------

-- TENANTS : lecture de sa propre boutique/organisation uniquement
DROP POLICY IF EXISTS tenants_select_own ON public.tenants;
CREATE POLICY tenants_select_own ON public.tenants
  FOR SELECT TO authenticated
  USING (id = public.ferty_current_tenant_id());

DROP POLICY IF EXISTS tenants_update_owner ON public.tenants;
CREATE POLICY tenants_update_owner ON public.tenants
  FOR UPDATE TO authenticated
  USING (id = public.ferty_current_tenant_id() AND public.ferty_current_role() = 'OWNER')
  WITH CHECK (
    id = public.ferty_current_tenant_id()
    AND public.ferty_current_role() = 'OWNER'
    AND is_blocked = FALSE
  );

-- BOUTIQUES
DROP POLICY IF EXISTS boutiques_select_scoped ON public.boutiques;
CREATE POLICY boutiques_select_scoped ON public.boutiques
  FOR SELECT TO authenticated
  USING (public.ferty_can_access_boutique(id, tenant_id));

DROP POLICY IF EXISTS boutiques_insert_owner ON public.boutiques;
CREATE POLICY boutiques_insert_owner ON public.boutiques
  FOR INSERT TO authenticated
  WITH CHECK (tenant_id = public.ferty_current_tenant_id() AND public.ferty_current_role() = 'OWNER');

DROP POLICY IF EXISTS boutiques_update_owner ON public.boutiques;
CREATE POLICY boutiques_update_owner ON public.boutiques
  FOR UPDATE TO authenticated
  USING (tenant_id = public.ferty_current_tenant_id() AND public.ferty_current_role() = 'OWNER')
  WITH CHECK (tenant_id = public.ferty_current_tenant_id() AND public.ferty_current_role() = 'OWNER');

DROP POLICY IF EXISTS boutiques_delete_owner ON public.boutiques;
CREATE POLICY boutiques_delete_owner ON public.boutiques
  FOR DELETE TO authenticated
  USING (tenant_id = public.ferty_current_tenant_id() AND public.ferty_current_role() = 'OWNER');

-- USERS : chacun lit son propre profil ; seul le OWNER gère les employés de son tenant (jamais FERTY_ADMIN)
DROP POLICY IF EXISTS users_select_scoped ON public.users;
CREATE POLICY users_select_scoped ON public.users
  FOR SELECT TO authenticated
  USING (
    auth_user_id = auth.uid()
    OR (tenant_id = public.ferty_current_tenant_id() AND public.ferty_current_role() = 'OWNER')
  );

DROP POLICY IF EXISTS users_insert_owner ON public.users;
CREATE POLICY users_insert_owner ON public.users
  FOR INSERT TO authenticated
  WITH CHECK (
    tenant_id = public.ferty_current_tenant_id()
    AND public.ferty_current_role() = 'OWNER'
    AND role IN ('OWNER', 'CASHIER', 'TESTER')
  );

DROP POLICY IF EXISTS users_update_owner ON public.users;
CREATE POLICY users_update_owner ON public.users
  FOR UPDATE TO authenticated
  USING (tenant_id = public.ferty_current_tenant_id() AND public.ferty_current_role() = 'OWNER')
  WITH CHECK (
    tenant_id = public.ferty_current_tenant_id()
    AND public.ferty_current_role() = 'OWNER'
    AND role IN ('OWNER', 'CASHIER', 'TESTER')
  );

DROP POLICY IF EXISTS users_delete_owner ON public.users;
CREATE POLICY users_delete_owner ON public.users
  FOR DELETE TO authenticated
  USING (
    tenant_id = public.ferty_current_tenant_id()
    AND public.ferty_current_role() = 'OWNER'
    AND auth_user_id IS DISTINCT FROM auth.uid()
  );

-- SUBSCRIPTIONS : lecture seule côté client ; écriture réservée à service_role (serveur/webhook/admin)
DROP POLICY IF EXISTS subscriptions_select_own ON public.subscriptions;
CREATE POLICY subscriptions_select_own ON public.subscriptions
  FOR SELECT TO authenticated
  USING (tenant_id = public.ferty_current_tenant_id());

-- PAYMENT_TRANSACTIONS : le client peut consulter ou soumettre en PENDING_VERIFICATION uniquement
DROP POLICY IF EXISTS payment_tx_select_own ON public.payment_transactions;
CREATE POLICY payment_tx_select_own ON public.payment_transactions
  FOR SELECT TO authenticated
  USING (tenant_id = public.ferty_current_tenant_id());

DROP POLICY IF EXISTS payment_tx_insert_pending ON public.payment_transactions;
CREATE POLICY payment_tx_insert_pending ON public.payment_transactions
  FOR INSERT TO authenticated
  WITH CHECK (
    tenant_id = public.ferty_current_tenant_id()
    AND status = 'PENDING_VERIFICATION'
    AND verified_by IS NULL
    AND verified_at IS NULL
  );

-- PRODUCTS
DROP POLICY IF EXISTS products_all_boutique ON public.products;
CREATE POLICY products_all_boutique ON public.products
  FOR ALL TO authenticated
  USING (public.ferty_can_access_boutique(boutique_id, tenant_id))
  WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));

-- CUSTOMERS
DROP POLICY IF EXISTS customers_all_boutique ON public.customers;
CREATE POLICY customers_all_boutique ON public.customers
  FOR ALL TO authenticated
  USING (public.ferty_can_access_boutique(boutique_id, tenant_id))
  WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));

-- SUPPLIERS
DROP POLICY IF EXISTS suppliers_all_boutique ON public.suppliers;
CREATE POLICY suppliers_all_boutique ON public.suppliers
  FOR ALL TO authenticated
  USING (public.ferty_can_access_boutique(boutique_id, tenant_id))
  WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));

-- SALES
DROP POLICY IF EXISTS sales_all_boutique ON public.sales;
CREATE POLICY sales_all_boutique ON public.sales
  FOR ALL TO authenticated
  USING (public.ferty_can_access_boutique(boutique_id, tenant_id))
  WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));

-- SALE_ITEMS
DROP POLICY IF EXISTS sale_items_all_boutique ON public.sale_items;
CREATE POLICY sale_items_all_boutique ON public.sale_items
  FOR ALL TO authenticated
  USING (public.ferty_can_access_boutique(boutique_id, tenant_id))
  WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));

-- STOCK_MOVEMENTS
DROP POLICY IF EXISTS stock_movements_all_boutique ON public.stock_movements;
CREATE POLICY stock_movements_all_boutique ON public.stock_movements
  FOR ALL TO authenticated
  USING (public.ferty_can_access_boutique(boutique_id, tenant_id))
  WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));

-- DEBT_PAYMENTS
DROP POLICY IF EXISTS debt_payments_all_boutique ON public.debt_payments;
CREATE POLICY debt_payments_all_boutique ON public.debt_payments
  FOR ALL TO authenticated
  USING (public.ferty_can_access_boutique(boutique_id, tenant_id))
  WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));

-- EXPENSES
DROP POLICY IF EXISTS expenses_all_boutique ON public.expenses;
CREATE POLICY expenses_all_boutique ON public.expenses
  FOR ALL TO authenticated
  USING (public.ferty_can_access_boutique(boutique_id, tenant_id))
  WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));

-- CASH_CLOSINGS
DROP POLICY IF EXISTS cash_closings_all_boutique ON public.cash_closings;
CREATE POLICY cash_closings_all_boutique ON public.cash_closings
  FOR ALL TO authenticated
  USING (public.ferty_can_access_boutique(boutique_id, tenant_id))
  WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));

-- STORE_SETTINGS
DROP POLICY IF EXISTS store_settings_all_boutique ON public.store_settings;
CREATE POLICY store_settings_all_boutique ON public.store_settings
  FOR ALL TO authenticated
  USING (public.ferty_can_access_boutique(boutique_id, tenant_id))
  WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));

-- OFFLINE_SYNC_LOG (lecture + ajout uniquement pour idempotence)
DROP POLICY IF EXISTS offline_sync_log_select_boutique ON public.offline_sync_log;
CREATE POLICY offline_sync_log_select_boutique ON public.offline_sync_log
  FOR SELECT TO authenticated
  USING (public.ferty_can_access_boutique(boutique_id, tenant_id));

DROP POLICY IF EXISTS offline_sync_log_insert_boutique ON public.offline_sync_log;
CREATE POLICY offline_sync_log_insert_boutique ON public.offline_sync_log
  FOR INSERT TO authenticated
  WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));

-- AUDIT_LOGS (immuable : lecture OWNER uniquement, ajout dans son propre tenant)
DROP POLICY IF EXISTS audit_logs_select_owner ON public.audit_logs;
CREATE POLICY audit_logs_select_owner ON public.audit_logs
  FOR SELECT TO authenticated
  USING (tenant_id = public.ferty_current_tenant_id() AND public.ferty_current_role() = 'OWNER');

DROP POLICY IF EXISTS audit_logs_insert_tenant ON public.audit_logs;
CREATE POLICY audit_logs_insert_tenant ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (tenant_id = public.ferty_current_tenant_id());

COMMIT;


-- Seul le propriétaire peut modifier ou supprimer les écritures financières
BEGIN;
DROP POLICY IF EXISTS sales_all_boutique ON public.sales;
CREATE POLICY sales_select ON public.sales FOR SELECT TO authenticated USING (public.ferty_can_access_boutique(boutique_id, tenant_id));
CREATE POLICY sales_insert ON public.sales FOR INSERT TO authenticated WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));
CREATE POLICY sales_update_owner ON public.sales FOR UPDATE TO authenticated USING (public.ferty_can_access_boutique(boutique_id, tenant_id) AND public.ferty_current_role() = 'OWNER') WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id) AND public.ferty_current_role() = 'OWNER');
CREATE POLICY sales_delete_owner ON public.sales FOR DELETE TO authenticated USING (public.ferty_can_access_boutique(boutique_id, tenant_id) AND public.ferty_current_role() = 'OWNER');
DROP POLICY IF EXISTS sale_items_all_boutique ON public.sale_items;
CREATE POLICY sale_items_select ON public.sale_items FOR SELECT TO authenticated USING (public.ferty_can_access_boutique(boutique_id, tenant_id));
CREATE POLICY sale_items_insert ON public.sale_items FOR INSERT TO authenticated WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));
CREATE POLICY sale_items_update_owner ON public.sale_items FOR UPDATE TO authenticated USING (public.ferty_can_access_boutique(boutique_id, tenant_id) AND public.ferty_current_role() = 'OWNER') WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id) AND public.ferty_current_role() = 'OWNER');
CREATE POLICY sale_items_delete_owner ON public.sale_items FOR DELETE TO authenticated USING (public.ferty_can_access_boutique(boutique_id, tenant_id) AND public.ferty_current_role() = 'OWNER');
DROP POLICY IF EXISTS debt_payments_all_boutique ON public.debt_payments;
CREATE POLICY debt_payments_select ON public.debt_payments FOR SELECT TO authenticated USING (public.ferty_can_access_boutique(boutique_id, tenant_id));
CREATE POLICY debt_payments_insert ON public.debt_payments FOR INSERT TO authenticated WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));
CREATE POLICY debt_payments_update_owner ON public.debt_payments FOR UPDATE TO authenticated USING (public.ferty_can_access_boutique(boutique_id, tenant_id) AND public.ferty_current_role() = 'OWNER') WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id) AND public.ferty_current_role() = 'OWNER');
CREATE POLICY debt_payments_delete_owner ON public.debt_payments FOR DELETE TO authenticated USING (public.ferty_can_access_boutique(boutique_id, tenant_id) AND public.ferty_current_role() = 'OWNER');
DROP POLICY IF EXISTS expenses_all_boutique ON public.expenses;
CREATE POLICY expenses_select ON public.expenses FOR SELECT TO authenticated USING (public.ferty_can_access_boutique(boutique_id, tenant_id));
CREATE POLICY expenses_insert ON public.expenses FOR INSERT TO authenticated WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id));
CREATE POLICY expenses_update_owner ON public.expenses FOR UPDATE TO authenticated USING (public.ferty_can_access_boutique(boutique_id, tenant_id) AND public.ferty_current_role() = 'OWNER') WITH CHECK (public.ferty_can_access_boutique(boutique_id, tenant_id) AND public.ferty_current_role() = 'OWNER');
CREATE POLICY expenses_delete_owner ON public.expenses FOR DELETE TO authenticated USING (public.ferty_can_access_boutique(boutique_id, tenant_id) AND public.ferty_current_role() = 'OWNER');
COMMIT;
