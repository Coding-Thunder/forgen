# FORGE — REST API Overview (`/api/v1`)

All successful responses follow `{ success: true, data, meta: { requestId, timestamp } }`.
All errors follow `{ success: false, error: { code, message, details? }, meta: { requestId, timestamp } }`.

## Public Endpoints
- `GET /health/live` — Liveness probe
- `GET /health/ready` — Readiness probe (DB, storage, AI provider, loopback image processor)
- `GET /public/tenants/:slug` — Non-sensitive showroom branding & enabled categories
- `GET /public/tenants/:slug/categories` — Global + tenant categories
- `GET /public/tenants/:slug/products` — Published (`ACTIVE`) products only
- `GET /public/tenants/:slug/assets/:assetId/content` — Active product asset stream
- `POST /public/tenants/:slug/rooms` — Customer room upload (`X-Customer-Session`)
- `GET /public/tenants/:slug/rooms/:roomId/content` — Session-verified room image stream
- `POST /public/tenants/:slug/leads` — Customer enquiry submission (validates tenant ownership of `roomId`/`productIds`)
- `POST /public/tenants/:slug/visualizations` — Enqueue async visualization job
- `GET /public/tenants/:slug/visualizations/jobs/:jobId` — Poll job status
- `GET /public/tenants/:slug/visualizations/:id` & `/content` & `/share` — Result metadata, image stream, expiring share token
- `GET /public/share/:token` & `/content` — Read-only shared visualization

## Tenant Auth & Workspace Endpoints (`TenantAuthGuard` + `TenantContextGuard` + `PermissionsGuard`)
- `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`
- `POST /tenants`, `GET /tenants/mine`, `GET /tenants/current`, `PATCH /tenants/current`
- `GET /roles`
- `GET /members`, `POST /members`, `PATCH /members/:memberId`
- `GET /api-keys`, `POST /api-keys`, `DELETE /api-keys/:keyId`
- `GET /audit-logs`
- `GET /categories`, `POST /categories`
- `GET /products`, `GET /products/:id`, `POST /products`, `PATCH /products/:id`, `DELETE /products/:id`, `POST /products/:id/assets`
- `GET /assets/:assetId/content`, `GET /rooms/:roomId/content`
- `GET /projects`, `POST /projects`, `PATCH /projects/:id`
- `GET /leads`, `PATCH /leads/:leadId/status`
- `GET /credits`

## Super-Admin Endpoints (`AdminAuthGuard` — rejects tenant JWTs/cookies)
- `POST /admin/auth/login`, `POST /admin/auth/refresh`, `POST /admin/auth/logout`, `GET /admin/auth/me`
- `GET /admin/overview`, `GET /admin/health`
- `GET /admin/tenants`, `PATCH /admin/tenants/:tenantId/status`, `POST /admin/tenants/:tenantId/credits/grant`
- `GET /admin/users` (omits `passwordHash`)
- `GET /admin/plans`, `POST /admin/plans`
- `GET /admin/ai-usage`
- `GET /admin/cms`, `PUT /admin/cms`
- `GET /admin/settings`, `PUT /admin/settings`
- `GET /admin/audit-logs`
