-- ============================================================
-- FERTY POS & SaaS Cameroun - Schéma Relationnel PostgreSQL
-- Multi-Tenant, Intégrité Transactionnelle & Anti-Replay
-- ============================================================

CREATE TABLE IF NOT EXISTS tenants (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS boutiques (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  name VARCHAR(255) NOT NULL,
  city VARCHAR(100) NOT NULL DEFAULT 'Yaoundé',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  boutique_id VARCHAR(64) REFERENCES boutiques(id) ON DELETE SET NULL,
  username VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  pin_hash VARCHAR(256) NOT NULL,
  salt VARCHAR(64) NOT NULL,
  iterations INTEGER NOT NULL DEFAULT 100000,
  role VARCHAR(32) NOT NULL CHECK (role IN ('OWNER', 'CASHIER', 'FERTY_ADMIN', 'TESTER')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  plan_id VARCHAR(32) NOT NULL CHECK (plan_id IN ('START', 'BUSINESS', 'PRO')),
  status VARCHAR(32) NOT NULL CHECK (status IN ('TRIAL_ACTIVE', 'ACTIVE', 'PAST_DUE', 'EXPIRED', 'CANCELLED')),
  started_at TIMESTAMPTZ NOT NULL,
  trial_expires_at TIMESTAMPTZ,
  current_period_expires_at TIMESTAMPTZ NOT NULL,
  explicit_auto_renew_consent BOOLEAN NOT NULL DEFAULT FALSE,
  last_payment_reference VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  plan_id VARCHAR(32) NOT NULL,
  operator VARCHAR(32) NOT NULL CHECK (operator IN ('MTN_MOMO', 'ORANGE_MONEY', 'MANUAL_ADMIN')),
  transaction_reference VARCHAR(128) NOT NULL UNIQUE, -- Anti-Replay strict
  phone_number VARCHAR(32) NOT NULL,
  amount_fcfa INTEGER NOT NULL CHECK (amount_fcfa > 0),
  currency VARCHAR(8) NOT NULL DEFAULT 'XAF',
  status VARCHAR(32) NOT NULL CHECK (status IN ('PENDING_VERIFICATION', 'CONFIRMED', 'REJECTED')),
  verified_by VARCHAR(64),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(64) PRIMARY KEY,
  boutique_id VARCHAR(64) NOT NULL REFERENCES boutiques(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  barcode VARCHAR(64),
  sku VARCHAR(64),
  category VARCHAR(100) NOT NULL,
  unit VARCHAR(32) NOT NULL DEFAULT 'pièce',
  purchase_price INTEGER NOT NULL DEFAULT 0,
  selling_price INTEGER NOT NULL CHECK (selling_price >= 0),
  wholesale_price INTEGER,
  min_stock_quantity INTEGER NOT NULL DEFAULT 0,
  current_stock INTEGER NOT NULL DEFAULT 0,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sales (
  id VARCHAR(64) PRIMARY KEY,
  boutique_id VARCHAR(64) NOT NULL REFERENCES boutiques(id) ON DELETE RESTRICT,
  sale_number VARCHAR(64) NOT NULL,
  subtotal INTEGER NOT NULL,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  final_total INTEGER NOT NULL CHECK (final_total >= 0),
  payment_method VARCHAR(32) NOT NULL,
  amount_tendered INTEGER NOT NULL,
  change_given INTEGER NOT NULL DEFAULT 0,
  customer_id VARCHAR(64),
  cashier_name VARCHAR(255) NOT NULL,
  offline_created BOOLEAN NOT NULL DEFAULT FALSE,
  local_confirmed_at TIMESTAMPTZ,
  sync_status VARCHAR(32) NOT NULL CHECK (sync_status IN ('LOCAL_SAVED', 'PENDING', 'SYNCED', 'FAILED')),
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS offline_sync_log (
  id VARCHAR(64) PRIMARY KEY,
  boutique_id VARCHAR(64) NOT NULL REFERENCES boutiques(id) ON DELETE CASCADE,
  operation_id VARCHAR(128) NOT NULL UNIQUE, -- Idempotence de synchronisation
  entity_type VARCHAR(32) NOT NULL,
  action VARCHAR(32) NOT NULL,
  payload_hash VARCHAR(64) NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  success BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  tenant_id VARCHAR(64),
  user_id VARCHAR(64),
  action VARCHAR(128) NOT NULL,
  resource VARCHAR(128) NOT NULL,
  details JSONB,
  ip_address VARCHAR(45),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
