# TASK-S03 — Connect one native widget to the external companion

**Status:** Complete for the development host and unbound companion.  
**Requirements:** `REQ-ARCH-02`, `REQ-ARCH-05`, `REQ-UX-01`  
**Dependencies:** [S02](TASK-S02.md)  
**Surfaces:** WB03/WB25

**Objective and user-visible outcome:** Connect one native widget to the external companion.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [internal-api-and-webview-protocol](../../docs/internal-api-and-webview-protocol.md), [jobs-and-process-supervision](../../docs/jobs-and-process-supervision.md), [security-and-data-boundaries](../../docs/security-and-data-boundaries.md); [standalone design 1](../../Robotics-Standalone-Design-Pack/docs/01-design-brief-reference-lock.md), [standalone design 5](../../Robotics-Standalone-Design-Pack/docs/05-design-tokens.md), [standalone design 8](../../Robotics-Standalone-Design-Pack/docs/08-layout-density-small-screens.md), [standalone design 10](../../Robotics-Standalone-Design-Pack/docs/10-desktop-interaction-accessibility.md), [standalone design 20](../../Robotics-Standalone-Design-Pack/docs/20-visual-qa-and-agent-handoff.md).

**Current implementation evidence:** `apps/extension/src/companion-client.ts` uses external JSON IPC; `scripts/build.mjs` stages Node 24 companion, workers, schemas and native dependencies. Existing TSX assumes VS Code and React 19.

**Scope, expected changes and exclusions:** New standalone host contribution and staging under `standalone/` and `scripts/standalone/`; inspect `apps/extension/src/companion-client.ts`, `apps/companion/src/main.ts` and upstream Arduino frontend/backend modules. No broad VSIX shim, data import or hardware RPC in the spike. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Classify existing host API calls and probe isolated VSIX compatibility without activating competing hardware. Register native command/widget using pinned React; scope semantic CSS. Own companion lifecycle in backend, validate hello, expose truthful failure and allow recovery without reopening the widget starting a new process. Verify disabled route.

**Acceptance:** Native command opens a real themed widget; renderer cannot choose executable paths or forward arbitrary RPC. Missing runtime/owner collision is visible; close/reopen preserves backend identity; application shutdown releases only its companion. Native IDE works disabled.

**Verification (planned):** `npm run build`; `node --test scripts/standalone/*.test.mjs` once added; launch F0/F1, run hello/missing-runtime/owner collision, inspect keyboard focus and both themes at 1366×768. No hardware required.

**Data preservation and rollback:** Use new profile and copy of fixture; keep global ownership exclusion and never terminate another owner's process.

**Execution record:** The [native overlay](../../standalone/host/) and [stager](../../scripts/standalone/stage.mjs) were added. `git apply --check` passed on the clean pinned checkout and staging ran successfully in a separate scratch worktree. The pinned TypeScript compiler passed `tsc -p G:/rwb-arduino-integration/arduino-ide-extension/tsconfig.json --noEmit` in that worktree using the pinned dependencies and upstream translations. Local log: `artifacts/standalone/native-typecheck-final.log`.

Running `--test scripts/standalone/companion.test.mjs` passed both tests under portable Node 18.17.1 and again under the pinned `electron.exe` with `ELECTRON_RUN_AS_NODE=1` (Electron 30.1.2, embedded Node 20.14.0). Both runs set `RWB_TEST_NODE24` to the external Node 24.18.0 executable. The client reused the instance on repeated start, refused project RPC and a competing owner, released ownership at shutdown, and rejected a missing executable. The status validator refused malformed replies.

```yaml
taskId: TASK-S03
requirements: [REQ-ARCH-02, REQ-ARCH-05, REQ-UX-01]
changedFiles: [standalone/host/arduino.patch, standalone/host/robotics-backend.ts, standalone/host/robotics-protocol.ts, standalone/host/robotics-widget.tsx, standalone/host/robotics-widget.css, scripts/standalone/stage.mjs, scripts/standalone/companion.test.mjs, tasks/standalone/TASK-S03.md]
checks:
  - commandOrProcedure: node scripts/standalone/stage.mjs G:/rwb-arduino-2310
    result: passed
    evidence: Native overlay applied to the pinned checkout after the clean build ran
  - commandOrProcedure: scripts/standalone/build.ps1 -Checkout G:/rwb-arduino-2310 -Tools G:/rwb-host-tools -SkipInstall
    result: passed
    evidence: artifacts/standalone/integration-build.log, Arduino TypeScript and native Theia development bundle
  - commandOrProcedure: Launch disabled and enabled profiles and open the registered native command
    result: passed
    evidence: artifacts/standalone/disabled-smoke.log and enabled-native-check.log, native Verify in both modes and only enabled companion reached Ready
  - commandOrProcedure: Close and reopen during native Clean Verify, switch both native themes, then Tab to Verify sketch
    result: passed
    evidence: artifacts/standalone/enabled-lifecycle-theme.log and enabled-light.png and enabled-dark.png; same PID, no horizontal overflow and visible keyboard focus at 1366 x 719 content
  - commandOrProcedure: Interrupt the owned companion, reconnect, close desktop, and check the replacement PID
    result: passed
    evidence: artifacts/standalone/enabled-reconnect.log and enabled-shutdown.log
  - commandOrProcedure: Run a competing companion in the same fixture profile, open the native view, release ownership and retry
    result: passed
    evidence: artifacts/standalone/owner-collision-final.log and owner-collision-launch.log, actual DEVICE_BUSY and visible recovery
  - commandOrProcedure: Run companion.test.mjs under portable Node and pinned Electron's embedded Node
    result: passed
    evidence: Two passing cases per runtime, with external Node 24.18.0 and real IPC; malformed reply and missing executable checks
remainingGates: []
limitations:
  - The missing executable path was exercised at the IPC client boundary. The desktop error presentation used a real ownership collision.
  - Project and hardware RPC remain outside this companion connection. Broader accessibility, scaling and screen reader checks are in S16.
```
