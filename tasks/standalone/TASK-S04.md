# TASK-S04 — Open, edit and verify a sketch in the native host

**Status:** Complete for the development workflow.  
**Requirements:** `REQ-PROD-01`, `REQ-ARCH-06`, `REQ-HW-01`, `REQ-UX-04`  
**Dependencies:** [S03](TASK-S03.md)  
**Surfaces:** WB01–WB05

**Objective and user-visible outcome:** Open, edit and verify a sketch in the native host.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [project-format-and-firmware-preservation](../../docs/project-format-and-firmware-preservation.md), [arduino-toolchain-integration](../../docs/arduino-toolchain-integration.md), [vscode-integration-contract](../../docs/vscode-integration-contract.md); [standalone design 11](../../Robotics-Standalone-Design-Pack/docs/11-editor-and-arduino-tools.md), [standalone design 18](../../Robotics-Standalone-Design-Pack/docs/18-operation-states-and-recovery.md), [standalone design 20](../../Robotics-Standalone-Design-Pack/docs/20-visual-qa-and-agent-handoff.md).

**Current implementation evidence:** `apps/extension/src/source-policy.ts` and `task-review.ts` protect versioned edits; `language-service.ts` launches the VS Code-specific server. Existing compile fixture is `packages/test-fixtures/compatibility/CompileProbe/`.

**Scope, expected changes and exclusions:** Standalone contribution owns its native read-side bindings and compile observation. Inspect upstream sketch, editor, board configuration and verify contributions. Exclude provider writes, alternate CLI, uploads and serial capture. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Open copied existing sketch with native editor; observe sketch and FQBN/port, retain native options and language authority. Save an edit, run native Verify on valid and deliberately invalid fixture, link real result and diagnostics to observed sketch/target in widget, test close/reopen and stale-state handling. Never claim artifact provenance when unavailable.

**Acceptance:** Native save/undo works without sketch conversion; success and compiler error are reproducible and visible with correct target, and widget lifecycle neither cancels nor duplicates Verify. No second language server or raw companion hardware calls.

**Verification (planned):** `npm test`; manual F1 sketch open/edit/save/undo, native Verify valid/invalid, inspect Problems and widget, then close/reopen mid-operation. `python scripts/compatibility/compile-probe.py --cli <absolute-path>` is supplementary CLI evidence only. Port selection only if safely available; no upload required here.

**Data preservation and rollback:** Copy fixture into disposable sketchbook. Observe native behavior without installing packages over the user’s Arduino state. Fall back to F0 for normal editing.

**Execution record (2026-11-07, Windows x64):**

```yaml
taskId: TASK-S04
requirements: [REQ-PROD-01, REQ-ARCH-06, REQ-HW-01, REQ-UX-04]
changedFiles: [standalone/host/arduino.patch, standalone/host/robotics-widget.tsx, tasks/standalone/TASK-S04.md]
checks:
  - commandOrProcedure: Launch the enabled development app and select Arduino Uno in the native board picker
    result: passed
    evidence: artifacts/standalone/enabled-launch.log and enabled-native-check.log
  - commandOrProcedure: Verify via widget, insert x in the native editor, Ctrl+S, Verify, Ctrl+Z, Ctrl+S, then Verify again
    result: passed
    evidence: "artifacts/standalone/enabled-edit-verify.log: native diagnostic at CompileProbe.ino:4:1 ('x' does not name a type), failed status, exact file contents restored and successful Verify"
  - commandOrProcedure: Close the widget through the native shell during Clean Verify and reopen using the registered command
    result: passed
    evidence: artifacts/standalone/enabled-lifecycle-theme.log, completed Verify and same companion PID
  - commandOrProcedure: python scripts/compatibility/compile-probe.py --cli "C:/Program Files/Arduino IDE/resources/app/lib/backend/resources/arduino-cli.exe"
    result: passed
    evidence: Separate CLI-only test with AVR 1.8.8 preserved fixture source; negative fixture in artifacts/standalone/negative-compile.log
  - commandOrProcedure: Select a confirmed physical port and upload
    result: not-run
    evidence: Arduino Uno selected with no port; owned-device checks are in S06
remainingGates: []
limitations:
  - A native Verify summary describes the last attempt. Persisted build and upload receipts and hardware authority are S06 work.
  - The standalone integration never launches a workbench language server. Advanced native language parity and concurrent provider edit conflicts are S07 and S05 work.
```
