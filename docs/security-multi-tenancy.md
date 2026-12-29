# FORGE — Security & Multi-Tenancy Architecture

## Isolation Layers
1. **Authentication realm isolation**:
   - Tenant realm: `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`, audience `forge:tenant`, cookies `forge_access` / `forge_refresh`.
   - Admin realm: distinct `JWT_ADMIN_ACCESS_SECRET` / `JWT_ADMIN_REFRESH_SECRET` (validated unequal at startup), audience `forge:admin`, cookies `forge_admin_access` / `forge_admin_refresh`.
   - Tenant cookies/JWTs are cryptographically rejected by `AdminAuthGuard`.
2. **Backend tenant resolution (`TenantContextGuard`)**:
   - Never trusts a frontend-supplied `X-Tenant-Id` without confirming an `ACTIVE` MongoDB `Membership` row for the authenticated user and verifying tenant status is not `SUSPENDED`.
   - Tenant API keys are stored strictly as SHA-256 hashes (`fg_...`), returned once on creation, and scoped strictly to their owning tenant.
3. **Repository enforcement (`BaseTenantScopedRepository`)**:
   - Every read/write/update/delete/count requires a resolved `TenantContext`, unconditionally overwrites any caller-supplied `tenantId` in filters, and strips `tenantId` from mutation payloads.
4. **File upload & storage safety**:
   - Magic-byte MIME verification (`JPEG`, `PNG`, `WebP` only — rejects spoofed extensions/HTML/SVG).
   - Max byte limit (`MAX_UPLOAD_BYTES`) and Python `MAX_IMAGE_PIXELS` bomb protection.
   - UUID-based storage keys with `resolveSafeStoragePath` canonical prefix checks and `assertTenantStorageKey`.
5. **Credit & job integrity**:
   - Atomic MongoDB replica-set transactions for `reserve → settle` or `reserve → refund`.
   - Unique `{ tenantId, idempotencyKey }` prevents duplicate charges or double grants.
   - Immutable append-only `credit_transactions` and `audit_logs`.
6. **Secret hygiene & safe defaults**:
   - **`AI_ENABLED=false` (hard AI gate)**: all `AiGatewayService` calls and AI-dependent visualization jobs (`OBJECT_EDIT`, `FULL_REDESIGN`, or surface products without an uploaded asset) return HTTP `503` with `AI_FEATURE_DISABLED` without contacting any external provider or reserving credits.
   - `AI_DEFAULT_PROVIDER=mock` prevents accidental paid Gemini API calls even if `AI_ENABLED` is toggled on during testing.
   - `IMAGE_PROCESSOR_URL` is validated loopback-only (`127.0.0.1`, `localhost`, `::1`).
   - Structured JSON logger and `audit_logs` scrub sensitive keys and MongoDB URI credentials.
   - Centralized exception filter strips stack traces and internal errors from client responses.
   - Production dependency audit (`pnpm audit --prod`): **0 known vulnerabilities** (`mongoose 9.13.7` / `mongodb ~7.9`, `zod 4.6.7`, `postcss >=8.5.35`).
