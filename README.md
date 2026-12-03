# My Dairy

**My Dairy** is a production-oriented dairy milk delivery, monthly billing, and cash collection web application built for a 20–50 customer dairy operation in India (`₹` INR, `Asia/Kolkata`, Morning & Evening sessions), hosted at **₹0/month** on Cloudflare's Free Tier.

> **Current Stage:** Phase 2 — Full Authentication & Core Dairy Operations (Owner/Manager PBKDF2 + HttpOnly session + CSRF auth, Customer management, Morning/Evening deliveries, Monthly ₹ billing, Cash-only payments, Reports, and Dairy/Team Settings).

---

## Tech Stack

- **Frontend (`apps/web`):** React 19, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query, Progressive Web App (PWA) → hosted on **Cloudflare Pages**
- **Backend (`apps/api`):** Cloudflare Workers, TypeScript, Zod validation, REST API → hosted on **Cloudflare Workers**
- **Database (`db/migrations`):** Cloudflare D1 (SQLite) with version-controlled SQL migrations

---

## Project Structure

```text
dairy/
├── apps/
│   ├── api/                 # Cloudflare Worker REST API + Vitest (@cloudflare/vitest-plugin)
│   └── web/                 # React + Vite + Tailwind + PWA frontend + Vitest
├── db/
│   └── migrations/          # Version-controlled D1 SQL migrations
├── docs/
│   ├── architecture.md      # Full-stack & Phase 2 security architecture
│   ├── deployment.md        # Cloudflare free-tier setup & deployment steps
│   └── backup-recovery.md   # D1 export, restore & Time Travel procedures
├── .env.example             # Environment variable template (no secrets)
└── package.json             # Monorepo workspace scripts
```

---

## Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Local Environment
Create `apps/api/.dev.vars` (git-ignored):
```ini
CORS_ALLOWED_ORIGIN=http://localhost:5173
CSRF_SECRET=change-this-in-local-dev-to-a-random-32-char-secret
```

### 3. Apply Local D1 Migrations
```bash
npm run db:migrate:local
```

### 4. Start the Worker API and Frontend
Run in two separate terminals from the project root:

```bash
# Terminal 1: Cloudflare Worker API (http://127.0.0.1:8787)
npm run dev:api

# Terminal 2: React + Vite Frontend (http://localhost:5173)
npm run dev:web
```

Open `http://localhost:5173` in your browser. The Dashboard queries `GET /api/health` (proxied to the Worker) and displays live Worker + D1 database connectivity.

---

## Validation & Testing

Run all TypeScript checks, unit/integration tests, and the frontend production build from the root directory:

```bash
npm run typecheck
npm run test
npm run build
```

Or run everything in one command:
```bash
npm run validate
```

---

## Documentation

- [Architecture & Security Design](docs/architecture.md)
- [Cloudflare Free-Tier Deployment Guide](docs/deployment.md)
- [Database Backup & Recovery](docs/backup-recovery.md)
