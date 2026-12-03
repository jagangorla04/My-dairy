# My Dairy — Production Deployment Checklist (Stages D–H)

Complete each step in order. Do not skip pre-flight checks or share secrets in Git.

---

## Pre-Flight (Completed in Stages A–C)
- [x] `npm run typecheck` passes with 0 errors
- [x] `npm run test` passes (23 backend tests in `workerd` + D1, 17 frontend tests)
- [x] `npm run build` succeeds cleanly
- [x] `.gitignore` excludes `.env*`, `.dev.vars`, `.wrangler/`, and `backups/`
- [x] Migrations `0001`, `0002`, and `0003` are ordered and tested

---

## Stage D — GitHub & Cloudflare Auth
- [ ] Initialize Git and push to a **GitHub Free Private Repository** (confirm `git status` shows no secrets or `.wrangler` files)
- [ ] Run `cd apps\api && npx wrangler login` and verify `npx wrangler whoami`
- [ ] Confirm Cloudflare account is on the **Free Plan** (no paid Workers/D1/domain upgrades)

---

## Stage E — Production D1 Database
- [ ] Run `npx wrangler d1 create my-dairy-db-production`
- [ ] Paste the real `database_id` into `apps/api/wrangler.jsonc` under `env.production.d1_databases[0].database_id`
- [ ] Run `npm run db:migrations:list:prod` and verify `0001`, `0002`, `0003`
- [ ] Run `npm run db:migrate:prod`
- [ ] Run the read-only verification queries from `PRODUCTION_DATABASE.md`

---

## Stage F — Production Worker Secrets & Deployment
- [ ] Generate a 64-char random `CSRF_SECRET`
- [ ] Run `npx wrangler secret put CSRF_SECRET --env production`
- [ ] Run `npx wrangler secret put CORS_ALLOWED_ORIGIN --env production` (`https://my-dairy.pages.dev`)
- [ ] Run `npm run deploy:api`
- [ ] Verify `GET https://<worker-url>/api/health` returns `200 OK` with `"status": "ok"`, `"environment": "production"`, `"connected": true`, `"schemaReady": true`

---

## Stage G — Production Frontend (Cloudflare Pages)
- [ ] Build frontend with `$env:VITE_API_BASE_URL="https://<worker-url>"` and `npm run build:web`
- [ ] Create Pages project `my-dairy` (or connect private GitHub repo with `VITE_API_BASE_URL` set)
- [ ] Run `npm run deploy:web`
- [ ] If Pages URL differs from `https://my-dairy.pages.dev`, update `CORS_ALLOWED_ORIGIN` via `wrangler secret put`

---

## Stage H — Live Verification (Owner & Manager Mobile Phones)
- [ ] Open `https://<pages-url>` on Owner's Android phone and confirm `"Set Up My Dairy Owner"` appears
- [ ] Create Owner account (strong password) and verify `/api/auth/setup-status` now returns `needsInitialSetup: false`
- [ ] Sign in as Owner → create Brother's **Manager** account in Settings → Team Accounts
- [ ] Install **My Dairy** PWA on both phones (Chrome → Install app / Add to Home screen)
- [ ] Verify Manager phone can record 250 ml / 500 ml / 750 ml / 1 L / 1.25 L deliveries and cash payments, and is blocked (`403`) from editing customers/settings/generating bills
- [ ] Verify Owner phone sees Manager's saved deliveries/payments in real time, can generate monthly bills, and can view Audit Logs
- [ ] Run an initial production backup: `npm run db:backup:prod` and verify `backups/my-dairy-prod.sql`
