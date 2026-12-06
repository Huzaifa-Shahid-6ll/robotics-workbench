# TASK-S10 — Edit components and wiring with stable identity

**Status:** Ready when dependencies pass. No standalone acceptance evidence yet.  
**Requirements:** `REQ-PROD-03`, `REQ-HW-04`, `REQ-ARCH-06`  
**Dependencies:** [S05](TASK-S05.md), [S08](TASK-S08.md)  
**Surfaces:** WB15/WB16

**Objective and user-visible outcome:** Edit components and wiring with stable identity.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [components-and-parts-catalog](../../docs/components-and-parts-catalog.md), [wiring-model-and-validation](../../docs/wiring-model-and-validation.md); [standalone design 14](../../Robotics-Standalone-Design-Pack/docs/14-components-and-wiring.md).

**Current implementation evidence:** `packages/application/src/wiring/`, `apps/companion/src/wiring-service.ts`, `packages/webviews/src/wiring.tsx` and `apps/extension/src/wiring-controller.ts` already separate model, service and host.

**Scope, expected changes and exclusions:** Standalone wiring/parts widget and host adapter; reuse these models and fixtures. No PCB editor or inference of physical wiring. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Bind structured parts, pin aliases/units, editable nets, validation, selection/context and keyboard table alternative; commit design and sketch edits through S05. Validate conflict and unknown metadata.

**Acceptance:** Pin aliases and IDs persist, duplicate resources surface, keyboard net editing works and no digital diagram marks physical observations passed.

**Verification (planned):** `npm test`; `node scripts/ui/wiring-qa.mjs` as legacy comparison when built; manual native wiring/reopen/conflict and keyboard task. Physical wire verification separate.

**Data preservation and rollback:** Preserve canonical design files, pin IDs and unsaved work; undo one transaction, retain prior revision.

**Completion record:** Pending. Record actual changed files, exact executed checks and evidence, remaining gates and limitations before changing status.
