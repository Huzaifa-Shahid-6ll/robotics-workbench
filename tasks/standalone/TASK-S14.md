# TASK-S14 — Rehearse lossless copy, restore and rollback

**Status:** Ready when dependencies pass. No standalone acceptance evidence yet.  
**Requirements:** `REQ-ARCH-01`, `REQ-ARCH-03`, `REQ-ARCH-05`, `REQ-UX-06`  
**Dependencies:** [S05](TASK-S05.md), [S06](TASK-S06.md)  
**Surfaces:** —

**Objective and user-visible outcome:** Rehearse lossless copy, restore and rollback.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [storage-and-migrations](../../docs/storage-and-migrations.md), [security-and-data-boundaries](../../docs/security-and-data-boundaries.md), [packaging-release-and-maintenance](../../docs/packaging-release-and-maintenance.md); [standalone design 18](../../Robotics-Standalone-Design-Pack/docs/18-operation-states-and-recovery.md), [standalone design 20](../../Robotics-Standalone-Design-Pack/docs/20-visual-qa-and-agent-handoff.md).

**Current implementation evidence:** `apps/companion/src/project-archive.ts`, `packages/persistence/src/index.ts` and `scripts/release/maintenance-drill.mjs` have backup/restore machinery.

**Scope, expected changes and exclusions:** Standalone data/profile mapping and migration fixture; reuse archive/persistence, with single schema owner. No in-place production migration or copying VS Code encrypted stores. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Quiesce/stage consistent SQLite + artifacts, verify schema/references/counts/hashes; open isolated copy, inject interruption, corrupt or missing artifact, duplicate ID, newer schema, low space and active recording. Exercise rollback after new writes with export of new evidence.

**Acceptance:** Old host still reads untouched original; stable IDs/evidence survive and no restored process, lease, approval, or effect is replayed.

**Verification (planned):** `npm test`; `npm run release:maintenance` using its documented fixture configuration; standalone restore/rollback drill on Windows with copied data and no device actions.

**Data preservation and rollback:** Activate only after successful validation; snapshot plus evidence export protects old and new writes. Do not assume backward schema compatibility.

**Completion record:** Pending. Record actual changed files, exact executed checks and evidence, remaining gates and limitations before changing status.
