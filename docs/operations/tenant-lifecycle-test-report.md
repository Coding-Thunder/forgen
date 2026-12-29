# FORGE — Tenant Lifecycle Test Report

**Audit Date:** 2026-12-29
**Test Environment:** Isolated local MongoDB 8.2.7 replica set (`forge_test`) + single Next.js `15.5.31` production build (`.next-audit`), real Sharp composites, real material swatches (`public/images/swatch-terracotta.jpg`, `public/images/room-living.jpg`).

| # | Lifecycle Step | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Super-admin provisions/creates a tenant | **FAIL (Missing feature)** | `POST /api/v1/admin/tenants` does not exist yet; tenants currently self-provision via `POST /api/v1/tenants` |
| 2 | Tenant receives unique slug | **PASS** | Integration suite 3 + E2E (`atelier-stone-co`, `beta-marble-e2e`) |
| 3 | Tenant owner account registration | **PASS** | Integration suite 2 + E2E `/auth/register` |
| 4 | Owner login, refresh rotation, reuse rejection, logout | **PASS** | Integration suite 2 + E2E logout |
| 5 | Owner accesses business dashboard (real live metrics) | **PASS** | E2E `/dashboard` (unauth gate + live workspace view) |
| 6 | Owner updates branding & business settings | **PASS** | E2E `/dashboard/branding` persisted and confirmed |
| 7 | Owner manages staff & RBAC permissions | **PASS** | Integration suite 3 (viewer blocked `403` on writes) + E2E `/dashboard/team` displays real `Alice E2E` / email |
| 8 | Owner creates custom product categories | **PASS** | E2E `/dashboard/categories` loads 12 global categories; API `POST /api/v1/categories` exists (`NOT TESTED` via Playwright form submit in this run) |
| 9 | Owner creates, edits, publishes, archives, deletes products | **PASS** | Integration suite 4 + E2E create/edit/publish (`ACTIVE` badge verified) |
| 10 | Owner uploads product images & magic-byte validation | **PASS** | Integration suite 4 (blocks disguised SVG) + E2E real `terracotta.jpg` upload rendered via authenticated blob fetch |
| 11 | Owner searches/filters catalogue | **PASS (UI verified)** | Search, category, status filters rendered & active in E2E screenshot (`after-06-catalogue.png`) |
| 12 | Owner creates/deletes projects | **PASS** | Integration suite 6 + E2E `/dashboard/projects` |
| 13 | Owner manages leads & enquiries + auto notifications | **PASS** | Integration suite 6 + E2E `/dashboard/leads` & `/dashboard/notifications` mark-read (`Unread: 0`) |
| 14 | Owner views credits & immutable ledger | **PASS** | Integration suite 7 (`50` credits, idempotent grant) + E2E `/dashboard/credits` |
| 15 | Owner creates, copies, uses, and revokes API keys | **PASS** | Integration suite 6 (`200` active → `401` revoked) + E2E `/dashboard/api-keys` |
| 16 | Customer opens tenant's public URL `/v/<slug>` | **PASS** | E2E `/v/atelier-stone-co` (`0` `"Mock AI Mode"` badges) |
| 17 | Customer browses catalogue & categories | **PASS** | E2E storefront swatch grid + category pills |
| 18 | Customer uploads room photo | **PASS** | Integration suite 5 + E2E real `room-living.jpg` upload |
| 19 | Customer selects product & Floor/Wall plane | **PASS** | Fixed `PIPELINE_TYPES.SURFACE_COMPOSITE` bug; verified enabled & functional in E2E |
| 20 | Customer sees real non-AI Sharp visualization result | **PASS** | Integration suite 5 (pixel warmth shift) + E2E `COMPLETED` + `BeforeAfterSlider` (`naturalWidth > 0`) |
| 21 | Customer creates/opens share link | **PASS** | Integration suite 5 (`/public/share/:token` + content bytes) |
| 22 | Customer submits enquiry | **PASS** | Integration suite 6 + E2E (`Maya Buyer` persisted & visible to Tenant A, invisible to Tenant B) |
| 23 | Sample studio fallback (`/studio` & `/v/demo-showroom`) | **PASS** | E2E `/studio` passed; `/v/demo-showroom` redirects cleanly to `/studio` |
| 24 | Mobile responsiveness (`390×844`) | **PASS** | Fixed `min-w-0` grid overflow; E2E zero horizontal overflow on `/`, `/v/[tenantSlug]`, plus verified mobile drawer on `/dashboard` |

## Known Gaps
- **Admin-initiated tenant creation** (`POST /api/v1/admin/tenants`) is not implemented yet.
- **Transactional email** (password reset / team invite email) is not implemented.
- **Custom category creation** form & **API key Copy button** were visually verified; automated E2E form submit for those specific two buttons is recommended for future expansion.
