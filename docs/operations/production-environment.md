# Production Environment Reference (`telosforge.in`)

This document describes every environment variable for the unified **single Next.js full-stack** FORGE application deployed at `https://telosforge.in`.

> **Security rules:**
> - Never commit `.env` or `.env.prod` (both are ignored via `.gitignore`).
> - Never prefix secrets with `NEXT_PUBLIC_`.
> - Never reuse development JWT secrets in production.
> - Keep `AI_ENABLED=false` and `AI_DEFAULT_PROVIDER=mock` until paid Gemini usage is explicitly approved.
> - Keep `chmod 600 .env.prod` on any server storing the file on disk.

---

## 1. Runtime Variables (`src/config/env.ts`)

| Variable | Required at Runtime | Source in `.env.prod` | Purpose | Production Input Required? |
| --- | --- | --- | --- | --- |
| `NODE_ENV` | Yes | `production` | Enables production runtime rules (`autoIndex: false`, enforces `COOKIE_SECURE=true`) | Ready |
| `APP_URL` | Yes | `https://telosforge.in` | Canonical HTTPS origin (server-side only; replaces legacy `CORS_ALLOWED_ORIGINS` & `NEXT_PUBLIC_APP_URL`) | Ready |
| `LOG_LEVEL` | No (default `info`) | `info` | Structured JSON logger verbosity | Ready |
| `TRUST_PROXY` | No (default `false`) | `true` | Signals deployment behind a TLS-terminating reverse proxy that overwrites `X-Forwarded-For` | Verify against actual proxy |
| `MONGODB_URI` | Yes | Preserved from `.env` | MongoDB replica set connection URI (required for ACID credit ledger transactions) | **Verify prod DB & least-privilege user + Atlas quota** |
| `JWT_ACCESS_SECRET` | Yes (`>= 32` chars) | Generated (48 bytes / 96 hex chars) | Signs tenant access JWTs (`aud: forge:tenant`) | Ready (independent prod secret) |
| `JWT_REFRESH_SECRET` | Yes (`>= 32` chars) | Generated (48 bytes / 96 hex chars) | Signs tenant refresh JWTs | Ready (independent prod secret) |
| `JWT_ADMIN_ACCESS_SECRET` | Yes (`>= 32` chars) | Generated (48 bytes / 96 hex chars) | Signs super-admin access JWTs (`aud: forge:admin`; distinct from tenant) | Ready (independent prod secret) |
| `JWT_ADMIN_REFRESH_SECRET` | Yes (`>= 32` chars) | Generated (48 bytes / 96 hex chars) | Signs super-admin refresh JWTs (distinct from tenant) | Ready (independent prod secret) |
| `JWT_ACCESS_TTL_SECONDS` | No (default `900`) | `900` | Tenant access token TTL (15 min) | Ready |
| `JWT_REFRESH_TTL_SECONDS` | No (default `604800`) | `604800` | Tenant refresh token TTL (7 days) | Ready |
| `ADMIN_ACCESS_TTL_SECONDS` | No (default `600`) | `600` | Super-admin access token TTL (10 min) | Ready |
| `ADMIN_REFRESH_TTL_SECONDS` | No (default `86400`) | `86400` | Super-admin refresh token TTL (24 h) | Ready |
| `COOKIE_SECURE` | Yes (`true` in prod) | `true` | Sets `Secure` attribute on all auth cookies (`env.ts` rejects boot if `false` in prod) | Ready |
| `COOKIE_DOMAIN` | No (default empty) | Empty | Leave empty for host-only cookies strictly scoped to `telosforge.in` | Ready |
| `AI_ENABLED` | No (default `false`) | `false` | Hard kill-switch returning `503 AI_FEATURE_DISABLED` for all AI endpoints | Ready (keep `false`) |
| `AI_DEFAULT_PROVIDER` | No (default `mock`) | `mock` | Selects `MockAIProvider` vs `GeminiAIProvider` | Ready (keep `mock`) |
| `AI_REQUEST_TIMEOUT_MS` | No (default `60000`) | `60000` | Timeout guard for future live AI requests | Ready |
| `GEMINI_API_KEY` | Conditional | `REQUIRES_PROVIDER_CREDENTIAL` | Only required when `AI_ENABLED=true` and `AI_DEFAULT_PROVIDER=gemini` | Replace only when paid Gemini usage is explicitly approved |
| `GEMINI_KEY` | No (unused) | Preserved from `.env` | Preserved verbatim without renaming or exposing; **not read** by the app while `AI_ENABLED=false` | Keep untouched / remove only when explicitly approved |
| `GEMINI_MODEL_VISION` | No | `gemini-2.5-flash` | Future Gemini vision model identifier | Ready |
| `GEMINI_MODEL_IMAGE` | No | `gemini-2.5-flash-image` | Future Gemini image model identifier | Ready |
| `STORAGE_DRIVER` | No (default `local`) | `local` | File storage backend (`local` or `gridfs`) | Verify host supports persistent volume before keeping `local` |
| `STORAGE_LOCAL_ROOT` | Yes (when `local`) | `/var/lib/forge/storage` | Absolute path on mounted, backed-up persistent volume | **Confirm mount path exists & is backed up on target host** |
| `STORAGE_GRIDFS_BUCKET` | No | `forge_assets` | GridFS bucket name (only used if `STORAGE_DRIVER=gridfs` after Atlas capacity review) | Ready |
| `MAX_UPLOAD_BYTES` | No (default `10485760`) | `10485760` | 10 MB upload cap (match reverse proxy `client_max_body_size` to `12m`) | Ready |
| `MAX_IMAGE_PIXELS` | No (default `25000000`) | `25000000` | Sharp decompression-bomb guard | Ready |
| `RATE_LIMIT_TTL_MS` | No (default `60000`) | `60000` | Single-instance rate-limit window (ms) | Ready |
| `RATE_LIMIT_MAX` | No (default `100`) | `100` | Max requests per window per key per route | Tune during staging load test |

---

## 2. One-Time CLI Bootstrap Variables (`scripts/bootstrap-admin.ts`)

Do **not** leave these permanently in runtime environment variables. Pass them inline once when creating the initial super-admin:

```bash
ADMIN_BOOTSTRAP_EMAIL="admin@telosforge.in" \
ADMIN_BOOTSTRAP_PASSWORD="<strong-random-password>" \
ADMIN_BOOTSTRAP_NAME="Platform Admin" \
pnpm db:bootstrap-admin
```

---

## 3. Legacy Variables Intentionally Omitted from `.env.prod`

These existed in `.env` for the legacy 3-runtime stack (NestJS + FastAPI) and are **no longer read** by the unified single Next.js application:

| Legacy Variable | Why Omitted |
| --- | --- |
| `API_PORT` | No separate NestJS backend |
| `WEB_PORT` | Next.js uses standard `PORT` (default `3000`) |
| `API_PUBLIC_URL` | API is same-origin under `https://telosforge.in/api/v1` |
| `CORS_ALLOWED_ORIGINS` | Same-origin architecture requires no CORS allow-list |
| `IMAGE_PROCESSOR_URL` | Replaced by in-process Node.js `sharp` |
| `IMAGE_PROCESSOR_INTERNAL_TOKEN` | No loopback Python HTTP service |
| `IMAGE_PROCESSOR_TIMEOUT_MS` | No loopback Python HTTP service |
| `NEXT_PUBLIC_API_BASE_URL` | `src/lib/api-client.ts` is pinned to same-origin `'/api/v1'` |

## 4. Unused / Not Implemented Integrations

- **`NEXT_PUBLIC_APP_URL`**: Not referenced anywhere in the codebase (`APP_URL` is the single canonical origin).
- **Email / SMTP / Resend / SendGrid**: No email provider integration exists in FORGE yet; no mail environment variables are required.

---

## 5. Safe Secret Generation & Validation

Generate 4 distinct production JWT secrets locally (never paste secrets into chats or Git):

```bash
openssl rand -hex 32   # run 4 separate times for the 4 JWT_* variables
```

Run a non-leaking validation check (prints pass/fail & missing variable names only — never values):

```bash
pnpm exec tsx -e "
import dotenv from 'dotenv';
import { validateEnv } from './src/config/env';
const parsed = dotenv.parse(require('node:fs').readFileSync('.env.prod'));
validateEnv(parsed);
console.log('OK: .env.prod passed strict production validation');
"
```

---

## 6. First-Time Production Boot Order

1. Populate the 4 `JWT_*` secrets and `STORAGE_LOCAL_ROOT` in your host's secret store (or `.env.prod`).
2. Confirm `MONGODB_URI` targets your production DB and check Atlas storage quota/backups.
3. Run `pnpm db:sync-indexes` once (`autoIndex` is disabled when `NODE_ENV=production`).
4. Run `pnpm db:seed-categories` once.
5. Run `pnpm db:bootstrap-admin` once with inline bootstrap credentials.
6. Verify `GET https://telosforge.in/api/v1/health/live` and `GET https://telosforge.in/api/v1/health/ready` (`status: "ready"`, `aiProvider.enabled: false`).
