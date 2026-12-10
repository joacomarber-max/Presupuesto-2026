# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Identity Integrity**: Every dataset, rawChunk, and projectChunk must bear `ownerId == request.auth.uid` on creation, and `ownerId` is immutable on updates.
2. **Verified Users Only**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Self-Assigned Role Prevention**: Users registering at `/users/{userId}` can only set `role == 'analyst'` unless already an admin; users cannot escalate `role` on update.
4. **Master Gate Sync**: Subcollections `/datasets/{datasetId}/rawChunks/{chunkId}` and `/datasets/{datasetId}/projectChunks/{chunkId}` strictly verify parent `/datasets/{datasetId}` existence and ownership via `get()`.
5. **Bounded Arrays & Strings**: Every string has strict `.size()` bounds; `records` and `projects` arrays are strictly bounded `<= 500` items.
6. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`; `createdAt` is immutable on update.
7. **PII Isolation**: `/users/{userId}` restricts `get` to owner or admin and forbids non-admin `list`.
8. **Secure List Queries**: `allow list` on `/datasets`, `rawChunks`, and `projectChunks` validates `resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Create `/datasets/ds1` without `request.auth` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Create `/datasets/ds1` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Identity Spoofing**: User A creates `/datasets/ds1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Privilege Escalation on Profile Create**: User A creates `/users/userA` with `role: "admin"` -> `PERMISSION_DENIED`.
5. **Privilege Escalation on Profile Update**: User A updates `/users/userA` changing `role` to `"admin"` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection**: Create `/datasets/ds1` including extra ghost field `isApproved: true` -> `PERMISSION_DENIED`.
7. **Resource Poisoning (ID > 128 chars or invalid chars)**: Create `/datasets/../../evil` or 200-char ID -> `PERMISSION_DENIED`.
8. **Unbounded Array Attack**: Create `rawChunks/c0` with `records.size() > 500` -> `PERMISSION_DENIED`.
9. **Orphaned Subcollection Write**: Create `/datasets/nonexistent/rawChunks/c0` -> `PERMISSION_DENIED`.
10. **Cross-Tenant Subcollection Hijack**: User B creates `/datasets/userA_ds/rawChunks/c0` -> `PERMISSION_DENIED`.
11. **Terminal State / Immutable Field Tampering**: Update `/datasets/ds1` changing `createdAt` or `ownerId` -> `PERMISSION_DENIED`.
12. **Blanket List Scraping**: User B runs `list` on `/users` or `/datasets` without `ownerId == userB` -> `PERMISSION_DENIED`.
