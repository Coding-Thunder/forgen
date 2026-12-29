# FORGE — Super-Admin Lifecycle Test Report

**Audit Date:** 2026-12-29
**Test Environment:** Isolated local MongoDB 8.2.7 replica set (`forge_test`) + single Next.js `15.5.31` production build (`.next-audit`).

| # | Capability | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Super-admin login & logout | **PASS** | Integration suite 7 + E2E `/admin/login` (verified clean shell with no leaked sidebar / Sign out button) |
| 2 | Admin/tenant auth realm separation | **PASS** | Separate `JWT_ADMIN_*` secrets, audiences (`forge:admin` vs `forge:tenant`), cookie names; tenant session rejected `401` on `/api/v1/admin/overview` |
| 3 | Platform overview metrics | **PASS** | E2E `/admin` displays live counts and `READY` |
| 4 | List tenants | **PASS** | E2E `/admin/tenants` displays `Atelier Stone Co` |
| 5 | Create tenant from admin portal | **FAIL (Missing feature)** | `POST /api/v1/admin/tenants` is not implemented yet |
| 6 | Suspend & reactivate tenant | **PASS** | Integration suite 7 (`403` enforced on suspended tenant writes/reads, restored on activate) |
| 7 | List users (zero `passwordHash` leak) | **PASS** | Integration suite 7 verified no `passwordHash` key in response + E2E `/admin/users` |
| 8 | Edit user status / role from admin | **NOT TESTED / Not implemented** | Read-only user listing implemented |
| 9 | Plans creation & listing | **PASS** | Integration suite 7 + E2E `/admin/plans` (`E2E Starter`) |
| 10 | Plan editing / subscription assignment UI | **NOT TESTED / Not implemented** | Create & list only currently |
| 11 | Credit grants (ACID + idempotent) | **PASS** | Integration suite 7 (`+50` duplicate idempotencyKey kept balance strictly `50`) |
| 12 | AI provider status & health diagnostics | **PASS** | E2E `/admin/health` verifies `"enabled": false` and `"mode": "in_process_sharp"` |
| 13 | Dedicated `/admin/ai-usage` UI page | **FAIL (UI missing)** | Backend endpoint `GET /api/v1/admin/ai-usage` exists; no UI page linked in sidebar yet |
| 14 | CMS management (upsert & list) | **PASS** | Integration suite 7 + E2E `/admin/cms` |
| 15 | Platform settings (upsert & list) | **PASS** | Integration suite 7 + E2E `/admin/settings` |
| 16 | Audit logs | **PASS** | Integration suite 7 (`>= 4` admin entries) + E2E `/admin/audit-logs` (`admin.plan_created`) |
| 17 | Admin notifications inbox | **NOT TESTED / Not implemented** | Tenant notifications implemented; no separate admin notification UI |
| 18 | Backend permission enforcement | **PASS** | `requireAdminAuth` enforced server-side on every `/api/v1/admin/*` route handler |
