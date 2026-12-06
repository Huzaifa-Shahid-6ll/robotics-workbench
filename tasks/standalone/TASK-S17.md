# TASK-S17 — Decide pilot readiness and full-parity release separately

**Status:** The standalone personal pilot is unaccepted. Full-parity release remains blocked.
**Requirements:** `REQ-PROD-06`, `REQ-HW-08`, `REQ-UX-06`  
**Dependencies:** [S07](TASK-S07.md), [S14](TASK-S14.md), [S15](TASK-S15.md), [S16](TASK-S16.md)  
**Surfaces:** All

**Objective and user-visible outcome:** Decide pilot readiness and full-parity release separately.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [scope-and-release-boundaries](../../docs/scope-and-release-boundaries.md), [testing-and-requirement-traceability](../../docs/testing-and-requirement-traceability.md), [packaging-release-and-maintenance](../../docs/packaging-release-and-maintenance.md); [standalone design 2](../../Robotics-Standalone-Design-Pack/docs/02-screen-inventory-feature-coverage.md), [standalone design 4](../../Robotics-Standalone-Design-Pack/docs/04-end-to-end-journeys.md), [standalone design 20](../../Robotics-Standalone-Design-Pack/docs/20-visual-qa-and-agent-handoff.md).

**Current implementation evidence:** Existing `verification/task-11.json`, `verification/task-12.json`, `verification/traceability.json` and release scripts retain legacy evidence and open gates.

**Scope, expected changes and exclusions:** Standalone acceptance ledger, release instructions and recommendation; use task evidence and do not edit old test claims. No publishing or dropping unverified native capability. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Run clean packaged Windows workflows with U/F0/F1/VSIX baselines, provider/engineering/device matrix and rollback. Reconcile P01–P50, WB01–WB31, D04 G6 and D48, and record blocked/unperformed cases and mitigation before recommending cutover.

**Acceptance:** Every mandatory gate has evidence; personal pilot and full parity have separate verdicts. Missing hardware/account or privacy evidence remains explicitly scoped and prevents applicable claims.

**Verification (planned):** `npm run check`; `npm test`; `npm run test:host`; `npm run test:packaged` with its documented VSIX; repeat standalone package, accessibility, data and authorized hardware journeys; run `npm run release:check` only against applicable legacy records.

**Data preservation and rollback:** Keep fallback install and rollback procedure available; keep raw private evidence local and publish only sanitized summaries if later authorized.

Keep the VS Code extension as the fallback. The standalone package and the disposable rollback rehearsal have bounded evidence in [S07](TASK-S07.md), [S14](TASK-S14.md) and [S15](TASK-S15.md). Personal-pilot acceptance requires the current package to pass the primary journeys, isolation, rollback and accessibility checks. Full parity additionally requires the remaining native Arduino, provider, account, engineering and device evidence and the P01–P50 and WB01–WB31 dispositions.
