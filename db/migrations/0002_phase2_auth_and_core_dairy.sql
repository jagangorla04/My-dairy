-- =============================================================================
-- Migration: 0002_phase2_auth_and_core_dairy.sql
-- Phase: 2 (Authentication, RBAC, Customers, Deliveries, Monthly Billing, Cash)
-- Notes:
--   - Monetary values are stored in integer paise (1 INR = 100 paise).
--   - Milk quantities are stored in integer milliliters (1 L = 1000 ml).
--   - Business dates use Asia/Kolkata (YYYY-MM-DD / YYYY-MM).
-- =============================================================================

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner', 'manager')),
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  hash_iterations INTEGER NOT NULL DEFAULT 100000,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  rate_key TEXT PRIMARY KEY NOT NULL,
  failed_count INTEGER NOT NULL DEFAULT 0,
  window_started_at TEXT NOT NULL,
  blocked_until TEXT
);

CREATE TABLE IF NOT EXISTS dairy_settings (
  id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
  dairy_name TEXT NOT NULL DEFAULT 'My Dairy',
  default_rate_paise INTEGER NOT NULL DEFAULT 6000 CHECK (default_rate_paise > 0),
  contact_phone TEXT NOT NULL DEFAULT '',
  bill_footer_note TEXT NOT NULL DEFAULT 'Cash payment due by 5th of next month. Thank you!',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

INSERT INTO dairy_settings (id, dairy_name, default_rate_paise, contact_phone, bill_footer_note)
VALUES (1, 'My Dairy', 6000, '', 'Cash payment due by 5th of next month. Thank you!')
ON CONFLICT(id) DO NOTHING;

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  route_order INTEGER NOT NULL DEFAULT 100,
  morning_ml INTEGER NOT NULL DEFAULT 0 CHECK (morning_ml >= 0),
  evening_ml INTEGER NOT NULL DEFAULT 0 CHECK (evening_ml >= 0),
  rate_per_liter_paise INTEGER NOT NULL CHECK (rate_per_liter_paise > 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_customers_active_route ON customers(is_active, route_order, full_name);

CREATE TABLE IF NOT EXISTS deliveries (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  delivery_date TEXT NOT NULL,
  session TEXT NOT NULL CHECK (session IN ('morning', 'evening')),
  quantity_ml INTEGER NOT NULL CHECK (quantity_ml >= 0),
  rate_per_liter_paise INTEGER NOT NULL CHECK (rate_per_liter_paise > 0),
  amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0),
  status TEXT NOT NULL CHECK (status IN ('delivered', 'skipped')),
  recorded_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE(customer_id, delivery_date, session)
);

CREATE INDEX IF NOT EXISTS idx_deliveries_date_session ON deliveries(delivery_date, session);
CREATE INDEX IF NOT EXISTS idx_deliveries_customer_date ON deliveries(customer_id, delivery_date);

CREATE TABLE IF NOT EXISTS monthly_bills (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  billing_month TEXT NOT NULL,
  morning_ml INTEGER NOT NULL DEFAULT 0,
  evening_ml INTEGER NOT NULL DEFAULT 0,
  total_ml INTEGER NOT NULL DEFAULT 0,
  milk_amount_paise INTEGER NOT NULL DEFAULT 0,
  previous_due_paise INTEGER NOT NULL DEFAULT 0,
  total_due_paise INTEGER NOT NULL DEFAULT 0,
  cash_paid_paise INTEGER NOT NULL DEFAULT 0,
  balance_due_paise INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('open', 'finalized', 'paid')),
  generated_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  finalized_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE(customer_id, billing_month)
);

CREATE INDEX IF NOT EXISTS idx_monthly_bills_month_status ON monthly_bills(billing_month, status);

CREATE TABLE IF NOT EXISTS cash_payments (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  monthly_bill_id TEXT REFERENCES monthly_bills(id) ON DELETE SET NULL,
  billing_month TEXT NOT NULL,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  payment_date TEXT NOT NULL,
  collected_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_cash_payments_month_date ON cash_payments(billing_month, payment_date);
CREATE INDEX IF NOT EXISTS idx_cash_payments_customer ON cash_payments(customer_id, payment_date);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY NOT NULL,
  actor_user_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);

INSERT INTO app_metadata (key, value)
VALUES ('schema_phase', '2')
ON CONFLICT(key) DO UPDATE SET
  value = excluded.value,
  updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now');
