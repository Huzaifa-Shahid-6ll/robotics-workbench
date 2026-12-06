# TASK-S05 — Protect native document edits and review transactions

**Status:** The issue #21 document protection follow-up passed focused Windows fixtures. Packaged cleanup Undo, workspace switch and URI alias acceptance are pending on a candidate built from the follow-up.
**Requirements:** `REQ-ARCH-06`, `REQ-UX-03`  
**Dependencies:** [S04](TASK-S04.md)  
**Surfaces:** WB14/WB27

**Objective and user-visible outcome:** Protect native document edits and review transactions.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [vscode-integration-contract](../../docs/vscode-integration-contract.md), [project-format-and-firmware-preservation](../../docs/project-format-and-firmware-preservation.md), [component-and-interaction-contracts](../../docs/component-and-interaction-contracts.md); [standalone design 11](../../Robotics-Standalone-Design-Pack/docs/11-editor-and-arduino-tools.md), [standalone design 13](../../Robotics-Standalone-Design-Pack/docs/13-change-review-and-conflicts.md), [standalone design 18](../../Robotics-Standalone-Design-Pack/docs/18-operation-states-and-recovery.md).

**Current implementation evidence:** `apps/extension/src/source-policy.ts`, `task-review.ts`, `review-files.ts` and `wiring-controller.ts` guard writes, diff/revert and native undo.

**Scope, expected changes and exclusions:** Standalone document/diff adapter; existing `source-policy.ts`, `task-review.ts` and tests only if shared extraction is necessary. No direct writes over editor buffers. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation record:** D13, D15 and D45 own the editor, source and interaction boundaries. The overlay owns `standalone/host/robotics-documents.ts`, `robotics-document-save.ts`, the document protocol and backend, and the Arduino host binding. Staging and copied-sketch smoke checks live under `scripts/standalone/`. Verification covers native diff, save, undo and concurrent file changes, with scope and alias checks recorded separately.

**Implementation steps:** Bind versions, EOL, native edits/undo, saved-file identity and diff review. Test concurrent dirty user buffer + provider/external changes before and during save/revert, case/URI boundaries and workspace switches.

**Acceptance:** Both versions survive conflicts; staged proposed and already-applied edits have different actions; deliberate user edits undo cleanly.

**Verification (planned):** `npm test`; native host conflict journey using copied sketch; compare `scripts/ui/task11-conflict-native.mjs` procedure to new host.

**Data preservation and rollback:** Keep base/current/proposed material and per-file undo. Do not restore whole files over later edits.

**Issue #21 follow-up scope (2026-12-06):** D02, ADR-013, D15, D18, D20, D45 and D46 govern the `REQ-ARCH-06` and `REQ-UX-03` review boundary. Expected changes are limited to the document controller, guarded save, standalone document fixture tests, this task record, and the native smoke runner. Verify exact saved bytes and editor draft preservation through workspace transitions and URI aliasing in deterministic fixtures. Use a separate packaged Windows run for native Undo, workspace switch and alias acceptance.

**Execution record (2026-11-08, Windows x64):**

```yaml
taskId: TASK-S05
requirements: [REQ-ARCH-06, REQ-UX-03]
changedFiles: [standalone/README.md, standalone/host/arduino.patch, standalone/host/robotics-document-save.ts, standalone/host/robotics-documents.ts, standalone/host/robotics-widget.tsx, scripts/standalone/stage.mjs, scripts/standalone/launch.mjs, scripts/standalone/document-save.test.mjs, scripts/standalone/document-review-smoke.mjs, tasks/standalone/README.md, tasks/standalone/TASK-S05.md]
checks:
  - commandOrProcedure: node --test scripts/standalone/document-save.test.mjs
    result: passed
    evidence: artifacts/standalone/s05-save-test.log; four fixture checks of exact readback, same-size external changes, version changes, case aliases, and BOM/CRLF
  - commandOrProcedure: npm test
    result: failed
    evidence: artifacts/standalone/s05-npm-test.log; 432 passed, one historical PDF page-render assertion failed
  - commandOrProcedure: node --test --test-name-pattern "historical source/hash navigation" artifacts/tests/apps/companion/test/document-service.test.cjs with DOCUMENT_WORKER_PATH set to apps/extension/dist/documents-worker.cjs
    result: passed
    evidence: artifacts/standalone/s05-document-retry.log
  - commandOrProcedure: node --check scripts/standalone/document-review-smoke.mjs
    result: passed
    evidence: Node exited zero; syntax check only
  - commandOrProcedure: scripts/standalone/build.ps1 -Checkout G:/rwb-arduino-2310 -Tools G:/rwb-host-tools -SkipInstall
    result: passed
    evidence: artifacts/standalone/s05-build-retry.log; pinned TypeScript 5.8.2 and Electron development bundle completed
  - commandOrProcedure: node scripts/standalone/document-review-smoke.mjs 9299 artifacts/standalone/enabled-hIDCJI
    result: passed
    evidence: artifacts/standalone/s05-native-smoke-passed.log; native read-only diff, distinct proposal and observed-change actions, guarded Save, one-step Undo for the applied edit, external write during revert confirmation, and a dirty draft with a same-size external write before Save
  - commandOrProcedure: Undo the synthetic draft until the native source tab is clean, end review, and compare the resulting saved bytes to the original fixture.
    result: passed
    evidence: artifacts/standalone/s05-native-reconcile.log; guard released after the clean editor reconciled with retained disk bytes
remainingGates:
  - A provider write between the exact-byte preflight and native filesystem write still requires a shared backend commit boundary.
  - Native workspace-switch and URI-alias journeys remain unverified. The save guard's case-alias check ran in the fixture.
limitations:
  - Review is window-local, limited to one open UTF-8 file in the sketch root at a time, and provider proposal delivery is S09.
  - Version and byte checks are separate from filesystem atomicity. Fixture tests inject conflicts and do not establish that an uncoordinated late write survives.
```

### Packaged Windows evidence

Ran `node scripts/standalone/document-review-smoke.mjs 9330 artifacts/standalone/enabled-qPHFL1` after reloading the disposable fixture from its restored original bytes. The first candidate passed native read-only diff, competing-process refusal, guarded Ctrl+S and one-step undo, external write during revert confirmation, and preservation of the dirty draft plus a same-size external write. The final cleanup Undo timed out on this run with the draft still visible and the external bytes preserved on disk. The runner now waits for baseline capture before introducing the competing write. [Packaged run](../../artifacts/standalone/s05-native-packaged-smoke-final.log) · [Candidate](../../artifacts/standalone/s07-package-fDjIks/package-evidence.json)

## Coordinated Windows commit

The native editor still applies and undoes edits in Monaco. A reviewed full-content Save now sends the retained UTF-8 baseline and editor text to the versioned document backend. The backend restricts the request to a regular file in an ordinary local sketch root, refuses competing coordinated saves through a path-keyed Windows pipe, stages the replacement beside the file, checks the exact source bytes again and replaces the file. The renderer confirms exact readback and refreshes the native resource version. Untracked native saves follow the existing host path. S09 delivers provider changes as proposals for this editor boundary.

```yaml
taskId: TASK-S05
requirements: [REQ-ARCH-06, REQ-UX-03]
changedFiles: [standalone/host/robotics-document-commit.ts, standalone/host/robotics-document-protocol.ts, standalone/host/robotics-document-save.ts, standalone/host/robotics-documents.ts, standalone/host/arduino.patch, scripts/standalone/stage.mjs, scripts/standalone/document-commit.test.mjs, scripts/standalone/document-save.test.mjs, scripts/standalone/document-review-smoke.mjs, tasks/standalone/TASK-S05.md]
checks:
  - commandOrProcedure: node --test scripts/standalone/document-save.test.mjs scripts/standalone/document-commit.test.mjs
    result: passed
    evidence: artifacts/standalone/s05-coordinated-commit-tests.log; 10 passed on Windows x64. Real filesystem fixtures covered equal-size external changes during staging, exact UTF-8 BOM/CRLF, named streams, junction and hard-link refusal, and a competing process using a case alias. The renderer fixture covered workspace invalidation before dispatch and retained dirty content.
  - commandOrProcedure: node --check scripts/standalone/document-review-smoke.mjs
    result: passed
    evidence: Node exited zero; syntax check.
  - commandOrProcedure: Run node scripts/standalone/document-review-smoke.mjs 9330 artifacts/standalone/enabled-qPHFL1 on the packaged host.
    result: failed
    evidence: artifacts/standalone/s05-native-packaged-smoke-final.log records passing diff, competing save refusal, guarded save and Undo, and preservation of both the dirty draft and external bytes. The cleanup Undo timed out.
  - commandOrProcedure: Run node scripts/standalone/agent-live-smoke.mjs 9331 artifacts/standalone/enabled-yOqlXV opencode openai/gpt-6.1-sol --resume.
    result: passed
    evidence: artifacts/standalone/s09-native-opencode-resume.log records the real provider proposal, native diff, apply, save, Undo and retained task reload.
remainingGates:
  - Final cleanup Undo in the packaged dirty-draft conflict smoke.
  - Native workspace-switch and URI-alias journeys. The fixture checks cover workspace invalidation, case aliases, junctions and hard links; the corresponding native UI paths have not yet been exercised.
limitations:
  - The pipe coordinates participating commits. An arbitrary OS writer that ignores the pipe can race the final comparison and replace; the Windows external-write fixture verifies the earlier staging interval.
  - A terminated process releases the pipe automatically. If terminated before replacement, a same-directory temporary copy can remain for inspection; the canonical file remains at its previous bytes.
```

## Issue #21 follow-up (2026-12-06)

Review eligibility now checks the active workspace location as well as the root and current sketch. Theia can set a new location before publishing updated roots. A guarded save and its review use the same normalized local path to identify case, dot-segment and URI suffix aliases. Only the original editor URI can submit a reviewed save. Revert checks the workspace and editor again when confirmation returns. [Pinned workspace source](https://github.com/eclipse-theia/theia/blob/v1.57.0/packages/workspace/src/browser/workspace-service.ts) · [Pinned file provider](https://github.com/eclipse-theia/theia/blob/v1.57.0/packages/filesystem/src/node/disk-file-system-provider.ts)

The prior packaged run began cleanup Undo after an external reload. The revised smoke inserts one draft edit directly after a successful native save, checks keyboard focus on the exact source editor, and sends one Undo. It then verifies End review loads the externally saved text and that the external bytes survived. The revert confirmation case runs last and returns the disposable sketch to the original bytes. [Pinned editor model](https://github.com/eclipse-theia/theia/blob/v1.57.0/packages/monaco/src/browser/monaco-editor-model.ts)

```yaml
taskId: TASK-S05
requirements: [REQ-ARCH-06, REQ-UX-03]
changedFiles: [standalone/host/robotics-documents.ts, standalone/host/robotics-document-save.ts, scripts/standalone/document-save.test.mjs, scripts/standalone/document-review-smoke.mjs, tasks/standalone/TASK-S05.md]
checks:
  - commandOrProcedure: node --import $rwbS05Loader --test scripts/standalone/document-save.test.mjs scripts/standalone/document-commit.test.mjs
    result: passed
    evidence: artifacts/standalone/s05-document-protection-tests.log records 14 passing checks on Windows x64 and Node 24.18.0. The preload resolves only the existing esbuild dependency from the primary checkout. The renderer fixtures verify a location change before root events, a switch during revert confirmation, alias arrival during save preflight, draft retention and clean reconciliation. The backend fixtures use Windows filesystem writes, exact bytes and a competing process.
  - commandOrProcedure: node --check scripts/standalone/document-review-smoke.mjs
    result: passed
    evidence: Node 24.18.0 exited zero for syntax validation.
  - commandOrProcedure: python -S scripts/validate_pack.py
    result: passed
    evidence: 50 documents, 37 JSON files and 13 task packets validated. Documentation scope only.
  - commandOrProcedure: git diff --check
    result: passed
    evidence: Git exited zero for the scoped diff.
  - commandOrProcedure: node scripts/standalone/document-review-smoke.mjs <port> <enabled-fixture> --scope
    result: not-run
    evidence: The previous s07-package-fDjIks Windows candidate was inspected read-only. This follow-up needs a newly built candidate before a native run.
remainingGates:
  - Retain the fresh package receipt and a passing native smoke for single-step cleanup Undo, alias refusal and workspace switch.
  - If the candidate cannot create a distinct alias editor or switch within the current window, retain the attempted outcome and keep that native gate open.
limitations:
  - The fixture represents the model state after Undo. Native input focus and editor history require the packaged smoke.
  - The renderer groups lexical local URI aliases in one window. Filesystem identity checks belong to the coordinated Windows commit, and other processes still write independently.
```

### Packaged verification procedure

With Node 24.18.0, set `RWB_STANDALONE_REVIEW_FIXTURE=1`. From the checkout with the staged companion and updated candidate, use `node scripts/standalone/launch.mjs enabled "<candidate>/Robotics Workbench.exe" - "<fixture AVR data>" 9330`. Use a free loopback debug port and the fresh `enabled-*` directory printed by the launcher. Run `node scripts/standalone/document-review-smoke.mjs 9330 "<enabled-fixture>" --scope` from that checkout and retain its stdout with the package receipt.

- The base smoke verifies that one native Ctrl+Z removes only the synthetic draft, End review reconciles to the competing saved text, and the source bytes match the original fixture after the last test.
- `--scope` uses the pinned renderer's service registry to open a real second model for `Compileprobe.ino`. Expect reviewed Apply and the alias tab's Ctrl+S to be refused, with the alias draft and the canonical saved bytes intact. The script undoes only that draft before switching workspaces.
- With the proposal still staged, `--scope` uses the native workspace service to switch the same window to a second synthetic sketch. Expect an idle review, successful start/end on the second sketch, and no replay after returning. Compare both files byte-for-byte. The fresh second sketch remains inside the disposable profile for inspection.
