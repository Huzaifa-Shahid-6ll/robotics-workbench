# TASK-S14 — Rehearse lossless copy, restore and rollback

**Status:** Software rollback rehearsal passed with a disposable profile. Side-by-side native Windows validation remains open.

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

## Software rehearsal, 2026-12-06

```yaml
taskId: TASK-S14
requirements: [REQ-ARCH-01, REQ-ARCH-03, REQ-ARCH-05, REQ-UX-06]
changedFiles: [apps/companion/test/project-archive.test.ts, tasks/standalone/TASK-S14.md]
checks:
  - commandOrProcedure: Bundle apps/companion/test/project-archive.test.ts with esbuild for Node 24 as artifacts/standalone/s14-project-archive.test.cjs, then run node --test artifacts/standalone/s14-project-archive.test.cjs using Node 24.18.0.
    result: passed
    evidence: artifacts/standalone/s14-project-archive-20261206.log (11 passed). The original SQLite and source reopened unchanged, while a separate rollback archive restored the copied profile's new source and evidence alongside the original immutable artifact.
remainingGates:
  - Side-by-side packaged Windows launch and rollback using the current standalone and VS Code candidates.
limitations:
  - The test uses disposable ordinary files and real SQLite through the existing archive service. It does not launch either installed host or operate a device.
```
