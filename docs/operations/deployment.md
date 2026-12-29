# Deployment Guide (Portable — No Vendor Lock-In)

> **Status:** Production hosting capabilities remain **unverified**. Review hosting specs before deploying. Do not add paid cloud infrastructure without approval (review at 5 recurring subscriptions).

## Runtime Topology
1. **Web (`apps/web`)**: Node.js 22 LTS — `pnpm --filter @forge/web build && pnpm --filter @forge/web start` (port `3000`).
2. **API (`apps/api`)**: Node.js 22 LTS — `pnpm --filter @forge/api build && node apps/api/dist/main.js` (port `4000`).
3. **Image Processor (`services/image-processor`)**: Python 3.12 + `.venv` — `uvicorn app.main:app --host 127.0.0.1 --port 8001`.
   - **CRITICAL:** Bind strictly to `127.0.0.1`. Never expose port `8001` through your reverse proxy or firewall.

## Pre-Launch Environment Checklist
- `NODE_ENV=production`
- `COOKIE_SECURE=true` (HTTPS required)
- `TRUST_PROXY=true` only when behind a trusted reverse proxy
- Strong distinct random secrets (>= 32 chars) for all 4 JWT secrets + `IMAGE_PROCESSOR_INTERNAL_TOKEN`
- Exact `CORS_ALLOWED_ORIGINS` (no wildcards)
- Confirm MongoDB Atlas tier & storage cap before enabling `STORAGE_DRIVER=gridfs`
- Keep `AI_DEFAULT_PROVIDER=mock` until Gemini billing & `GEMINI_API_KEY` are explicitly approved
- Run `node apps/api/dist/scripts/sync-indexes.js` once before accepting traffic (`autoIndex` is disabled in production)
- Run `node apps/api/dist/scripts/seed-categories.js` once to seed global categories
- Run `ADMIN_BOOTSTRAP_EMAIL=... ADMIN_BOOTSTRAP_PASSWORD=... node apps/api/dist/scripts/bootstrap-admin.js` once to create the first super-admin (never hardcode credentials)

## Reverse Proxy Rules
- Terminate TLS at the edge; enforce HSTS.
- Proxy `/` → `apps/web` (`:3000`) and `/api/v1` → `apps/api` (`:4000`).
- Block all external routes to `:8001`.
- Enforce upload body limit matching `MAX_UPLOAD_BYTES` (e.g., `client_max_body_size 12m`).
