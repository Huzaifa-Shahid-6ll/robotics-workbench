# TASK-S11 — Capture and compare runs from the shared serial stream

**Status:** The standalone Test panel and scoped capture are integrated. Packaged Windows acceptance is pending.

**Requirements:** `REQ-PROD-04`, `REQ-HW-03`, `REQ-HW-07`, `REQ-HW-08`  
**Dependencies:** [S06](TASK-S06.md), [S08](TASK-S08.md)  
**Surfaces:** WB10/WB11/WB17–WB19

**Objective and user-visible outcome:** Capture and compare runs from the shared serial stream.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [serial-monitor-and-telemetry](../../docs/serial-monitor-and-telemetry.md), [experiments-and-run-comparison](../../docs/experiments-and-run-comparison.md), [hardware-testing-and-debugging](../../docs/hardware-testing-and-debugging.md); [standalone design 15](../../Robotics-Standalone-Design-Pack/docs/15-serial-and-experiments.md), [standalone design 18](../../Robotics-Standalone-Design-Pack/docs/18-operation-states-and-recovery.md).

**Owners:** [D02](../../AGENTS.md), [D33](../../docs/serial-monitor-and-telemetry.md), [D39](../../docs/experiments-and-run-comparison.md), [D40](../../docs/hardware-testing-and-debugging.md), [D48](../../docs/testing-and-requirement-traceability.md) and [Standalone Design 15](../../Robotics-Standalone-Design-Pack/docs/15-serial-and-experiments.md).

**Scope, expected changes and exclusions:** Standalone Test workspace; existing telemetry service/worker only at S06 data seam. No competing port handle, implicit resampling or fabricated physical verdicts. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Subscribe and record original bytes where exposed; label gaps and transformed streams. Link immutable runs to target/artifact/design, time bases and units; support bounded comparison/capture and chart alternatives.

**Acceptance:** Live capture and explicit gap survive view closure/restart; incompatible series refuse misleading comparison; replay reproduces derived results without changing raw data.

**Verification (planned):** `npm test`; `node scripts/ui/telemetry-qa.mjs` legacy reference; real serial capture/reconnect on selected fixture and disk-full/sustained replay software checks.

**Data preservation and rollback:** Keep raw recordings and checksums immutable; never regenerate measurements or silently overwrite old runs.

## Software slice

The Test panel starts bounded capture through `serial.capture`, reads or stops it through the existing telemetry service, and drops its display polling when unmounted. The native monitor and capture subscribe through the same device coordinator. Loss of a capture or derivation admission reply triggers a receipt lookup using the original request ID. Capture records, raw pages, parsed references, configuration hashes, gap causes and unknown losses retain their canonical identities. Replay reads the exact retained derivation and selected host-receive interval. Experiments use the existing append-only run revisions and compare two explicit run revisions through the repository. Incompatible runs show configuration and warning details without comparison metrics. This panel leaves physical judgment unevaluated by capture, replay and comparison.

## Host integration

1. Stage `robotics-telemetry-protocol.ts` to `common` and `robotics-telemetry-backend.ts` to `node`. Stage `robotics-telemetry-panel.tsx`, `robotics-experiment-panel.tsx`, and `robotics-telemetry.css` to `browser`.
2. In the Arduino backend module call `bindRoboticsTelemetryBackend(bind, RoboticsBackend)` after registering the existing `RoboticsBackend` singleton.
3. Register a frontend `WebSocketConnectionProvider.createProxy<RoboticsTelemetryService>(container, roboticsTelemetryPath)` for the `RoboticsTelemetryService` token. Mount `<RoboticsTelemetryPanel sketchUri={sketch.uri} service={telemetry} />` inside the managed Test activity. Import `./robotics-telemetry.css`. Unmount the panel on activity exit to release its polling.
4. Verify the packaged `telemetry-worker.cjs` beside the companion JavaScript. The current package script already copies it there. Keep the Arduino monitor, plotter, and output commands available through their existing native paths.

The parent integration registered the Test activity and scoped RPC in the host. Capture passes the selected observation to the companion. The companion checks the requested revision and observation before admitting a job, and the serial coordinator checks the observation again before opening a handle. The observation field remains optional for existing callers.

The standalone replay increment presents one host-receive channel at a time with a bounded accessible table. Opening an existing derivation requires its ID. Chart controls, a derivation picker, time alignment modes, export, run parameter entry, and physical-evidence judgment remain outside this slice.

## Completion record

```yaml
taskId: TASK-S11
requirements: [REQ-PROD-04, REQ-HW-03, REQ-HW-07, REQ-HW-08]
changedFiles:
  - apps/companion/src/hardware-service.ts
  - apps/companion/test/hardware-service.test.ts
  - packages/contracts/src/project.ts
  - scripts/standalone/stage.mjs
  - standalone/host/arduino.patch
  - standalone/host/robotics-widget.tsx
  - standalone/host/robotics-telemetry-protocol.ts
  - standalone/host/robotics-telemetry-backend.ts
  - standalone/host/robotics-telemetry-panel.tsx
  - standalone/host/robotics-telemetry.css
  - standalone/host/robotics-experiment-panel.tsx
  - scripts/standalone/telemetry.test.mjs
  - tasks/standalone/TASK-S11.md
checks:
  - commandOrProcedure: '$env:RWB_TELEMETRY_BROWSER_CHANNEL = "chrome"; node --test scripts/standalone/telemetry.test.mjs'
    result: passed
    evidence: Four Node 24.18.0 cases covering the actual React panel, shared simulated serial handle, restart replay, incompatible comparison, and invalid requests.
  - commandOrProcedure: 'node node_modules/typescript/bin/tsc --strict --noEmit --skipLibCheck --jsx react --target ES2022 --module NodeNext --moduleResolution NodeNext <staged declarations and four modules>'
    result: passed
    evidence: Isolated common, browser and node overlay layout with declaration shims for the pinned host boundary.
  - commandOrProcedure: 'node scripts/ui/telemetry-qa.mjs'
    result: passed
    evidence: 17 legacy checks against the isolated production-equivalent telemetry bundle with Chrome. Result in artifacts/standalone/telemetry-fixtures/legacy-ui-evidence/result.json.
  - commandOrProcedure: 'npm test'
    result: passed
    evidence: 450 tests and both controller audits on Node 24.18.0. See artifacts/standalone/telemetry-fixtures/npm-test-retry.log. The first attempt encountered an incomplete installation of the lockfile-pinned iconoir-react package.
  - commandOrProcedure: 'npm run check'
    result: passed
    evidence: TypeScript, 13 checks and requirement evidence validation. See artifacts/standalone/telemetry-fixtures/npm-check.log.
  - commandOrProcedure: 'git diff --cached --check'
    result: passed
    evidence: The staged implementation and task record passed Git whitespace validation.
  - commandOrProcedure: 'node --test scripts/standalone/telemetry.test.mjs'
    result: passed
    evidence: Parent reran the three service fixtures on Node 24.18.0 and ran the React lifecycle test in a second invocation with the Edge browser channel.
remainingGates:
  - Verify the staged Test panel, RPC and telemetry worker together in the new packaged host.
  - Verify sustained replay, disk-full handling and packaged keyboard, layout and lifecycle behavior.
  - Verify capture and reconnect on an explicitly authorized real device.
limitations:
  - The Node 24.18.0 fixture transport injects simulated bytes and disconnect. USB behavior requires native evidence.
```
