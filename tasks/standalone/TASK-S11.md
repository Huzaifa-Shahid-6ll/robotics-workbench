# TASK-S11 — Capture and compare runs from the shared serial stream

**Status:** Ready when dependencies pass. No standalone acceptance evidence yet.  
**Requirements:** `REQ-PROD-04`, `REQ-HW-03`, `REQ-HW-07`, `REQ-HW-08`  
**Dependencies:** [S06](TASK-S06.md), [S08](TASK-S08.md)  
**Surfaces:** WB10/WB11/WB17–WB19

**Objective and user-visible outcome:** Capture and compare runs from the shared serial stream.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [serial-monitor-and-telemetry](../../docs/serial-monitor-and-telemetry.md), [experiments-and-run-comparison](../../docs/experiments-and-run-comparison.md), [hardware-testing-and-debugging](../../docs/hardware-testing-and-debugging.md); [standalone design 15](../../Robotics-Standalone-Design-Pack/docs/15-serial-and-experiments.md), [standalone design 18](../../Robotics-Standalone-Design-Pack/docs/18-operation-states-and-recovery.md).

**Current implementation evidence:** `apps/companion/src/telemetry-service.ts`, `telemetry-worker.ts`, `packages/application/src/experiments/`, `packages/webviews/src/telemetry.tsx` and retained replay fixture exist.

**Scope, expected changes and exclusions:** Standalone Test workspace; existing telemetry service/worker only at S06 data seam. No competing port handle, implicit resampling or fabricated physical verdicts. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Subscribe and record original bytes where exposed; label gaps and transformed streams. Link immutable runs to target/artifact/design, time bases and units; support bounded comparison/capture and chart alternatives.

**Acceptance:** Live capture and explicit gap survive view closure/restart; incompatible series refuse misleading comparison; replay reproduces derived results without changing raw data.

**Verification (planned):** `npm test`; `node scripts/ui/telemetry-qa.mjs` legacy reference; real serial capture/reconnect on selected fixture and disk-full/sustained replay software checks.

**Data preservation and rollback:** Keep raw recordings and checksums immutable; never regenerate measurements or silently overwrite old runs.

**Completion record:** Pending. Record actual changed files, exact executed checks and evidence, remaining gates and limitations before changing status.
