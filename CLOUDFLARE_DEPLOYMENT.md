# My Dairy — Free Cloudflare Production Deployment Guide

This guide covers deploying **My Dairy** on Cloudflare's **Free Plan** (`₹0/month`) so the **Owner (you)** and **Manager (your brother)** can access the same live application and shared D1 database from your mobile phones in different locations.

---

## 1. Production Architecture Overview

| Layer | Service | Free URL / Resource | Purpose |
| :--- | :--- | :--- | :--- |
| **Frontend & PWA** | Cloudflare Pages (`apps/web`) | `https://my-dairy.pages.dev` | Serves React + Vite + Tailwind PWA (`dist/`) with SPA `_redirects` and HTTPS |
| **Backend REST API** | Cloudflare Workers (`apps/api`) | `https://my-dairy-api-production.<your-subdomain>.workers.dev` | Handles auth, RBAC, customers, 250 ml deliveries, billing, cash payments, reports, audit logs |
| **Database** | Cloudflare D1 (`DB` binding) | `my-dairy-db-production` | Persistent SQLite business database (strictly separate from local D1) |
| **Source Control** | GitHub Free Private Repository | Private repo (`main` branch) | Version control & optional Cloudflare Pages auto-builds |

---

## 2. Cloudflare Free Plan Limits & Behavior

All services stay within Cloudflare's Free Plan allowances for a 20–50 customer dairy:

| Service | Free Allowance | Expected My Dairy Usage | Behavior if Exceeded |
| :--- | :--- | :--- | :--- |
| **Cloudflare Workers** | 100,000 requests/day, 10 ms CPU/request | ~500–2,000 requests/day, ~1–5 ms CPU | Requests return HTTP `429`/limit error until midnight UTC reset (no surprise charges on Free plan) |
| **Cloudflare D1** | 5,000,000 row reads/day, 100,000 row writes/day, 500 MB/DB, 5 GB total, 7-day Time Travel | ~10,000–50,000 reads/day, < 20 MB total | Queries fail until midnight UTC reset |
| **Cloudflare Pages** | 500 builds/month, 1 concurrent build | ~5–20 builds/month | Additional builds wait until next billing month |
| **Workers Observability** | 0.5 GB log ingestion/day, 7-day retention | Minimal request logs | Stops ingesting logs for the day at 0.5 GB until 00:00 UTC |

> **Important Note:** Keep your Cloudflare account on the **Free** plan without adding a paid Workers subscription or purchasing a custom domain. Free-tier terms are subject to Cloudflare's published plan policies and are not guaranteed unchanged forever.

---

## 3. Stage D — GitHub Private Repository & Cloudflare Auth

### 3.1 Push Code to a GitHub Free Private Repository (Do Not Make Public)
From `c:\Users\jaganmohan\Downloads\Studios\Example\dairy` (after verifying `git status` shows no `.env`, `.dev.vars`, `.wrangler`, or `backups/` files):
```powershell
git init -b main
git add .
git status
git commit -m "My Dairy: production-ready PWA, Worker API, and D1 migrations"
git remote add origin https://github.com/<your-github-username>/my-dairy.git
git push -u origin main
```

### 3.2 Authenticate Wrangler with Your Cloudflare Account
```powershell
cd apps\api
npx wrangler login
npx wrangler whoami
```

---

## 4. Stage E — Provision Production D1 Database & Apply Migrations

See [PRODUCTION_DATABASE.md](./PRODUCTION_DATABASE.md) for full details. Summary steps:
1. Create the remote production database (do **not** reuse any local ID):
   ```powershell
   npx wrangler d1 create my-dairy-db-production
   ```
2. Copy the real `database_id` UUID printed by Wrangler into `apps/api/wrangler.jsonc` under `env.production.d1_databases[0].database_id` (replacing `"REPLACE_WITH_PRODUCTION_D1_DATABASE_ID"`).
3. Inspect pending migrations:
   ```powershell
   npm run db:migrations:list:prod
   ```
4. Apply migrations `0001`, `0002`, and `0003` to production D1:
   ```powershell
   npm run db:migrate:prod
   ```

---

## 5. Stage F — Configure Secrets & Deploy Backend Worker

1. Generate a 64-character random `CSRF_SECRET` (do **not** commit or share this value):
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Store production secrets encrypted in Cloudflare Workers:
   ```powershell
   cd apps\api
   npx wrangler secret put CSRF_SECRET --env production
   npx wrangler secret put CORS_ALLOWED_ORIGIN --env production
   ```
   - For `CSRF_SECRET`: paste the generated 64-char hex string.
   - For `CORS_ALLOWED_ORIGIN`: enter `https://my-dairy.pages.dev` (your exact Pages origin, **no trailing slash**).
3. Deploy the production Worker:
   ```powershell
   cd ..\..
   npm run deploy:api
   ```
4. Note the printed Worker URL (e.g., `https://my-dairy-api-production.<your-subdomain>.workers.dev`) and test health:
   ```powershell
   curl.exe https://my-dairy-api-production.<your-subdomain>.workers.dev/api/health
   ```
   Confirm HTTP `200`, `"status": "ok"`, `"environment": "production"`, `"connected": true`, and `"schemaReady": true`.

---

## 6. Stage G — Deploy Frontend to Cloudflare Pages

### Option 1: Direct CLI Deployment (Fastest to Verify)
1. Set `VITE_API_BASE_URL` for the production build to your deployed Worker URL (PowerShell):
   ```powershell
   $env:VITE_API_BASE_URL="https://my-dairy-api-production.<your-subdomain>.workers.dev"
   npm run build:web
   ```
2. Create the Cloudflare Pages project (first time only):
   ```powershell
   cd apps\web
   npx wrangler pages project create my-dairy --production-branch=main
   ```
3. Deploy `dist/`:
   ```powershell
   cd ..\..
   npm run deploy:web
   ```
4. If Cloudflare assigns a different `*.pages.dev` URL (e.g., `https://my-dairy-xyz.pages.dev`), update `CORS_ALLOWED_ORIGIN` on the Worker immediately so CORS & session cookies match that exact origin:
   ```powershell
   cd apps\api
   npx wrangler secret put CORS_ALLOWED_ORIGIN --env production
   ```

### Option 2: GitHub Auto-Deploy via Cloudflare Pages Dashboard
1. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Choose your private GitHub repository (`main` branch).
3. Configure build settings:
   - **Project name:** `my-dairy`
   - **Build command:** `npm install && npm run build:web`
   - **Build output directory:** `apps/web/dist`
   - **Environment variables (Production):**
     - `VITE_API_BASE_URL` = `https://my-dairy-api-production.<your-subdomain>.workers.dev`
     - `VITE_APP_NAME` = `My Dairy`
     - `VITE_APP_TIMEZONE` = `Asia/Kolkata`

---

## 7. Stage H — First-Time Account Setup & Mobile PWA Install

1. Open `https://my-dairy.pages.dev` in **Google Chrome on Android** (normal browsing mode so `SameSite=None; Secure` session cookies work cleanly across `pages.dev` and `workers.dev`).
2. Complete the one-time **Set Up My Dairy Owner** screen with your chosen strong password (never use a default/hardcoded password). Once created, `/api/auth/setup` permanently locks itself (`403 Forbidden`).
3. Go to **More → Manager Accounts** (or **Settings → Team Accounts**) and create your brother's **Manager** account with his own username and strong password.
4. On both phones (yours and your brother's), open Chrome **⋮ → Install app / Add to Home screen** to install **My Dairy** as a standalone mobile PWA.
5. Verify both phones can record deliveries, view customers, and record cash payments against the same live production D1 database.
