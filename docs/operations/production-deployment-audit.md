# FORGE — Production Deployment Audit (`telosforge.in`)

**Audit Date:** 2026-12-29
**Branch / Base Commit:** `migration/single-nextjs` (base `4ca1907`, includes uncommitted UI redesign, `TRUST_PROXY` rate-limit fix, `MockAIProvider` failure simulation, and `PIPELINE_TYPES` / mobile overflow fixes)
**Target Domain:** `https://telosforge.in`
**AI Status:** Disabled (`AI_ENABLED=false`, `AI_DEFAULT_PROVIDER=mock`)
**Overall Verdict:** **NOT YET CLEARED FOR PUBLIC LAUNCH** — application runtime, tests, security hygiene, and `.env.prod` are verified locally, but external hosting/infrastructure items remain **`BLOCKED`** pending target host verification.

Status key: **PASS** (actually tested), **FAIL** (tested and failed), **BLOCKED** (external dependency / unknown host / missing credentials), **NOT TESTED** (not yet verified).

---

## 1. Environment & Configuration Audit

| Check | Status | Evidence |
| --- | --- | --- |
| `.env.prod` created with `chmod 600` | **PASS** | `-rw-------`, `29` runtime variables |
| `.env.prod` excluded from Git | **PASS** | `git check-ignore -v .env.prod` → `.gitignore:3:.env.*` |
| Existing `.env` preserved unmodified | **PASS** | SHA-256 unchanged; `GEMINI_KEY` kept verbatim (not renamed) |
| All 4 app-owned JWT secrets newly generated (48-byte CSPRNG, unique, ≠ dev) | **PASS** | `validateEnv()` passed directly on `.env.prod`; 96-char hex verified |
| Zero `localhost` / `127.0.0.1` / `http://` URLs in `.env.prod` | **PASS** | Static audit confirmed `0` hits; `APP_URL=https://telosforge.in` |
| Zero secrets exposed via `NEXT_PUBLIC_*` | **PASS** | Static audit confirmed `0` `NEXT_PUBLIC_*` keys in `.env.prod` |
| Zero secrets or secret names in compiled client bundle | **PASS** | Scanned `104` files under `.next-audit/static`: `0` hits |
| Secure cookies (`COOKIE_SECURE=true`, host-only `COOKIE_DOMAIN=`) | **PASS** | Enforced by `src/config/env.ts` when `NODE_ENV=production` |
| Same-origin API policy (no CORS wildcards needed) | **PASS** | `src/lib/api-client.ts` pinned to `'/api/v1'` |
| `MONGODB_URI` points to verified production DB with least-privilege user | **BLOCKED** | Reused from `.env`; Atlas tier/free quota/user permissions unverified |
| `GEMINI_API_KEY` | **BLOCKED** | Marked `REQUIRES_PROVIDER_CREDENTIAL` intentionally; AI stays off |
| `STORAGE_LOCAL_ROOT=/var/lib/forge/storage` mounted & backed up | **BLOCKED** | Path set in `.env.prod`; target host mount unverified |

---

## 2. Build, Runtime & Code Verification

| Check | Status | Evidence |
| --- | --- | --- |
| Node.js 22 LTS pinned & tested | **PASS** | Tested under Node `v22.24.0` (`engines.node: ">=22 <23"`) |
| TypeScript strict typecheck (`pnpm typecheck`) | **PASS** | `0` errors |
| Production Next.js build (`NEXT_DIST_DIR=.next-audit pnpm build`) | **PASS** | `59/59` static pages + all dynamic pages & 71 `/api/v1` endpoints |
| Sharp native binary compatibility (local macOS arm64) | **PASS** | Unit pixel + `1x1` tests + live E2E composites passed |
| Sharp native binary compatibility (target Linux prod host) | **BLOCKED** | Target host OS/arch not yet provisioned |
| Dependency security audit (`pnpm audit --prod`) | **PASS** | `No known vulnerabilities found` |
| `@forge/content` unit tests | **PASS** | `3/3` passed |
| Core unit tests (`tests/unit/core.test.ts`) | **PASS** | `8/8` passed |
| Isolated `forge_test` integration tests (`pnpm test:integration`) | **PASS** | `7/7` passed |
| Playwright Chromium E2E (`pnpm test:e2e`) | **PASS** | `3/3` passed (`17.9s` cold audit run) |

---

## 3. Infrastructure & Hosting Readiness (Host-Agnostic)

| Requirement | Status | Notes / Action Required |
| --- | --- | --- |
| Persistent Node.js 22 runtime (`>= 2 vCPU`, `2–4 GB RAM`) | **BLOCKED** | Target host not yet selected/verified |
| MongoDB replica set (required for ACID transactions) | **BLOCKED** | Atlas RS exists, but prod DB tier/capacity (`~392 MB` headroom if shared M0) unverified |
| Persistent writable volume for `STORAGE_LOCAL_ROOT` | **BLOCKED** | Do not run `STORAGE_DRIVER=local` on ephemeral disk |
| Reverse proxy upload body limit (`>= 12 MB`) & HTTPS TLS | **BLOCKED** | Verify `client_max_body_size 12m` + HSTS + `X-Forwarded-For` overwrite |
| Request timeouts (`>= 30s` for large Sharp composites) | **BLOCKED** | Verify proxy/host timeout settings |
| Automated paired DB + file backups | **BLOCKED** | Schedule Atlas/encrypted `mongodump` + storage volume snapshots |
| Backup restore drill on non-prod DB | **NOT TESTED** | Must be executed before claiming backup readiness |
| External uptime monitoring (`/api/v1/health/ready`) | **NOT TESTED** | Wire external ping + disk/Atlas/5xx alerts |
| Concurrent load test (`10–25` simultaneous Sharp uploads) | **NOT TESTED** | Run against staging to size RAM/CPU and add semaphore if needed |
| Legacy ops runbooks (`deployment.md`, `backup-restore-rollback.md`, `.env.example`) | **NOT TESTED** | Still reference legacy 3-runtime stack; update after Stage F approval |
| Stage F cleanup (`apps/api`, `apps/web`, `services/image-processor`) | **BLOCKED** | Explicitly awaiting user approval; untouched |

---

## 4. Defects Fixed During This Audit

1. **`rate-limit.ts` proxy header spoofing fix**: Gated `X-Forwarded-For` / `X-Real-IP` parsing behind `TRUST_PROXY=true` (verified by unit test).
2. **`next.config.ts` isolated build dir**: Added `distDir: process.env.NEXT_DIST_DIR || '.next'` so audit production builds do not disrupt running dev servers.
3. **`MockAIProvider` deterministic failure simulation**: Added optional `{ simulateFailure?: boolean }` mode (verified by unit test).
4. **Storefront Generate button enum bug**: Fixed lowercase `'surface_composite'` comparison in `src/app/v/[tenantSlug]/page.tsx` to `PIPELINE_TYPES.SURFACE_COMPOSITE` (`'SURFACE_COMPOSITE'`).
5. **Storefront mobile overflow bug**: Added `min-w-0` to CSS grid children in `src/app/v/[tenantSlug]/page.tsx` so `390px` mobile passes zero-overflow assertion.
6. **Dashboard RSC/Client export fix**: Extracted `SHOWCASE_MATERIALS` to `src/components/studio/materials.ts`.

---

## 5. Sign-Off Summary

- **Application Code (Non-AI)**: **PASS** (all automated suites green, real defects caught and fixed).
- **Production Infrastructure & Hosting**: **BLOCKED** (requires target host confirmation, Atlas tier/backup verification, restore drill, and staging load test).
