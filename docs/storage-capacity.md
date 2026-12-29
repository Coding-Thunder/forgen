# MongoDB Atlas Tier & Storage Capacity Notes

## Observed Cluster Facts (Phase 2 Inspection — No Secrets Exposed)
- MongoDB version: `8.0.40-patch-1d3ae863dea` (`enterprise` build module)
- Topology: 3-member replica set (`replSetGetStatus.ok = 1`, supports ACID transactions)
- Databases on cluster: `10`
- Combined used size across cluster: **`120 MB`**
- FORGE target database: `0` collections, `0 MB` used
- `serverStatus` command: **Denied** (`user is not allowed to do action [serverStatus] on [admin.]`) — typical of shared Atlas tiers (M0/M2/M5/Flex) or restricted database user roles.
- Exact Atlas billing tier name and hard storage cap (`fsTotalSize`) are **not exposed** over the MongoDB wire protocol; verify them directly in the MongoDB Atlas console.

## GridFS Capacity & Growth Warning
Do **not** store high volumes of customer room photos or generated visualizations in GridFS until the exact Atlas storage quota is confirmed:
- If the cluster is **M0 Free (512 MB shared across all databases)**, `120 MB` is already consumed — leaving at most **`~392 MB`** total. At ~2–4 MB per uploaded room photo + generated preview, roughly **100–180 rooms** would exhaust the cluster across all 10 databases.
- Even on a larger shared/Flex tier, storing large binary media in MongoDB increases backup size, memory pressure, and replication overhead.
- Phase 2 defaults `STORAGE_DRIVER=local` for development and keeps `GridFsStorageProvider` behind the `StorageProvider` abstraction so storage remains portable until production hosting and the 5-subscription capacity review occur.
