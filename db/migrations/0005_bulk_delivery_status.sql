-- =============================================================================
-- Migration: 0005_bulk_delivery_status.sql
-- Purpose:
--   1. Allow 'pending', 'delivered', and 'skipped' in deliveries.status CHECK
--      while preserving UNIQUE(customer_id, delivery_date, session) and all rows.
-- =============================================================================

CREATE TABLE IF NOT EXISTS deliveries_v2 (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  delivery_date TEXT NOT NULL,
  session TEXT NOT NULL CHECK (session IN ('morning', 'evening')),
  quantity_ml INTEGER NOT NULL CHECK (quantity_ml >= 0),
  rate_per_liter_paise INTEGER NOT NULL CHECK (rate_per_liter_paise > 0),
  amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0),
  status TEXT NOT NULL CHECK (status IN ('pending', 'delivered', 'skipped')),
  recorded_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  UNIQUE(customer_id, delivery_date, session)
);

INSERT INTO deliveries_v2 (
  id, customer_id, delivery_date, session, quantity_ml, rate_per_liter_paise,
  amount_paise, status, recorded_by_user_id, notes, created_at, updated_at
)
SELECT
  id, customer_id, delivery_date, session, quantity_ml, rate_per_liter_paise,
  amount_paise, status, recorded_by_user_id, notes, created_at, updated_at
FROM deliveries;

DROP TABLE deliveries;
ALTER TABLE deliveries_v2 RENAME TO deliveries;

CREATE INDEX IF NOT EXISTS idx_deliveries_date_session ON deliveries(delivery_date, session);
CREATE INDEX IF NOT EXISTS idx_deliveries_customer_date ON deliveries(customer_id, delivery_date);
