# My Dairy — Production Environment & Security Configuration

This document lists every environment variable, Cloudflare Worker secret, CORS rule, and cookie policy used in production.

---

## 1. Frontend Build Variables (`apps/web`)

Frontend variables prefixed with `VITE_` are compiled into static browser JavaScript during `vite build`. **Never place database IDs, API tokens, or `CSRF_SECRET` in `VITE_*` variables.**

| Variable | Local Dev | Production (Cloudflare Pages) | Required? |
| :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | `""` (empty; Vite proxies `/api/*` to `http://127.0.0.1:8787`) | `https://my-dairy-api-production.<your-subdomain>.workers.dev` | **Yes in Production** |
| `VITE_APP_NAME` | `My Dairy` | `My Dairy` | Optional (defaults to `My Dairy`) |
| `VITE_APP_TIMEZONE` | `Asia/Kolkata` | `Asia/Kolkata` | Optional (defaults to `Asia/Kolkata`) |

> **Warning:** If `VITE_API_BASE_URL` is left empty in a Cloudflare Pages build, `/api/*` requests hit Pages' SPA `_redirects` rule and return HTML (`index.html`). The API client detects `text/html` responses and throws `MISCONFIGURED_API_URL`.

---

## 2. Backend Worker Variables (`apps/api/wrangler.jsonc`)

Non-sensitive runtime variables defined under `env.production.vars` in `apps/api/wrangler.jsonc`:

| Variable | Value | Purpose |
| :--- | :--- | :--- |
| `APP_NAME` | `My Dairy` | Application name returned by `/api/health` |
| `APP_ENV` | `production` | Enables strict production validation (requires 32+ char `CSRF_SECRET` and HTTPS `CORS_ALLOWED_ORIGIN`) |
| `APP_TIMEZONE` | `Asia/Kolkata` | Locks business dates and billing months to IST |

---

## 3. Backend Worker Secrets (`wrangler secret put --env production`)

Secrets are encrypted at rest by Cloudflare and never committed to GitHub or `wrangler.jsonc`:

| Secret Name | Example / Format | Validation Enforced by `parseAppConfig` |
| :--- | :--- | :--- |
| `CSRF_SECRET` | 64-char random hex (`openssl rand -hex 32`) | **Required in production; must be >= 32 characters** (throws `500 CONFIGURATION_ERROR` if missing/short) |
| `CORS_ALLOWED_ORIGIN` | `https://my-dairy.pages.dev` | **Required in production; must use `https://`, no trailing slash, wildcard `*` rejected** |

---

## 4. Security Controls Verified for Production

1. **Authentication Cookies ([auth.ts](./apps/api/src/middleware/auth.ts)):**
   - 256-bit random token; only its SHA-256 hash is stored in D1 `sessions`.
   - Over HTTPS (`https://*.workers.dev`), issued with `HttpOnly; Secure; SameSite=None; Path=/; Max-Age=43200` (12-hour TTL).
   - Over local HTTP (`http://127.0.0.1:8787`), issued with `HttpOnly; SameSite=Lax; Path=/`.
   - Note: Standard **Google Chrome on Android** allows `SameSite=None; Secure` cookies across `*.pages.dev` and `*.workers.dev`. Browsers with strict third-party cookie blocking (e.g., Incognito mode or iOS Safari with "Prevent Cross-Site Tracking") block cross-site cookies unless served from a same-site domain.
2. **CSRF & Origin Validation:**
   - All authenticated mutations (`POST`, `PATCH`, `PUT`, `DELETE`) verify both `Origin` against `CORS_ALLOWED_ORIGIN` (plus `Sec-Fetch-Site` check) AND HMAC-SHA256 `X-CSRF-Token` bound to the active `sessionId`.
   - `X-CSRF-Token` is held strictly in React/JS memory and cleared on sign-out (`localStorage` is never used).
3. **API & Static Security Headers:**
   - Worker API responses ([cors.ts](./apps/api/src/middleware/cors.ts)): `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`.
   - Pages static hosting ([_headers](./apps/web/public/_headers)): `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and `no-cache` for `/sw.js` and `/manifest.webmanifest`.
4. **PWA Service Worker ([sw.js](./apps/web/public/sw.js)):**
   - Caches only static shell icons, manifest, and `/offline.html`.
   - Explicitly bypasses all `/api/*` and non-GET requests; never caches customer, delivery, billing, or payment data.
5. **Rate Limiting & Safe Errors:**
   - Login throttled after 5 failed attempts per IP / IP+username and 10 per username within 15 minutes (`429` + `Retry-After`).
   - Production errors return generic codes/messages without stack traces or internal SQL details.
