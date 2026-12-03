# My Dairy — System Architecture & Security Design

## 1. Overview

**My Dairy** is a production-oriented dairy milk delivery, billing, and cash collection management system designed for a small local dairy business (20–50 customers, Morning and Evening delivery sessions, monthly billing, cash-only payments, `Asia/Kolkata` timezone, INR `₹` currency) operating at **₹0/month** infrastructure cost on Cloudflare's Free Tier.

### Architectural Principles
1. **Zero Paid Dependencies:** All hosting, database, build tooling, and runtime libraries operate within Cloudflare Free Tier limits and open-source MIT/Apache tooling.
2. **Strict Separation of Concerns:**
   - **Presentation (`apps/web`):** React 19 + Vite + TypeScript + Tailwind CSS + React Router + TanStack Query + PWA.
   - **API & Business Logic (`apps/api`):** Cloudflare Worker (TypeScript) structured as Router → Middleware/Validation → Service → Repository.
   - **Persistence (`db/migrations`):** Cloudflare D1 (SQLite) managed strictly through version-controlled SQL migrations.
3. **Server as Source of Truth:** Offline caching never stores sensitive customer, delivery, or payment data, and never fakes server persistence.
4. **Defense in Depth:** Security controls are designed into the request pipeline, cookie model, validation layer, and environment separation from Phase 1.

---

## 2. High-Level System Diagram

```text
+-------------------------------------------------------------------+
|  User Device (Mobile Phone / Desktop Browser / Installed PWA)     |
|  - React 19 + Vite + Tailwind CSS + React Router + TanStack Query |
|  - Service Worker: caches static app shell & /offline.html ONLY   |
|  - NEVER caches /api/* responses or sensitive data in localStorage|
+---------------------------------+---------------------------------+
                                  |
                                  | HTTPS REST JSON (/api/*)
                                  | (Local Dev: Vite Proxy -> :8787)
                                  v
+-------------------------------------------------------------------+
|  Cloudflare Pages (Static Frontend Hosting - Free Tier)           |
|  - Serves dist/ bundle + manifest.webmanifest + SPA _redirects    |
+-------------------------------------------------------------------+

+-------------------------------------------------------------------+
|  Cloudflare Workers (Backend API - Free Tier: 100k req/day)       |
|  1. CORS & Security Headers Middleware (strict Origin allowlist)  |
|  2. Request Validation (Zod schemas, strict body/query parsing)   |
|  3. Auth & CSRF Middleware (Phase 2)                              |
|  4. Route Handlers (/api/health, etc.)                            |
|  5. Service Layer (business rules, Asia/Kolkata date handling)    |
|  6. Repository Layer (parameterized SQL queries only)             |
|  7. Centralized Error Handler (safe error codes, no stack leaks)  |
+---------------------------------+---------------------------------+
                                  |
                                  | Wrangler D1 Binding (env.DB)
                                  v
+-------------------------------------------------------------------+
|  Cloudflare D1 (SQLite Edge Database - Free Tier: 5 GB / 5M reads)|
|  - Local Dev: .wrangler/state SQLite                              |
|  - Production: Remote D1 database (`my-dairy-db-production`)      |
|  - Schema managed solely via db/migrations/*.sql                  |
+-------------------------------------------------------------------+
```

---

## 3. Frontend Architecture (`apps/web`)

- **Framework & Build:** React + TypeScript + Vite + Tailwind CSS (`@tailwindcss/vite`).
- **Routing:** `react-router-dom` (`BrowserRouter`) with SPA fallback (`public/_redirects` for Cloudflare Pages: `/* /index.html 200`).
- **Server State:** `@tanstack/react-query` configured with conservative retry rules (never retrying 4xx client/validation/auth errors) and explicit error surfacing.
- **API Client (`src/lib/api-client.ts`):**
  - Centralizes `fetch` calls with `credentials: 'include'` (ready for Phase 2 HttpOnly session cookies).
  - Normalizes network failures, HTTP errors, and structured JSON error envelopes into a typed `ApiError` class.
  - Configured via `VITE_API_BASE_URL` (empty in local dev so Vite proxies `/api/*` to `http://127.0.0.1:8787`; set to the Worker URL in production).
- **UI & Design System:**
  - Dairy-inspired **green and white** palette with high contrast for outdoor/morning-sunlight mobile legibility.
  - Minimum `44px+` touch targets on navigation and primary controls for non-technical operators.
  - Dedicated `LoadingState`, `EmptyState`, `ErrorState`, and `StatusBadge` components.
- **Routes (Phase 1 Placeholders):**
  - `/` — Dashboard (includes live API & D1 health status indicator)
  - `/customers` — Customers
  - `/delivery/morning` — Morning Delivery
  - `/delivery/evening` — Evening Delivery
  - `/billing` — Monthly Billing
  - `/payments` — Cash Payments
  - `/reports` — Reports
  - `/settings` — Settings

---

## 4. Backend Architecture (`apps/api`)

- **Runtime:** Cloudflare Workers (`compatibility_date` pinned, `nodejs_compat` only if explicitly needed — Phase 1 uses standard Web APIs).
- **Layered Structure:**
  1. `src/index.ts`: Worker entrypoint delegating to `createApp()`.
  2. `src/app.ts`: Method/path routing, CORS & security headers, centralized `try/catch` error translation, and `404` JSON fallback.
  3. `src/config/env.ts`: Validates required bindings (`DB`) and parses environment variables (`APP_ENV`, `APP_TIMEZONE`, `CORS_ALLOWED_ORIGIN`).
  4. `src/middleware/validate.ts`: Zod-based parsing for JSON bodies, query params, and path params. Rejects unknown/malformed payloads with HTTP `400` and field-level details.
  5. `src/routes/health.ts`: `GET /api/health` endpoint verifying Worker liveness and D1 database connectivity (`SELECT 1 AS ok` + migration metadata count) without leaking hostnames, credentials, SQL queries, or stack traces.
  6. `src/services/`: Pure business orchestration layer.
  7. `src/repositories/`: Parameterized D1 `.prepare(...).bind(...)` queries only — string interpolation in SQL is strictly prohibited.
  8. `src/errors/api-error.ts`: Typed `AppError` hierarchy (`ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `RateLimitError`, `DatabaseError`).

---

## 5. Database Architecture (`db/migrations`)

- **Engine:** Cloudflare D1 (SQLite).
- **Migration Convention:**
  - All schema changes live in `db/migrations/NNNN_description.sql` (e.g., `0001_initial_foundation.sql`).
  - Applied via `wrangler d1 migrations apply DB --local` (local dev) and `wrangler d1 migrations apply DB --env production --remote` (production).
  - **No runtime `CREATE TABLE IF NOT EXISTS` in application code.**
- **Environment Isolation:**
  - Default/local `wrangler dev` uses an isolated local SQLite instance under `.wrangler/state`.
  - Production uses a separate `env.production` D1 database ID (`my-dairy-db-production`) and never shares state with local development.
- **Phase 1 Schema:**
  - `app_metadata`: Minimal non-sensitive system metadata table (`key`, `value`, `updated_at`) used to verify migration tracking and D1 read connectivity.
  - Business tables (`users`, `sessions`, `customers`, `deliveries`, `monthly_bills`, `cash_payments`, `audit_logs`) are intentionally deferred to Phase 2+.

---

## 6. Security & Authentication Architecture (Phase 2 Blueprint)

Phase 1 establishes the security boundaries and headers while deferring user accounts and login endpoints to Phase 2 so no insecure shortcuts are shipped.

### 6.1 User Roles & Authorization (RBAC)
- **Owner:** Full access to customer management, rate configuration, morning/evening deliveries, monthly bill generation/finalization, cash payment recording, reports, manager account management, and settings.
- **Manager:** Operational access to view customers, record/update morning & evening deliveries, and record cash payments (subject to audit logging). Restricted from destructive account deletion, global system resets, or role management.
- Every protected API route in Phase 2 will enforce `requireAuth` followed by `requireRole(['owner'] | ['owner', 'manager'])` inside the Worker middleware before hitting services.

### 6.2 Password Hashing
- Passwords will be hashed per-user with a cryptographically random 16-byte salt using Web Crypto PBKDF2-HMAC-SHA256 (`>= 100,000` iterations, or `Argon2id` if supported in Workers without exceeding the 10ms CPU free-tier limit — note: Workers free tier has a **10 ms CPU time limit per invocation**, so PBKDF2 iteration count must be benchmarked inside `workerd` to stay safely under 10 ms CPU while meeting OWASP minimums; alternatively PBKDF2-SHA256 at 100,000 iterations takes ~3–6ms in native BoringSSL WebCrypto).
- Password hashes are stored only in D1 (`password_hash`, `password_salt`, `hash_params`) and **never** returned in any API response or logged.

### 6.3 Server-Side Sessions & Cookies
- Sessions are stored server-side in a `sessions` table in D1 keyed by a SHA-256 hash of a 256-bit random session token (`crypto.getRandomValues(new Uint8Array(32))`). Storing only the token hash in D1 prevents session hijacking if a database backup is exposed.
- Issued to the browser as an `HttpOnly; Secure; Path=/` cookie:
  - If frontend and API share a parent site or Pages proxy: `SameSite=Lax`.
  - If frontend (`*.pages.dev`) calls Worker (`*.workers.dev`) cross-site: `SameSite=None; Secure; HttpOnly` paired with strict `Origin` + CSRF token validation.
- Absolute session lifetime (e.g., 12 hours or 7 days) + idle timeout + explicit server-side revocation on logout and password change.

### 6.4 CSRF Protection
For all state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) authenticated by cookies:
1. **Origin / Referer Check:** Verify `Origin` header exactly matches `CORS_ALLOWED_ORIGIN`. Reject missing or mismatched `Origin` with `403 Forbidden`.
2. **Fetch Metadata Check:** Reject cross-site requests (`Sec-Fetch-Site: cross-site` unless explicitly matching the configured Pages origin).
3. **Anti-CSRF Token:** Issue an HMAC-SHA256 CSRF token bound to the session ID (signed with `CSRF_SECRET`) returned on `/api/auth/me` or login, sent back by the frontend in an `X-CSRF-Token` custom header, and verified in constant time on the Worker.

### 6.5 Login Rate Limiting & Brute-Force Protection
- Per-IP + per-username sliding window rate limiting tracked in D1 (`auth_rate_limits` table) or Cloudflare's free Workers Rate Limiting binding (`rate_limits` if enabled) — e.g., max 5 failed login attempts per 15 minutes per account/IP, returning HTTP `429 Too Many Requests` with `Retry-After`.
- Generic `401 Invalid credentials` responses so login errors do not enumerate valid usernames.

### 6.6 Secrets Management
- **Local Development:** Stored in `apps/api/.dev.vars` (git-ignored).
- **Production:** Stored via `wrangler secret put <SECRET_NAME> --env production` (encrypted by Cloudflare, injected only at runtime via `env`).
- **Frontend:** Never receives secrets; `VITE_*` variables are treated as public build-time constants.

---

## 7. PWA & Offline Safety Architecture

- **Web App Manifest (`public/manifest.webmanifest`):** Defines `name: "My Dairy"`, `short_name: "My Dairy"`, `display: "standalone"`, `theme_color: "#15803d"`, `background_color: "#f8fafc"`, and `192x192` + `512x512` PNG icons.
- **Service Worker (`public/sw.js`):**
  - Precaches ONLY static shell assets (`/`, `/index.html`, `/offline.html`, `/manifest.webmanifest`, icons).
  - **Explicitly bypasses `/api/*` and all non-GET requests** (`POST`, `PUT`, `PATCH`, `DELETE`).
  - On navigation failure while offline, serves `/offline.html` with a clear message: *"You are offline. Changes cannot be saved to My Dairy until your internet connection returns."*
  - **No `localStorage` or Cache API persistence** for customers, deliveries, bills, or cash payments.

---

## 8. Free Tier Capacity Fit (20–50 Customers)

| Resource | Cloudflare Free Tier Limit | Expected My Dairy Usage (50 customers) |
| --- | --- | --- |
| Workers Requests | 100,000 / day | ~500 – 2,000 / day (< 2%) |
| Workers CPU Time | 10 ms / request | ~1 – 4 ms / request |
| D1 Row Reads | 5,000,000 / day | ~10,000 – 50,000 / day (< 1%) |
| D1 Row Writes | 100,000 / day | ~200 – 1,000 / day (< 1%) |
| D1 Storage | 5 GB (500 MB / DB) | < 20 MB after several years |
| Cloudflare Pages | 500 builds / month, unlimited static requests | ~10 – 30 builds / month |
