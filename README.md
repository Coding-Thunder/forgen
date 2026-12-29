# FORGE

Multi-tenant AI-powered visual commerce SaaS platform.

## Status
**Non-AI Core Complete & Hardened** (`AI_ENABLED=false`, `AI_DEFAULT_PROVIDER=mock`).
Zero external AI calls are made; `GEMINI_KEY` remains protected and unused.
Production hosting capabilities, automated off-host backups, and MongoDB Atlas tier/quota remain **unverified blockers** before live customer launch.

## Requirements
- Node.js 22 LTS (pinned via `.nvmrc` and `package.json` `engines`)
- pnpm 10+
- Python 3.12 (isolated venv in `services/image-processor/.venv`)
- MongoDB 8+ replica set (for ACID credit transactions & sessions)

## Scripts
- `pnpm build` — build all workspace packages (`@forge/shared`, `@forge/content`, `@forge/api`, `@forge/web`)
- `pnpm test` — run unit tests across workspace
- `pnpm --filter @forge/api test:integration` — run live HTTP + OpenCV + MongoDB `forge_test` replica-set integration suite (isolated ephemeral local `mongod`, never touches Atlas)
- `services/image-processor/.venv/bin/python -m pytest -c services/image-processor/pyproject.toml` — run Python OpenCV/Pillow/NumPy tests
- `pnpm audit --prod` — verify production dependencies (`0` known vulnerabilities)

## Docs
- [`docs/architecture.md`](./docs/architecture.md)
- [`docs/api-overview.md`](./docs/api-overview.md)
- [`docs/database-indexes.md`](./docs/database-indexes.md)
- [`docs/security-multi-tenancy.md`](./docs/security-multi-tenancy.md)
- [`docs/storage-capacity.md`](./docs/storage-capacity.md)
- [`docs/operations/deployment.md`](./docs/operations/deployment.md)
- [`docs/operations/backup-restore-rollback.md`](./docs/operations/backup-restore-rollback.md)
