# My Dairy — Deployment & Cloudflare Setup Guide (₹0 Free Tier)

This guide explains how to configure Cloudflare, provision separate development and production D1 databases, deploy the backend Worker and frontend Pages app, and remain strictly within Cloudflare's **Free Plan** limits.

---

## 1. Prerequisites

1. **Node.js 20+** and **npm 10+** installed locally.
2. **Git** and a **GitHub Free private repository** for source control.
3. A **Cloudflare Free account** (no paid Workers/Pages/D1 plan or custom domain purchase required).
4. **Never enable paid add-ons** (do not upgrade to Workers Paid, do not purchase a domain via Cloudflare Registrar if keeping budget at ₹0). You will use the free `*.workers.dev` and `*.pages.dev` subdomains provided by Cloudflare.

---

## 2. Local Development Setup

### 2.1 Install Dependencies
From the repository root:
```bash
npm install
```

### 2.2 Create Local Environment Files
Copy `.env.example` values into the git-ignored local files:

1. Backend local secrets (`apps/api/.dev.vars`):
   ```ini
   CORS_ALLOWED_ORIGIN=http://localhost:5173
   CSRF_SECRET=change-this-in-local-dev-to-a-random-32-char-secret
   ```
2. Frontend local config (`apps/web/.env.local` — optional, defaults work out of the box):
   ```ini
   VITE_API_BASE_URL=
   VITE_APP_NAME=My Dairy
   VITE_APP_TIMEZONE=Asia/Kolkata
   ```

### 2.3 Initialize Local D1 Database & Apply Migrations
Wrangler creates an isolated local SQLite D1 database inside `apps/api/.wrangler/state` automatically when running local commands:
```bash
npm run db:migrate:local
```

### 2.4 Run Backend and Frontend Locally
Open two terminals at the repository root:

- **Terminal 1 — Cloudflare Worker API (`http://127.0.0.1:8787`):**
  ```bash
  npm run dev:api
  ```
- **Terminal 2 — Vite React PWA (`http://localhost:5173`):**
  ```bash
  npm run dev:web
  ```

Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8787`, so `GET http://localhost:5173/api/health` hits the local Worker and local D1 database.

---

## 3. Cloudflare Account Setup (First-Time Production Provisioning)

### 3.1 Authenticate Wrangler
From `apps/api`:
```bash
npx wrangler login
```
Verify your account:
```bash
npx wrangler whoami
```

### 3.2 Create the Production D1 Database
Create a dedicated production database (separate from local dev):
```bash
npx wrangler d1 create my-dairy-db-production
```
Wrangler outputs a `database_id` UUID. Open `apps/api/wrangler.jsonc` and replace `"REPLACE_WITH_PRODUCTION_D1_DATABASE_ID"` under `env.production.d1_databases[0].database_id` with that UUID.

> **Important:** Do NOT use the production `database_id` in the top-level local dev block. Keeping separate IDs ensures local commands cannot accidentally mutate production data.

### 3.3 Apply Migrations to Production D1
Run from repository root:
```bash
npm run db:migrate:prod
```
This runs `wrangler d1 migrations apply DB --env production --remote`.

---

## 4. Deploying Backend (Cloudflare Workers)

1. Set the required secrets on the production Worker:
   ```bash
   cd apps/api
   npx wrangler secret put CORS_ALLOWED_ORIGIN --env production
   npx wrangler secret put CSRF_SECRET --env production
   ```
   - For `CORS_ALLOWED_ORIGIN`, enter `https://my-dairy.pages.dev` (without trailing slash).
   - For `CSRF_SECRET`, enter a cryptographically random string of at least 32 characters (e.g. from `openssl rand -hex 32`).

2. Deploy the Worker:
   ```bash
   npx wrangler deploy --env production
   ```
   Wrangler prints your live Worker URL, e.g.:
   `https://my-dairy-api.<your-subdomain>.workers.dev`

3. Verify the Worker health endpoint:
   ```bash
   curl https://my-dairy-api.<your-subdomain>.workers.dev/api/health
   ```
   Expected response: HTTP `200` with `"status": "ok"` and `"database": { "connected": true }`.

---

## 5. Deploying Frontend (Cloudflare Pages)

### Option A: CLI Deployment via Wrangler (Recommended for Direct Verification)
1. Build the frontend pointing to your deployed Worker API URL:
   - In PowerShell:
     ```powershell
     $env:VITE_API_BASE_URL="https://my-dairy-api.<your-subdomain>.workers.dev"
     npm run build:web
     ```
   - In Bash:
     ```bash
     VITE_API_BASE_URL="https://my-dairy-api.<your-subdomain>.workers.dev" npm run build:web
     ```
2. Create the Pages project (first time only):
   ```bash
   cd apps/web
   npx wrangler pages project create my-dairy --production-branch=main
   ```
3. Deploy `dist/`:
   ```bash
   npx wrangler pages deploy dist --project-name=my-dairy --branch=main
   ```

### Option B: GitHub Integration in Cloudflare Pages Dashboard
1. Push your code to your **GitHub Free private repository**.
2. In Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Select your private repo and configure:
   - **Project name:** `my-dairy`
   - **Production branch:** `main`
   - **Build command:** `npm install && npm run build:web`
   - **Build output directory:** `apps/web/dist`
   - **Environment variables (Production):**
     - `VITE_API_BASE_URL` = `https://my-dairy-api.<your-subdomain>.workers.dev`
     - `VITE_APP_NAME` = `My Dairy`
     - `VITE_APP_TIMEZONE` = `Asia/Kolkata`

> Do **NOT** use GitHub Pages for this application. Cloudflare Pages + Workers + D1 keeps the entire stack inside Cloudflare's security boundary and free tier.

---

## 6. Post-Deployment Verification Checklist

- [ ] `GET https://my-dairy-api.<your-subdomain>.workers.dev/api/health` returns `200 OK` and `"connected": true`.
- [ ] Opening `https://my-dairy.pages.dev` loads the My Dairy Dashboard and shows the green "System Online / Database Connected" indicator.
- [ ] Refreshing `/customers` or `/delivery/morning` directly in the browser returns `200 OK` (verified SPA `_redirects` rule).
- [ ] Browser DevTools → Application → Manifest & Service Worker show installable PWA status with no errors.
- [ ] Cloudflare Billing / Plan page confirms **Free** plan with `₹0/month` spend.
