# TASK-S13 — Recover interrupted work and expose setup state

**Status:** Ready when dependencies pass. No standalone acceptance evidence yet.  
**Requirements:** `REQ-ARCH-03`, `REQ-ARCH-05`, `REQ-UX-04`  
**Dependencies:** [S09](TASK-S09.md), [S10](TASK-S10.md), [S11](TASK-S11.md), [S12](TASK-S12.md)  
**Surfaces:** WB23–WB27

**Objective and user-visible outcome:** Recover interrupted work and expose setup state.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [journeys-states-and-recovery](../../docs/journeys-states-and-recovery.md), [personal-installation-and-troubleshooting](../../docs/personal-installation-and-troubleshooting.md), [accounts-subscriptions-and-api-routing](../../docs/accounts-subscriptions-and-api-routing.md); [standalone design 17](../../Robotics-Standalone-Design-Pack/docs/17-setup-settings-and-providers.md), [standalone design 18](../../Robotics-Standalone-Design-Pack/docs/18-operation-states-and-recovery.md).

**Current implementation evidence:** `apps/companion/src/recovery-service.ts`, `diagnostics-service.ts`, `apps/extension/src/recovery-controller.ts` and `scripts/recovery/` exist.

**Scope, expected changes and exclusions:** Standalone setup/settings/recovery views and command routing. No generic installer, cloud login requirement, silent repair or physical replay. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Surface tool path/version/auth versus capability, onboarding existing project, recovery actions for busy port/disk failure/restart/missing workers, and real stale/conflict provenance. Keep supported credential stores provider-owned.

**Acceptance:** Recovery selects valid action from real state; unknown uploads never retry automatically; redacted diagnostics contain no credentials.

**Verification (planned):** `npm test`; `node scripts/recovery/journeys.mjs` existing fixture reference; native restart/fault/settings and keyboard recovery tests.

**Data preservation and rollback:** Keep original preferences and artifacts, preserve pending/unknown receipts, generate only new scoped runtime secrets.

**Completion record:** Pending. Record actual changed files, exact executed checks and evidence, remaining gates and limitations before changing status.
