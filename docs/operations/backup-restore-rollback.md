# Backup, Restore & Rollback Runbook

## Backups
Pair database and file storage snapshots at the same point in time:
1. **MongoDB**:
   - Use MongoDB Atlas automated snapshots (if enabled on your tier) **plus** scheduled encrypted `mongodump --uri="$MONGODB_URI" --archive=forge-YYYYMMDD.archive.gz --gzip` stored off-host.
   - Never commit or place backup archives inside the git repository.
2. **File Storage (`STORAGE_DRIVER=local`)**:
   - Sync `STORAGE_LOCAL_ROOT` with immutable/versioned backup snapshots alongside each MongoDB dump.
   - If `STORAGE_DRIVER=gridfs`, files are included in `mongodump` (watch cluster size & transfer limits).

## Restore Procedure (Test Quarterly on a Non-Prod DB First)
1. Stop `apps/api` (gracefully drains active requests).
2. Restore MongoDB to target database:
   `mongorestore --uri="$TARGET_URI" --archive=forge-YYYYMMDD.archive.gz --gzip --drop`
3. Restore matching `STORAGE_LOCAL_ROOT` snapshot (if `local`).
4. Verify `/api/v1/health/ready` returns `status: "ready"`.
5. Run read-only checks on tenant count, latest `audit_logs`, and `credit_transactions` checksum/totals.
6. Re-enable public traffic.

## Application Rollback Strategy
1. Keep the previous compiled build artifact / git tag ready.
2. Because schemas are additive and `credit_transactions` / `audit_logs` are immutable append-only, rollbacks are normally code-only:
   - Revert deployment tag/artifact.
   - Restart `apps/api`, `apps/web`, and `services/image-processor`.
   - Verify `/api/v1/health/live` and `/api/v1/health/ready`.
3. Never delete or rewrite `credit_transactions` or `audit_logs` during rollback.
