# FORGE — Database Indexing Strategy

Every tenant-owned collection leads compound indexes with `tenantId` to keep queries partition-friendly and prevent cross-tenant full-collection scans.

| Collection | Index | Type | Purpose |
| :--- | :--- | :--- | :--- |
| `users` | `{ email: 1 }` | Unique | Login lookup & uniqueness |
| `sessions` | `{ refreshTokenHash: 1 }` | Unique | Rotating refresh token lookup |
| `sessions` | `{ expiresAt: 1 }` | TTL (`expireAfterSeconds: 0`) | Auto-expire sessions |
| `sessions` | `{ userId: 1, scope: 1, revokedAt: 1 }` | Compound | Active session lookups |
| `tenants` | `{ slug: 1 }` | Unique | Public visualizer resolution |
| `roles` | `{ scope: 1, tenantId: 1, name: 1 }` | Unique | Tenant & platform role uniqueness |
| `memberships` | `{ tenantId: 1, userId: 1 }` | Unique | Membership enforcement & IDOR guard |
| `api_keys` | `{ keyHash: 1 }` | Unique | Hashed API key auth lookup |
| `api_keys` | `{ tenantId: 1, revokedAt: 1 }` | Compound | Tenant key listing |
| `categories` | `{ tenantId: 1, slug: 1 }` | Unique | Global (`null`) + tenant categories |
| `products` | `{ tenantId: 1, sku: 1 }` | Unique | Per-tenant SKU uniqueness |
| `products` | `{ tenantId: 1, status: 1, categoryId: 1, createdAt: -1 }` | Compound | Paginated catalogue & storefront filters |
| `product_assets` | `{ storageKey: 1 }` | Unique | Storage key integrity |
| `product_assets` | `{ tenantId: 1, productId: 1 }` | Compound | Product asset listing/cleanup |
| `rooms` | `{ storageKey: 1 }` | Unique | Storage key integrity |
| `rooms` | `{ tenantId: 1, createdAt: -1 }` | Compound | Tenant room feed |
| `projects` | `{ tenantId: 1, createdAt: -1 }` | Compound | Tenant projects list |
| `leads` | `{ tenantId: 1, status: 1, createdAt: -1 }` | Compound | Filtered lead inbox |
| `credit_accounts` | `{ tenantId: 1 }` | Unique | One credit balance per tenant |
| `credit_transactions` | `{ tenantId: 1, idempotencyKey: 1 }` | Unique | Double-charge prevention |
| `credit_transactions` | `{ tenantId: 1, createdAt: -1 }` | Compound | Tenant ledger history |
| `ai_jobs` | `{ tenantId: 1, idempotencyKey: 1 }` | Unique | Job deduplication |
| `ai_jobs` | `{ status: 1, nextRunAt: 1, lockExpiresAt: 1 }` | Compound | Queue claim & stale-lock recovery |
| `ai_jobs` | `{ tenantId: 1, status: 1 }` | Compound | Per-tenant concurrency check |
| `visualizations` | `{ jobId: 1 }` | Unique | 1:1 visualization-to-job guarantee |
| `visualizations` | `{ resultStorageKey: 1 }` | Unique | Storage key integrity |
| `visualizations` | `{ shareTokenHash: 1 }` | Index | Public share lookup |
| `visualizations` | `{ tenantId: 1, createdAt: -1 }` | Compound | History feed |
| `plans` | `{ code: 1 }` | Unique | Plan code lookup |
| `cms_entries` | `{ tenantId: 1, namespace: 1, key: 1, locale: 1 }` | Unique | Dynamic CMS overrides |
| `platform_settings` | `{ key: 1 }` | Unique | Settings lookup |
| `audit_logs` | `{ tenantId: 1, createdAt: -1 }` | Compound | Tenant audit log pagination |
| `audit_logs` | `{ scope: 1, createdAt: -1 }` | Compound | Platform audit log pagination |
| `notifications` | `{ tenantId: 1, readAt: 1, createdAt: -1 }` | Compound | Tenant unread count & activity feed |

**Production rule:** `autoIndex` is disabled when `NODE_ENV=production`. Sync indexes explicitly during controlled deployments:

```bash
node apps/api/dist/scripts/sync-indexes.js
```

Verify hot queries with `.explain("executionStats")` on staging before launch.
