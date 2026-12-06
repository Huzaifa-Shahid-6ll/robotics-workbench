# TASK-S10 — Edit components and wiring with stable identity

**Status:** The standalone wiring slice is integrated and passes pinned host staging. Packaged Windows acceptance is pending.

**Requirements:** `REQ-PROD-03`, `REQ-HW-04`, `REQ-ARCH-06`  
**Dependencies:** [S05](TASK-S05.md), [S08](TASK-S08.md)  
**Surfaces:** WB15/WB16

**Objective and user-visible outcome:** Edit components and wiring with stable identity.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [D14 identity and revisions](../../docs/domain-model-and-identifiers.md), [D34 component catalog](../../docs/components-and-parts-catalog.md), [D35 wiring model](../../docs/wiring-model-and-validation.md), [standalone design 14](../../Robotics-Standalone-Design-Pack/docs/14-components-and-wiring.md).

**Current implementation evidence:** `packages/application/src/wiring/`, `apps/companion/src/wiring-service.ts`, `packages/webviews/src/wiring.tsx` and `apps/extension/src/wiring-controller.ts` already separate model, service and host.

**Scope, expected changes and exclusions:** Standalone wiring/parts widget and host adapter; reuse these models and fixtures. No PCB editor or inference of physical wiring. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Bind structured parts, pin aliases/units, editable nets, validation, selection/context and keyboard table alternative; commit design and sketch edits through S05. Validate conflict and unknown metadata.

**Acceptance:** Pin aliases and IDs persist, duplicate resources surface, keyboard net editing works and no digital diagram marks physical observations passed.

**Verification (planned):** `npm test`; `node scripts/ui/wiring-qa.mjs` as legacy comparison when built; manual native wiring/reopen/conflict and keyboard task. Physical wire verification separate.

**Data preservation and rollback:** Preserve canonical design files, pin IDs and unsaved work; undo one transaction, retain prior revision.

## Software slice

The Hardware activity reads the saved component catalog, parts, pin aliases and nets from the companion's existing wiring service. The diagram shows saved intended connections with bounded pointer and keyboard pan and zoom. The diagram and connection table share selection. The component inspector shows exact definition versions, numeric facts with units and provenance, and missing facts. Physical observations retain their own scope, basis, result and freshness.

Standalone sends closed, versioned commands for a bound sketch. The backend checks its project, revision and exact manifest hash, then asks the companion for a design preview. The pane presents named endpoints, affected nets, rule outcomes and observation invalidation before an explicit commit. Native manifest editors, including lexical URI aliases, must be closed before commit. The backend retains the baseline and proposal, requests the S05 exact-byte commit, checks saved bytes and obtains the companion's acceptance receipt. Undo previews the inverse of the last accepted change against its exact resulting revision and file hash.

## Host integration

1. Stage `robotics-wiring-protocol.ts` into `common`, `robotics-wiring-backend.ts` into `node`, and `robotics-wiring-panel.tsx` with `robotics-wiring.css` into `browser`.
2. Register `bindRoboticsWiring(bind, commitDocument)` after the Robotics backend binding. Extend S05 `commitDocument` with a server-only optional managed root. For that branch, require the canonical bound root and its fixed ordinary `workbench.json` path. Use the existing named pipe, exact-byte comparison, staging, and replacement checks. The general S05 document RPC continues to pass only its original argument and admits sketch source extensions.
3. Bind the `RoboticsWiringService` frontend proxy at `roboticsWiringPath`. Import the staged stylesheet. Mount `RoboticsWiringPanel` in Hardware and keep it mounted when changing activities. Provide the proxy as `service`, activity visibility as `active`, live Monaco models through `openModels`, and the live sketch callback through `currentSketch`. The callback calls `wiringSketchUri` with the valid current sketch URI, current workspace resource, and workspace root resources. Use the current workspace rather than a cached root.
4. The existing `RoboticsBackend.projectBinding` and `requestProject` transport already carry the required companion calls. The pane uses `wiring.snapshot`, `component.inspect`, `wiring.plan`, `wiring.check`, `review.save`, and `wiring.accept`.

## Completion record

Verification runs use Node 24.18.0 through the process PATH. The focused fixture loads installed checkout dependencies through `NODE_PATH` when working in a thin worktree.

```yaml
taskId: TASK-S10
requirements: [REQ-PROD-03, REQ-HW-04, REQ-ARCH-06]
changedFiles:
  - scripts/standalone/wiring.test.mjs
  - scripts/standalone/stage.mjs
  - standalone/host/arduino.patch
  - standalone/host/robotics-document-commit.ts
  - standalone/host/robotics-widget.tsx
  - standalone/host/robotics-wiring-backend.ts
  - standalone/host/robotics-wiring-panel.tsx
  - standalone/host/robotics-wiring-protocol.ts
  - standalone/host/robotics-wiring.css
  - tasks/standalone/TASK-S10.md
checks:
  - commandOrProcedure: node --test --test-timeout=120000 scripts/standalone/wiring.test.mjs
    result: passed
    evidence: Seven companion-backed fixture cases covered exact review, commit and undo, canonical aliases and duplicate allocation, scope and payload refusal, external-write preservation, lost acknowledgement, scoped facts, and a headless Edge keyboard edit and commit. The fixture uses the real WiringService and retained review store with an injected exact-byte writer.
  - commandOrProcedure: TypeScript no-emit check of the staged S10 modules targeting ES2017 with pinned host compiler options and declaration shims
    result: passed
    evidence: Validated the renderer, backend, and common RPC modules with the current RoboticsBackend interface.
  - commandOrProcedure: python -S scripts/validate_pack.py
    result: passed
    evidence: 50 documents, 37 JSON files and 13 task packets passed structure and link checks.
  - commandOrProcedure: git diff --cached --check
    result: passed
    evidence: Scoped index diff had no whitespace errors.
  - commandOrProcedure: node --test scripts/standalone/wiring.test.mjs scripts/standalone/document-commit.test.mjs
    result: passed
    evidence: Parent integration reran 14 fixtures on Windows, including headless Edge diagram navigation and keyboard review journeys and the managed manifest writer.
  - commandOrProcedure: node scripts/standalone/stage.mjs G:/rwb-native-stage-wiring-1206
    result: passed
    evidence: Both overlays applied at the pinned Arduino IDE revision with the Hardware panel and reviewed manifest writer registered.
  - commandOrProcedure: npm test and node scripts/ui/wiring-qa.mjs
    result: not-run
    evidence: Baseline suite and legacy browser comparison remain separate from the standalone focused fixture.
  - commandOrProcedure: Native Windows package wiring, reopen, keyboard and conflict smoke
    result: not-run
    evidence: Integrated staging passed. A current Windows executable is still required.
remainingGates:
  - Exercise the staged S05 write branch with a current Windows candidate, including native manifest aliases, workspace switching, external conflict and reopen.
  - Verify keyboard traversal, narrow layout, theme contrast, and retained selection in the integrated activity.
limitations:
  - The connection editor uses a table. Direct diagram connection gestures, graphical review overlays, layout editing, configurable inventory columns, pin-map remapping, and authoring physical observations remain open.
  - Definition selection uses the exact versioned catalog. Definitions that would break existing pin mappings require a separately reviewed migration. The planner also blocks edits with unresolved error-level rules.
  - The scoped wiring undo is an inverse transaction for the last accepted change in the current host process. Sketch editors use the separate S05 source-review flow.
```
