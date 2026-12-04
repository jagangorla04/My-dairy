-- =============================================================================
-- Migration: 0004_native_mobile_sessions.sql
-- Purpose:
--   1. Distinguish web cookie sessions from native mobile Bearer sessions
--      so cookie tokens and mobile Bearer tokens are strictly isolated.
--   2. Store non-sensitive device_label metadata for active session management.
-- =============================================================================

ALTER TABLE sessions ADD COLUMN client_type TEXT NOT NULL DEFAULT 'web' CHECK (client_type IN ('web', 'mobile'));
ALTER TABLE sessions ADD COLUMN device_label TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_sessions_user_active
  ON sessions(user_id, revoked_at, expires_at);
