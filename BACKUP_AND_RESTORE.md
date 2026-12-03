# My Dairy — Production Backup & Recovery Procedures

All persistent business data (users, customers, rate history, deliveries, monthly bills, cash payments, and audit logs) lives in **Cloudflare D1 (`my-dairy-db-production`)**.

---

## 1. Manual SQL Backups (Mandatory Before Migrations & Recommended Weekly)

Export the full production schema and data to a local SQL file inside `backups/` (git-ignored):

```powershell
New-Item -ItemType Directory -Force -Path backups | Out-Null
cd apps\api
$stamp = Get-Date -Format "yyyy-MM-dd_HH-mm"
npx wrangler d1 export my-dairy-db-production --env production --remote --output="..\..\backups\my-dairy-prod-$stamp.sql"
```

Or use the quick script from the project root (writes `backups/my-dairy-prod.sql`):
```powershell
npm run db:backup:prod
```

### Backup Security Rules
- **NEVER commit `.sql` backup files to Git** (`backups/` and `*.sql.bak` are in `.gitignore`).
- Encrypt backup files (e.g., password-protected archive or encrypted cloud storage) because they contain customer phone numbers, addresses, and cash payment records.

---

## 2. Cloudflare D1 Built-In Time Travel (Free Tier: 7 Days)

Cloudflare D1 Free Tier keeps **7 days** of point-in-time recovery history automatically.

Check available restore bookmarks:
```powershell
cd apps\api
npx wrangler d1 time-travel info my-dairy-db-production --env production
```

Restore to a specific UTC timestamp only after exporting a current safety copy first:
```powershell
npx wrangler d1 time-travel restore my-dairy-db-production --env production --timestamp="2026-12-03T06:00:00Z"
```

---

## 3. Verifying a Backup Locally Before Touching Production

Always test restoration into your **local** D1 database first:
```powershell
cd apps\api
npx wrangler d1 execute my-dairy-db-local --local --file="..\..\backups\my-dairy-prod.sql"
```
Verify row counts locally:
```powershell
npx wrangler d1 execute my-dairy-db-local --local --command "SELECT (SELECT COUNT(*) FROM customers) AS customers, (SELECT COUNT(*) FROM deliveries) AS deliveries, (SELECT COUNT(*) FROM monthly_bills) AS bills, (SELECT COUNT(*) FROM cash_payments) AS payments;"
```

---

## 4. Disaster Recovery to a Fresh Production D1 Database

If the production database is corrupted or accidentally damaged:
1. Create a fresh D1 database:
   ```powershell
   cd apps\api
   npx wrangler d1 create my-dairy-db-production-restored
   ```
2. Import your verified `.sql` backup file:
   ```powershell
   npx wrangler d1 execute my-dairy-db-production-restored --remote --file="..\..\backups\my-dairy-prod.sql"
   ```
3. Update `database_name` and `database_id` under `env.production.d1_databases[0]` in `apps/api/wrangler.jsonc`.
4. Redeploy the Worker (`npm run deploy:api`).
5. Verify `/api/health` returns `200 OK` (`connected: true`, `schemaReady: true`) and confirm customer/bill counts match your backup.
