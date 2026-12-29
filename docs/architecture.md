# FORGE — Architecture Overview (Phase 2 Foundation)

## Monorepo Layout
- `packages/shared`: Shared constants, RBAC permission keys, error codes, response envelopes, `AIProvider` and `StorageProvider` contracts.
- `packages/content`: Centralized, type-safe static UI copy dictionaries across 10 namespaces (`customer`, `business`, `admin`, `auth`, `validation`, `notifications`, `errors`, `emptyStates`, `onboarding`, `common`).
- `apps/api`: NestJS modular monolith (`/api/v1`) with strict env validation, redacted structured JSON logging, centralized exception filter, response envelope, Mongoose connection + transaction helper, `StorageProvider` (`local` / `gridfs`), `AiGatewayModule` (`MockAIProvider` default, `GeminiAIProvider` gated), isolated `TENANT` / `ADMIN` auth foundation, and `/health/live` + `/health/ready`.
- `apps/web`: Next.js App Router frontend with reusable design-system components, centralized copy, landing shell (`/`), customer visualizer shell (`/v/[tenantSlug]`), business dashboard shell (`/dashboard`, `/auth/login`), and separately styled/authenticated admin portal (`/admin`, `/admin/login`).
- `services/image-processor`: Loopback-only internal FastAPI service using Python 3.12 + OpenCV (`opencv-python-headless`) + Pillow + NumPy.

## AI Safety Default
- `AI_DEFAULT_PROVIDER` defaults to `mock` in development.
- `GeminiAIProvider` throws `AI_PROVIDER_DISABLED` unless `AI_DEFAULT_PROVIDER=gemini` and `GEMINI_API_KEY` is explicitly provided.
- Live Gemini API calls are **not** enabled in Phase 2.

## Security Boundaries
- `TENANT` and `ADMIN` authentication use separate JWT signing secrets, audiences (`forge:tenant` vs `forge:admin`), and HttpOnly cookie names (`forge_access`/`forge_refresh` vs `forge_admin_access`/`forge_admin_refresh`).
- `IMAGE_PROCESSOR_URL` is restricted by env validation to loopback hosts (`127.0.0.1`, `localhost`, `::1`).
- Tenant isolation for storage keys is enforced via `assertTenantStorageKey` and `resolveSafeStoragePath`.
