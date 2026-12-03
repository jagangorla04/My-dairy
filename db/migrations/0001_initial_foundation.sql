-- =============================================================================
-- Migration: 0001_initial_foundation.sql
-- Phase: 1 (Project Foundation & Database Connectivity)
-- Notes:
--   - All schema changes MUST be applied through version-controlled SQL files.
--   - Do NOT create business tables (customers, deliveries, billing, auth) yet;
--     those belong to Phase 2+.
-- =============================================================================

CREATE TABLE IF NOT EXISTS app_metadata (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

INSERT INTO app_metadata (key, value)
VALUES
  ('app_name', 'My Dairy'),
  ('schema_phase', '1'),
  ('business_timezone', 'Asia/Kolkata'),
  ('currency_code', 'INR')
ON CONFLICT(key) DO UPDATE SET
  value = excluded.value,
  updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now');
