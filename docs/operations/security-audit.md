# FORGE — Security Audit Report

**Audit Date:** 2026-12-29
**Scope:** Unified single Next.js `15.5.31` full-stack app (`src/`), `.env.prod`, compiled client bundle (`.next-audit/static`), production dependencies (`pnpm audit --prod`), and isolated `forge_test` multi-tenant suites.

## 1. Multi-Tenant Isolation & IDOR Controls

| Test | Status | Evidence |
| --- | --- | --- |
| Tenant A cannot read/edit/delete Tenant B products | **PASS** | Integration suite 4 + E2E (Bob sees `0` Alice products) |
| Tenant A cannot read Tenant B projects | **PASS** | E2E isolation check (`Living Room Remodel` count `0`) |
| Tenant A cannot read Tenant B leads or notifications | **PASS** | Integration suite 6 + E2E (`Maya Buyer` count `0`) |
| Tenant A cannot read Tenant B room uploads or storage keys | **PASS** | Unit `LocalFsStorageProvider` test + integration suite 5 |
| Tenant A cannot read Tenant B visualizations | **PASS** | Integration suite 5 (scoped by tenant + customer session hash) |
| Tenant A cannot modify Tenant B credits | **PASS** | Credit mutations restricted to `requireAdminAuth` + tenant-scoped ledger queries |
| Tenant users cannot access super-admin endpoints | **PASS** | Integration suite 7 (`401`) + E2E unauth `/admin` |
| Suspended tenants blocked from protected routes | **PASS** | Integration suite 7 (`403` enforced) |
| Public routes expose only intended public fields | **PASS** | Public storefront returns active products/categories only; `/admin/users` strips `passwordHash` |
| Cross-tenant IDOR across arbitrary `X-Tenant-Id` header | **PASS** | `resolveTenantContext` verifies DB `Membership` record |

## 2. Application & Infrastructure Security Controls

| Control | Status | Evidence / Notes |
| --- | --- | --- |
| Password hashing | **PASS** | OWASP `scrypt` with random per-user salt & timing-safe compare (`tests/unit/core.test.ts`) |
| Log secret & URI redaction | **PASS** | Unit test verifies `mongodb+srv://[REDACTED]@...` |
| Safe path / path traversal prevention | **PASS** | Unit test verifies `../` rejected & tenant prefix enforced |
| Image magic-byte validation | **PASS** | Unit + integration tests block disguised SVG |
| Separate tenant/admin JWT secrets & audiences | **PASS** | `env.ts` rejects equal secrets; `.env.prod` has 4 unique 48-byte CSPRNG keys |
| Refresh token rotation & reuse detection | **PASS** | Integration suite 2 |
| Strict Zod DTO validation (`.strict()`) | **PASS** | Integration suite 2 |
| Client bundle secret leak scan | **PASS** | `104` static files scanned, `0` secret values or env names found |
| Production dependency audit (`pnpm audit --prod`) | **PASS** | `No known vulnerabilities found` |
| `TRUST_PROXY` gate on `X-Forwarded-For` | **PASS** | Fixed during this audit in `src/server/security/rate-limit.ts`; unit test verifies spoofed header ignored when `TRUST_PROXY=false` |
| Security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`) | **PASS** | Configured in `next.config.ts` |

## 3. Open Security Risks / Recommendations Before Public Launch

1. **Single-instance in-memory rate limiter** (`src/server/security/rate-limit.ts`): Resets on restart and does not coordinate across multiple instances. Add a shared store (MongoDB TTL bucket or Redis once justified) before horizontal scaling, and apply stricter limits to `/auth/*`, `/admin/auth/*`, and public upload/visualization routes.
2. **CSRF `Origin` header check**: Currently relies on `SameSite=Lax` HttpOnly cookies. Adding an explicit `Origin === APP_URL` check on cookie-authenticated mutating routes is recommended defense-in-depth.
3. **Anonymous upload quotas & retention**: Add per-session/per-tenant daily room-upload limits and scheduled cleanup of abandoned unlinked room photos to protect disk quota.
4. **TLS / HSTS at reverse proxy**: Must be configured and verified on `https://telosforge.in`.
5. **Least-privilege MongoDB Atlas user**: Confirm production `MONGODB_URI` cannot access unrelated databases.
