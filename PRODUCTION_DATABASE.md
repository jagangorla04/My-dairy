# My Dairy — Production Database & Migration Safety Guide

**Engine:** Cloudflare D1 (SQLite)  
**Binding:** `DB`  
**Migrations Directory:** `db/migrations` (tracked in `d1_migrations`)

---

## 1. Environment Isolation

| Environment | Wrangler Block | Database Name | Database ID |
| :--- | :--- | :--- | :--- |
| **Local Development** | Top-level `d1_databases` in `apps/api/wrangler.jsonc` | `my-dairy-db-local` | `00000000-0000-0000-0000-000000000000` (`.wrangler/state`) |
| **Production** | `env.production.d1_databases` in `apps/api/wrangler.jsonc` | `my-dairy-db-production` | **Real UUID from `wrangler d1 create`** (never invented) |

> **Rule:** Never copy the production `database_id` into the top-level local block, and never point local dev commands at `--remote`.

---

## 2. Migration Order & Inventory

All schema changes are strictly additive, version-controlled SQL files in `db/migrations/`:

1. `0001_initial_foundation.sql` — `app_metadata` table and initial foundation metadata (`app_name`, `schema_phase`, `business_timezone`, `currency_code`).
2. `0002_phase2_auth_and_core_dairy.sql` — `users`, `sessions`, `auth_rate_limits`, `dairy_settings`, `customers`, `deliveries`, `monthly_bills`, `cash_payments`, `audit_logs`, and indexes.
3. `0003_phase2_audit_hardening.sql` — `customer_rate_history` table (plus baseline backfill) and `cash_payments.idempotency_key` unique partial index.

No automatic runtime table creation or automatic destructive `DROP`/`DELETE` migration scripts exist.

---

## 3. Initial Production Provisioning Procedure

1. Create the remote production database:
   ```powershell
   cd apps\api
   npx wrangler d1 create my-dairy-db-production
   ```
2. Update `apps/api/wrangler.jsonc` under `env.production.d1_databases[0].database_id` with the returned UUID.
3. Check pending remote migrations (read-only):
   ```powershell
   cd ..\..
   npm run db:migrations:list:prod
   ```
   Confirm `0001`, `0002`, and `0003` appear in exact ascending numerical order.
4. Apply migrations to production D1:
   ```powershell
   npm run db:migrate:prod
   ```

---

## 4. Future Schema Migration Safety Rules

**Before applying any future migration (`0004_*.sql`+) to a live production database:**

1. **Take a mandatory pre-migration backup** (see [BACKUP_AND_RESTORE.md](./BACKUP_AND_RESTORE.md)):
   ```powershell
   npm run db:backup:prod
   ```
2. **Test locally first** on a fresh/local D1 database (`npm run db:migrate:local` + `npm run validate`).
3. **List pending remote migrations** (`npm run db:migrations:list:prod`) and verify you are targeting `env.production`.
4. **Apply migrations explicitly** (`npm run db:migrate:prod`) — never bundle remote migrations into an automated frontend/backend deploy script.

---

## 5. Production Read-Only Verification Queries

Run these read-only queries after applying migrations to verify tables, indexes, and metadata:

```powershell
cd apps\api

# 1. Verify applied migrations
npx wrangler d1 execute my-dairy-db-production --env production --remote --command "SELECT id, name, applied_at FROM d1_migrations ORDER BY id ASC;"

# 2. Verify all expected tables exist
npx wrangler d1 execute my-dairy-db-production --env production --remote --command "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name ASC;"

# 3. Verify default dairy_settings and app_metadata
npx wrangler d1 execute my-dairy-db-production --env production --remote --command "SELECT key, value FROM app_metadata ORDER BY key ASC;"
npx wrangler d1 execute my-dairy-db-production --env production --remote --command "SELECT dairy_name, default_rate_paise FROM dairy_settings WHERE id = 1;"
```

Expected tables: `app_metadata`, `audit_logs`, `auth_rate_limits`, `cash_payments`, `customer_rate_history`, `customers`, `d1_migrations`, `dairy_settings`, `deliveries`, `monthly_bills`, `sessions`, `users`.
