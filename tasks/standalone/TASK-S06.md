# TASK-S06 — Route native and agent hardware through one authority

**Status:** Managed standalone Verify, local USB upload and native monitor/plotter use the companion job and device coordinators. Managed and observation IPC fixtures passed. Native integration and physical acceptance are tracked separately below.
**Requirements:** `REQ-ARCH-01`, `REQ-ARCH-03`, `REQ-ARCH-04`, `REQ-HW-01`, `REQ-HW-02`, `REQ-HW-03`  
**Dependencies:** [S04](TASK-S04.md)  
**Surfaces:** WB05/WB08/WB10/WB11

**Objective and user-visible outcome:** Route native and agent hardware through one authority.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [arduino-toolchain-integration](../../docs/arduino-toolchain-integration.md), [device-discovery-and-upload](../../docs/device-discovery-and-upload.md), [jobs-and-process-supervision](../../docs/jobs-and-process-supervision.md), [serial-monitor-and-telemetry](../../docs/serial-monitor-and-telemetry.md); [standalone design 11](../../Robotics-Standalone-Design-Pack/docs/11-editor-and-arduino-tools.md), [standalone design 15](../../Robotics-Standalone-Design-Pack/docs/15-serial-and-experiments.md), [standalone design 18](../../Robotics-Standalone-Design-Pack/docs/18-operation-states-and-recovery.md).

**Current implementation evidence:** `apps/companion/src/hardware-service.ts` always builds a coordinator; testing overrides are not an authority seam. `packages/devices/src/index.ts` and Arduino/serial adapters implement existing extension paths.

**Scope, expected changes and exclusions:** Standalone backend hardware binding; `apps/companion/src/hardware-service.ts`, `project-service.ts`, `main.ts`, `packages/devices/`, `packages/adapters/{arduino,serial}/` only as needed. No dual CLI/port ownership or silent upload replay. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation record:** D08, D14, D18, D19, and D31–D33 own the authority, identity, protocol, and hardware contracts. The first safe slice spans the native status/backend overlay, the companion client/process and its hello schema, and an inherited-IPC smoke test. Verification covers mode negotiation, competing owner refusal, rejection before durable admission, and replay resistance across restart. Native hardware and fixture evidence are separate.

**Implementation steps:** Inventory all native entry points, choose one admission/backend and route native and agent operations through it before binding project. Propagate complete configuration and operation/artifact IDs. Observe native manual effects truthfully. Reuse one serial owner for monitor/send/plot/capture, tag transformed data if applicable, model busy/disconnect/reset/re-enumeration/unknown outcome and two-window contention.

**Acceptance:** Tests show one owner and one invocation, correct artifact/target reconciliation and no replay after crash. Native advanced controls remain accessible; unsupported admission is fail-closed for the affected robotics action.

**Verification (planned):** `npm test`; native two-window and agent/native contention; real authorized Uno upload/reset and serial reacquire; external busy port and unplug. Record digest, selected target and actual uploader receipt; fixture results separate.

**Data preservation and rollback:** Preserve VS Code authority mode. Switching host never resurrects approvals, leases, or queued operations; software rollback cannot restore firmware.

## Implemented boundary

The unbound standalone backend starts the companion with `--standalone-observation`, validates the matching hello and refuses project RPC before constructing services. Native Arduino controls stay on the pinned IDE path in that mode. An explicitly selected local manifest, app data directory, pinned CLI and CLI configuration select `--standalone-shared`. In that mode the companion reserves one owner for the Windows user across isolated launcher profiles. The ordinary VS Code launch retains its existing trusted project binding.

Managed Verify routes the native request to `project.prepareBuild` and `build.compile`, reports the terminal receipt and binds the native compiler diagnostics to their retained build. Managed Upload requires a one-time confirmation of the full SHA-256, board and current port, then rechecks the exact build and target before submitting `firmware.upload`. A lost acknowledgment is queried by its original request ID. A failed Verify clears the pending native upload selection. The CLI adapter receives an explicit configuration path and includes its content hash in the toolchain identity.

The native monitor/plotter websocket receives bytes from a bounded display subscriber of the existing `DeviceCoordinator`. Capture retains its own raw subscription on the same handle. Explicit sends record byte length, SHA-256, intent and a separate driver-reported completion or uncertainty. The coordinator waits for an active write and observed handle closure before the uploader starts. Native debugger, programmer/network upload, bootloader, firmware and certificate effects are gated in managed mode and remain accessible through an unbound Arduino window. Managed export publishes copies of registered artifacts in a unique Workbench-data folder and prints the location in Arduino Output. Unbound export uses the native sketch-local location.

The widget reads the pinned native board-list observer for detected address, protocol and candidate FQBNs. Candidates describe discovery, while the decorated FQBN in the native Verify result describes that attempt. Native discovery projection still needs integrated host verification.

## Pinned native entry points and gates

| Entry point | Pinned behavior and gate |
| --- | --- |
| Verify, Clean and Export | Managed Verify and Clean share Workbench compile admission and retained artifacts. Each managed compile uses a fresh build directory. Managed export publishes exact registered bytes from that build without changing the sketch. |
| Upload and programmer upload | Managed ordinary USB upload uses the confirmed immutable artifact and the pinned Uno recipe. Managed network/programmer effects fail closed before the native uploader fallback. |
| Serial Monitor and Plotter | The existing native websocket uses a companion byte subscriber in managed mode. Native UTF-8 decoding and line batching are display-only. Workbench capture shares the same 8N1 handle and records upload gaps separately. |
| Bootloader, debug, firmware and certificates | Managed mode refuses these advanced hardware routes. Unbound Arduino workflows remain available for S07 verification. |

## Completion record

```yaml
taskId: TASK-S06
requirements: [REQ-ARCH-01, REQ-ARCH-03, REQ-ARCH-04, REQ-HW-01, REQ-HW-02, REQ-HW-03]
changedFiles:
  - apps/companion/src/main.ts
  - apps/extension/src/companion-client.ts
  - contracts/companion-result.schema.json
  - packages/contracts/src/index.ts
  - scripts/standalone/companion.test.mjs
  - standalone/host/robotics-backend.ts
  - standalone/host/robotics-protocol.ts
  - standalone/host/robotics-widget.tsx
  - tasks/standalone/TASK-S06.md
checks:
  - commandOrProcedure: node --test scripts/standalone/companion.test.mjs
    result: passed
    evidence: 2 tests passed on Windows x64 Node 24.18.0. The fixture built private bundles and used real inherited IPC. A competing owner was refused, blocked requests created no project database or upload receipt, restart kept observation fenced, and the normal binding returned the manifest.
  - commandOrProcedure: Emit the S06 backend and protocol with pinned TypeScript 5.8.2, bundle the observation client and companion, launch the enabled host on loopback port 9300, open Robotics Workbench and verify the ready child command line.
    result: passed
    evidence: artifacts/standalone/s06-native-handshake.log; the native backend accepted the real child in observation mode and Windows confirmed the observation flag. This used the S05 frontend bundle with the S06 backend delta.
  - commandOrProcedure: node_modules/.bin/tsc.cmd --noEmit
    result: passed
    evidence: Repository TypeScript check exited 0. The separately built native host overlay is outside this check.
  - commandOrProcedure: Windows native two-window hardware contention and real Uno upload, reset, serial reacquisition, external port contention and unplug
    result: not-run
    evidence: Shared standalone hardware admission remains unbound. The IPC fixture neither opened a port nor ran an uploader.
remainingGates:
  - Integrated native host validation of the new discovery display
  - Shared native and agent admission for compile, upload, and serial effects, including every native bypass
  - Immutable upload artifact and target reconciliation, attributable uploader completion, and crash with no physical replay
  - Real two-window and explicitly authorized physical target checks
limitations:
  - The owner fixture covers competing companion processes under the same Windows profile. It does not establish exclusivity across independent Arduino IDE profiles or external programs.
  - A blocked request remains blocked after restart. Recovery of an interrupted physical upload requires separate evidence.
```

### Real Uno coordinator bench

Executed `node artifacts/task04-hardware-smoke.cjs --authorize-firmware-replacement --serial <dedicated Uno USB serial> --arduino G:/rwb-arduino-2310/arduino-ide-extension/src/node/resources/arduino-cli.exe` with the current companion bundle after Windows matched the reconnected Uno to the earlier authorized device. The run passed invalid-source refusal, exact-artifact upload, monitor release and resumed raw capture with an upload gap, and external port contention. This exercised the real coordinator and USB device through companion IPC. The managed native buttons, two-window flow, and physical unplug remain separate checks. [Bench result](../../artifacts/task04-live/c1cd11a6-882f-47b3-bcde-b36a61b2cb7e/result.json) · [Execution log](../../artifacts/standalone/s06-real-coordinator-uno.log)

The first managed package reached the board selector but hit the five-second companion startup deadline before admitting native Verify. The standalone hello now has a 15-second bound. Both Windows IPC tests passed again, and a direct probe with the packaged Node and companion reached `standalone-shared` Ready in 17.1 seconds including process launch. [Native attempt](../../artifacts/standalone/s06-native-hardware-smoke-retry.log) · [IPC rerun](../../artifacts/standalone/s06-ipc-timeout-retry.log) · [Packaged runtime probe](../../artifacts/standalone/s06-packaged-runtime-startup-probe.log)

The refreshed package passed actual native Verify and the exact-artifact native Upload to the dedicated Uno. The compiler and uploader matched the artifact SHA-256. Native Serial Monitor initially hit an early-read race while the port was still opening. The delayed-open protobuf fixture reproduces the same error before the fix and passes with polling and send gated on the open acknowledgment. [Native compile and upload receipts](../../artifacts/standalone/enabled-7yyUpz/hardware-smoke.json) · [Before fix](../../artifacts/standalone/s06-native-serial-delayed-open-before.log) · [After fix](../../artifacts/standalone/s06-native-serial-delayed-open.log)

The next native attempt reached the serial adapter and found its nested runtime dependencies missing from the unpacked package. The package now copies the companion runtime as a resource and loads the serial binding with the bundled Node executable before writing hashes. `node scripts/standalone/hardware-smoke.mjs 9332 artifacts/standalone/enabled-7yyUpz COM4 --monitor-only` passed on the runtime-complete package. Native Serial Monitor observed the flashed `s07:42` probe at 115200 baud, then the Uno echoed the sent byte. The monitor-only run reused the verified firmware already on the board. [Monitor result](../../artifacts/standalone/enabled-7yyUpz/hardware-monitor-smoke.json) · [Package hashes](../../artifacts/standalone/s07-package-cq9RQT/package-evidence.json)

The native `Serial Plotter` command opened a live chart and showed the `s07` series while the native monitor retained `s07:42`. [Plotter result](../../artifacts/standalone/s06-native-plotter-evidence.json) · [Execution log](../../artifacts/standalone/s06-native-plotter-retry.log)

Windows recorded the authorized Uno leaving COM4 at 00:50:40 and returning at 00:50:48 local time. The open native monitor refused serial send with `DEVICE_BUSY` pending reconciliation. After restarting the isolated Workbench, the same monitor-only smoke received `s07:42` and the Uno echoed a new byte. A read-only SQLite query found exactly one succeeded upload receipt (`3e325e07-a90f-4ea3-95cd-4312336c612f`), confirming no upload replay during recovery. [USB observation](../../artifacts/standalone/s06-native-uno-reconnect-observation.json) · [Restarted native monitor](../../artifacts/standalone/enabled-7yyUpz/hardware-monitor-after-reconnect.json)

With the restarted fixture holding managed authority, a second runtime-complete packaged host opened the Workbench widget under a separate fixture profile. The companion refused admission with `DEVICE_BUSY: Another Robotics Workbench window owns the companion.` The second window made no hardware request. [Packaged second-window log](../../artifacts/standalone/s06-native-owner-second.log)

## Open monitor reconnect follow-up

TASK-S06 / internal issue #22 follows D02, D08 ADR-013, D19, D32 and D33. The software scope covers the companion hardware discovery and serial session, the shared device coordinator, and the native serial stream.

The coordinator keeps an opted-in managed monitor or plotter subscribed when a known USB device disconnects. The old handle must close before it can reopen at the existing baud rate. While the display is open, companion polling runs one rediscovery pass at a time with a one-second minimum interval between passes. Recovery uses a fresh observation of the same device ID and USB serial number with matching VID/PID values when reported. The COM address may change. Replacement, duplicate identity, unconfirmed handle closure, and unknown upload outcomes prevent unattended reopening. Raw capture finalizes as partial evidence on disconnect. An explicit serial request refused during the gap keeps its original receipt, and monitoring recovery submits no write or upload.

A native view receives the gap even when another view prompted recovery. After that gap, changing baud requires reopening an explicitly selected port because the stream's initial COM address may have been reassigned. The pinned Arduino frontend keys its monitor selection by port and may reset the websocket on an address change. If the packaged remap check reproduces that reset, the managed frontend should preserve the already-bound monitor during passive board-list changes and require an explicit selection before starting a new session. That frontend and its staging patch are outside this change.

```yaml
taskId: TASK-S06
requirements: [REQ-ARCH-01, REQ-ARCH-03, REQ-ARCH-04, REQ-HW-01, REQ-HW-02, REQ-HW-03]
changedFiles:
  - apps/companion/src/hardware-service.ts
  - apps/companion/src/standalone-serial.ts
  - apps/companion/test/hardware-service.test.ts
  - packages/devices/src/index.ts
  - packages/devices/test/coordinator.test.ts
  - scripts/standalone/serial-native.test.mjs
  - standalone/host/robotics-serial.ts
  - tasks/standalone/TASK-S06.md
checks:
  - commandOrProcedure: npm test
    result: passed
    evidence: artifacts/s06-reconnect-test.log. The Node 24.18.0 suite includes delayed handle closure, close during reopen, remapped COM recovery, replacement and duplicate refusal, partial capture, and unchanged pre-existing upload history. Both mocked controller audits passed. A focused run of the companion hardware and reconciliation tests, device coordinator tests, and serial adapter tests is retained in artifacts/s06-reconnect-focused.log.
  - commandOrProcedure: npm run check
    result: passed
    evidence: artifacts/s06-reconnect-check.log. TypeScript, boundaries and requirement-evidence checks passed on Node 24.18.0.
  - commandOrProcedure: node --test scripts/standalone/serial-native.test.mjs scripts/standalone/companion.test.mjs
    result: passed
    evidence: artifacts/s06-reconnect-native-fixtures.log. Three tests passed with the pinned Arduino protobuf classes and an isolated google-protobuf 3.20.1 runtime. The stream fixture observed disconnect and recovery on the same session and refused reconfiguration through a stale COM address.
  - commandOrProcedure: Rebuild the Windows standalone package and observe an authorized Uno unplug and replug in the same open monitor, then send a new echo probe and compare the operation journal.
    result: not-run
    evidence: Internal issue #22 retains the prior packaged observation. It required restarting that host and retained one succeeded upload receipt.
remainingGates:
  - Packaged Windows monitor-only recovery on the authorized Uno without restarting the host, with fresh receive and echo and unchanged upload history.
limitations:
  - Synthetic transport and protobuf fixtures establish software behavior. They do not establish Windows USB re-enumeration or native frontend selection behavior.
```

## Managed authority execution record

```yaml
taskId: TASK-S06
requirements: [REQ-ARCH-01, REQ-ARCH-03, REQ-ARCH-04, REQ-HW-01, REQ-HW-02, REQ-HW-03]
changedFiles:
  - apps/companion/src/hardware-service.ts
  - apps/companion/src/main.ts
  - apps/companion/src/standalone-serial.ts
  - apps/companion/test/hardware-service.test.ts
  - apps/extension/src/companion-client.ts
  - contracts/companion-result.schema.json
  - docs/serial-monitor-and-telemetry.md
  - packages/adapters/arduino/src/index.ts
  - packages/adapters/arduino/test/arduino.test.ts
  - packages/adapters/serial/src/native.ts
  - packages/adapters/serial/test/serial.test.ts
  - packages/contracts/src/index.ts
  - packages/contracts/src/project.ts
  - packages/devices/src/index.ts
  - packages/devices/test/coordinator.test.ts
  - scripts/standalone/companion.test.mjs
  - scripts/standalone/launch.mjs
  - scripts/standalone/serial-native.test.mjs
  - scripts/standalone/stage.mjs
  - standalone/host/arduino-hardware.patch
  - standalone/host/robotics-backend.ts
  - standalone/host/robotics-hardware.ts
  - standalone/host/robotics-protocol.ts
  - standalone/host/robotics-serial.ts
  - tasks/standalone/TASK-S06.md
checks:
  - commandOrProcedure: node --test scripts/standalone/companion.test.mjs
    result: passed
    evidence: artifacts/standalone/s06-ipc.log covers malformed or unknown replies, unbound mode, native-only method scope, incomplete trusted binding refusal, managed owner refusal across separate fixture profiles, and restart without effect replay.
  - commandOrProcedure: Bundle the HardwareService, upload reconciliation, DeviceCoordinator, ArduinoAdapter and NativeSerialTransport test files with esbuild for Node 24, then run node --test on the five resulting bundles under artifacts/standalone/s06-fixture-build.
    result: passed
    evidence: artifacts/standalone/s06-deterministic.log covers synthetic one-handle display and capture, explicit send evidence, active write versus uploader lease, changed target and external busy failures, exact artifact, managed export, unknown close and no replay. The default VS Code transport stays read-only.
  - commandOrProcedure: Send HELLO 1, DESCRIBE and QUIT to the installed serial-monitor 0.15.0, then run node --test scripts/standalone/serial-native.test.mjs against the pinned Arduino message classes.
    result: passed
    evidence: artifacts/standalone/s06-serial-monitor-describe.log and artifacts/standalone/s06-native-serial-fixture.log cover actual default 9600 8N1 settings with DTR and RTS on, a native baud-only change, failed send preserving the stream, explicit send and closed state. No port opened during the descriptor probe.
  - commandOrProcedure: git -C G:/rwb-arduino-2310 apply --check <workbench-root>/standalone/host/arduino-hardware.patch
    result: passed
    evidence: Git exited zero against the pinned source checkout after the native approval and monitor patch was refreshed.
  - commandOrProcedure: Observe the authorized Uno disconnect and reconnect, restart the isolated packaged host, and run node scripts/standalone/hardware-smoke.mjs 9332 artifacts/standalone/enabled-7yyUpz COM4 --monitor-only.
    result: passed
    evidence: artifacts/standalone/s06-native-uno-reconnect-observation.json and artifacts/standalone/enabled-7yyUpz/hardware-monitor-after-reconnect.json show physical disconnect, reconnect and fresh native monitor receive and echo after restart.
  - commandOrProcedure: Open the Workbench widget in a second packaged managed host with a separate fixture profile while the first retains its managed connection.
    result: passed
    evidence: artifacts/standalone/s06-native-owner-second.log records explicit DEVICE_BUSY admission refusal before any second-window hardware request.
remainingGates:
  - The November 2026 package required a restart after physical disconnect. Physical verification of the open-monitor recovery follow-up remains pending.
  - Board families requiring a different upload recipe or transport and managed advanced effects need separate compatibility work. Their unbound native parity belongs to S07.
limitations:
  - Fixture tests simulate uploader and serial outcomes. They do not establish any physical behavior.
  - The owner lock covers managed Workbench companions for the same Windows account. Other applications can own a port. The operating system and coordinator surface that contention.
  - Managed upload only enables the validated Uno recipe. Monitor and plotter support local USB serial at an explicit baud, fixed 8N1 and DTR/RTS on.
  - The serial driver receipt records acceptance of the bytes by the local driver. Firmware acknowledgement and actuator behavior require separate observations.
```
