# My Dairy — Backup & Disaster Recovery Guide

All persistent business data lives in **Cloudflare D1 (SQLite)**. Even on Cloudflare's Free Tier, you get **7 days of D1 Time Travel** plus full manual SQL export/import capability via Wrangler.

---

## 1. Automated Cloudflare D1 Time Travel (Built-In, Free Tier)

Cloudflare D1 Free Tier retains **7 days** of point-in-time recovery history automatically.

To check the current bookmark or restore to a recent timestamp:
```bash
cd apps/api
npx wrangler d1 time-travel info my-dairy-db-production
```

To restore the production database to a specific bookmark or timestamp (use extreme caution — verify with a local export first):
```bash
npx wrangler d1 time-travel restore my-dairy-db-production --timestamp="2026-12-03T06:00:00Z"
```

---

## 2. Manual Logical Backups (Recommended Weekly / Monthly)

Export the entire production D1 database (schema + data) to a local SQL file:

```bash
cd apps/api
mkdir -p ../../backups
npx wrangler d1 export my-dairy-db-production --remote --output=../../backups/my-dairy-prod-YYYY-MM-DD.sql
```

### Security Rules for Backup Files
- **NEVER commit `.sql` backup files to Git** (`backups/` and `*.sql.bak` are in `.gitignore`).
- Store backups in an encrypted folder or password-protected archive (e.g., encrypted 7-Zip or private encrypted cloud drive) because future phases will store customer phone numbers, addresses, and payment records.

---

## 3. Exporting Local Development Data

To export your local Wrangler D1 database for testing or inspection:
```bash
cd apps/api
npx wrangler d1 export my-dairy-db-local --local --output=../../backups/my-dairy-local.sql
```

---

## 4. Restoring From a Backup File

### 4.1 Test Restoration Locally First (Mandatory Safety Step)
Before touching production, verify the backup SQL restores cleanly into a local D1 database:
```bash
cd apps/api
npx wrangler d1 execute my-dairy-db-local --local --file=../../backups/my-dairy-prod-YYYY-MM-DD.sql
```

### 4.2 Restore to a Fresh Production D1 Database
1. Create a fresh D1 database if the original is corrupted or accidentally dropped:
   ```bash
   npx wrangler d1 create my-dairy-db-production-restored
   ```
2. Import the verified backup SQL:
   ```bash
   npx wrangler d1 execute my-dairy-db-production-restored --remote --file=../../backups/my-dairy-prod-YYYY-MM-DD.sql
   ```
3. Update `database_id` and `database_name` in `apps/api/wrangler.jsonc` under `env.production.d1_databases`.
4. Redeploy the Worker:
   ```bash
   npx wrangler deploy --env production
   ```
5. Verify `GET /api/health` returns `200 OK` and `"connected": true`.
