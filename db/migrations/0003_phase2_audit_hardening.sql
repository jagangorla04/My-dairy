-- =============================================================================
-- Migration: 0003_phase2_audit_hardening.sql
-- Purpose:
--   1. Add customer_rate_history so historical and backdated deliveries use
--      the rate effective on delivery_date without mutating past records.
--   2. Add idempotency_key on cash_payments to prevent duplicate payments.
-- =============================================================================

CREATE TABLE IF NOT EXISTS customer_rate_history (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  rate_per_liter_paise INTEGER NOT NULL CHECK (rate_per_liter_paise > 0),
  effective_from TEXT NOT NULL,
  created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_customer_rate_history_lookup
  ON customer_rate_history(customer_id, effective_from DESC, created_at DESC);

-- Backfill baseline rate history for any pre-existing customers
INSERT INTO customer_rate_history (id, customer_id, rate_per_liter_paise, effective_from, created_at)
SELECT
  'hist-init-' || c.id,
  c.id,
  c.rate_per_liter_paise,
  '1970-01-01',
  c.created_at
FROM customers c
WHERE NOT EXISTS (
  SELECT 1 FROM customer_rate_history h WHERE h.customer_id = c.id
);

ALTER TABLE cash_payments ADD COLUMN idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_payments_idempotency
  ON cash_payments(idempotency_key)
  WHERE idempotency_key IS NOT NULL;
