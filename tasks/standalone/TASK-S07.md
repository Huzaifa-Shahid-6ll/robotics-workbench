# TASK-S07 — Verify Arduino editing, packages and advanced native parity

**Status:** Pinned inventory, local Windows packaging and bounded stock and fork native checks are recorded. Full parity and advanced-device acceptance remain open.  
**Requirements:** `REQ-PROD-01`, `REQ-HW-01`, `REQ-HW-02`, `REQ-HW-08`  
**Dependencies:** [S04](TASK-S04.md), [S06](TASK-S06.md)  
**Surfaces:** WB01–WB11/WB25/WB29–WB31

**Objective and user-visible outcome:** Verify Arduino editing, packages and advanced native parity.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [arduino-toolchain-integration](../../docs/arduino-toolchain-integration.md), [device-discovery-and-upload](../../docs/device-discovery-and-upload.md), [hardware-testing-and-debugging](../../docs/hardware-testing-and-debugging.md); [standalone design 2](../../Robotics-Standalone-Design-Pack/docs/02-screen-inventory-feature-coverage.md), [standalone design 11](../../Robotics-Standalone-Design-Pack/docs/11-editor-and-arduino-tools.md), [standalone design 17](../../Robotics-Standalone-Design-Pack/docs/17-setup-settings-and-providers.md).

**Current implementation evidence:** Native upstream owns Arduino features; existing `packages/adapters/arduino/` and `scripts/hardware/` do not prove non-Uno parity.

**Scope, expected changes and exclusions:** New standalone parity ledger and host smoke fixtures; upstream menu/service adapters only for demonstrated regression. No forced account or bootloader work. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Inventory pinned commands/settings/plugins; classify preserve/wrap/modify/block. Compare upstream, disabled and enabled for multi-file editor, examples, versions/indexes, libraries, build/export, serial/plotter, preferences, network/programmer/bootloader/debug, firmware/certificates and Cloud/shared sketch workflows.

**Acceptance:** Each P01–P23 has actual native destination and per-scenario evidence or explicit gate. Uno does not pass other device classes. Rebranded OAuth/update assumptions are tested or marked blocked.

**Verification (planned):** `npm test`; Windows U/F0/F1 parity matrix. Run advanced effects only with suitable explicitly selected hardware; use authorized existing Cloud account or record block.

**Data preservation and rollback:** Test disposable sketchbooks, package roots, test devices and profiles; never overwrite installed user cores or copy account secrets.

## Parity procedure

Use the [U/F0/F1 ledger](../../standalone/arduino-parity.md) and the [isolated host launcher](../../standalone/README.md). Capture each host mode and its build identity. The prior S02 U evidence came from the unmodified pinned development build. An installed binary is a separate comparison.

For each host mode, run `node scripts/standalone/prepare-parity-fixture.mjs` and open the resulting `ParityProbe.ino` through the native File menu. Use one generated sketch per mode. The fixture contains a second .ino tab, a header and source pair, recursive source and a data sentinel. Verify with the installed Uno fixture core, introduce a missing symbol in the copied source and verify the error, then undo and save. Exercise native navigation and formatting. Export compiled files to the disposable sketch and record their names and hashes separately from upload evidence. Save As into the isolated sketchbook, reopen from recent, and check that ordinary sketch files remain present. The matrix lists the additional settings, package and language scenarios to run in that profile.

Keep package mutations in the isolated Arduino data directory. Record advanced entries as gated until the exact authorized target, artifact and operation evidence are available. Leave rebranded OAuth and updater acceptance separate from the upstream development launch.

For the local Windows parity package, stage the overlay, build the companion, run `scripts/standalone/build.ps1 -Checkout <checkout> -Tools <tools> -SkipInstall -Production`, and run `node scripts/standalone/package.mjs <checkout>`. The package uses the pinned Electron build and a separate profile. The local parity build uses the packaged module layout without minification and uses manual updates. Check the generated hashes and launch the executable from `win-unpacked` with a disposable fixture. The packaged Help command must explicitly report manual updates. A signed distribution and configured production update channel are separate release evidence.

### Current verification additions

| Procedure | Result | Evidence |
| --- | --- | --- |
| `node --test scripts/standalone/arduino-parity.test.mjs` with `RWB_ARDUINO_PARITY_CHECKOUT=G:/rwb-arduino-2310` | Passed | Two tests covering P01–P23 and pinned source anchors. |
| `node scripts/standalone/parity-smoke.mjs 9320 artifacts/standalone/upstream-1gRgJ7` on the extracted official Windows application | Partial | [Native observations](../../artifacts/standalone/upstream-1gRgJ7/parity-smoke.json) record P02, P04, P06, and P10. The run timed out returning focus to the source before the undo and export assertions. |
| `node scripts/standalone/parity-managers-smoke.mjs 9320 artifacts/standalone/upstream-1gRgJ7` | Partial | Stock library version/dependency/removal and Preferences index recovery passed. The stock megaAVR package invoked a Windows driver helper that failed before installation. The replacement hook-free board package passed isolated CLI installation and removal. [Manager evidence](../../artifacts/standalone/s07-managers-evidence.md) |
| `node scripts/standalone/parity-managers-smoke.mjs 9351 artifacts/standalone/disabled-pUgnv4 libraries` | Partial | The retained F0 package installed Adafruit AHTX0 2.0.5 and then 2.0.6 with BusIO and Unified Sensor. The 2.0.6 version and dependencies were present on disk. The Library Manager label stayed at 2.0.5 during the check, and the expected row was unavailable after a renderer reload. Native removal remains unverified on this package. [Initial smoke](../../artifacts/standalone/disabled-pUgnv4/parity-managers-smoke-libraries.json) · [Reload check](../../artifacts/standalone/disabled-pUgnv4/p09-retained-reopen.json) |
| Pinned Arduino CLI `core install esp8266:esp8266@3.1.2` with the ESP8266 project index in a disposable profile | Passed on retry | [Install log](../../artifacts/standalone/s07-esp8266-core-retry.log). This is CLI evidence for a non-Uno core. |
| Pinned Arduino CLI `--config-file G:/rwb-s07-core-data/short-cli.yaml compile --fqbn esp8266:esp8266:nodemcuv2 --build-path G:/rwb-s07-core-data/build-short G:/rwb-s07-core-data/ParityProbe` | Passed | [Compile log](../../artifacts/standalone/s07-esp8266-compile-physical-short.log). The long fixture path failed to find toolchain headers. A junction also failed CLI platform discovery. A separate physical short directory passed. |
| `Get-PnpDevice -PresentOnly -Class Ports` and pinned Arduino CLI `board list --format json` after connecting the NodeMCU | Passed for connection | Windows reported CH340 on COM3. CLI reported serial transport and USB VID/PID with no board match or unique serial. [Discovery result](../../artifacts/standalone/s07-nodemcu-discovery.json) |
| Stock-shaped `yarn --cwd electron-app build` with the pinned production optimizer | Failed | [Build log](../../artifacts/standalone/s07-production-baseline.log). Webpack's Node process ran out of memory. The parity package uses the packaged module layout with webpack development optimization. |
| `scripts/standalone/build.ps1 -Checkout G:/rwb-arduino-2310 -Tools G:/rwb-host-tools -SkipInstall -Production` then `node scripts/standalone/package.mjs G:/rwb-arduino-2310` | Passed for first candidate | [Build](../../artifacts/standalone/s07-package-native-build.log) · [Packager](../../artifacts/standalone/s07-windows-package.log) · [Hashes](../../artifacts/standalone/s07-package-fDjIks/package-evidence.json). This candidate precedes the final managed serial and export refresh. |
| Launch the unpacked `Robotics Workbench.exe` in a disposable profile and invoke native Check for Arduino IDE Updates | Passed | [Native launch](../../artifacts/standalone/s05-s08-packaged-launch.log) shows the Workbench name, version, URI scheme and isolated profile. [Update command](../../artifacts/standalone/s07-packaged-update-smoke.log) reported manual updates. |
| Emit refreshed native sources with pinned TypeScript 5.8.2, rebundle the packaged layout, and run `node scripts/standalone/package.mjs G:/rwb-arduino-2310` | Passed | [Exact refresh](../../artifacts/standalone/s07-refresh-emit-retry.log) · [Bundle](../../artifacts/standalone/s07-package-native-refresh.log) · [Packager](../../artifacts/standalone/s07-windows-package-final.log) · [Managed serial and export candidate hashes](../../artifacts/standalone/s07-package-bVbOJz/package-evidence.json). |
| Refresh the S09 presentation protocol, S08 contrast stylesheet and standalone companion client, then rebundle and package | Passed | [Compiler](../../artifacts/standalone/s09-refresh-emit.log) · [Bundle](../../artifacts/standalone/s09-package-native-refresh.log) · [Packager](../../artifacts/standalone/s09-windows-package-refresh.log) · [Latest package hashes](../../artifacts/standalone/s07-package-SqA8V8/package-evidence.json). |
| Refresh the backend serial bridge, package the companion runtime as a resource, and load the serial binding with the packaged Node | Passed | [Backend](../../artifacts/standalone/s06-native-backend-refresh.log) · [Packager](../../artifacts/standalone/s07-windows-package-complete-runtime.log) · [Runtime-complete package hashes](../../artifacts/standalone/s07-package-cq9RQT/package-evidence.json) · [Native Uno monitor](../../artifacts/standalone/enabled-7yyUpz/hardware-monitor-smoke.json). |
| `node scripts/standalone/parity-smoke.mjs 9333 artifacts/standalone/disabled-LklEDM --packaged` and controlled manager retry | Incomplete | [Native F0 smoke](../../artifacts/standalone/disabled-LklEDM/parity-smoke.json) opened all four tabs, showed the manual update notice, selected Uno, compiled and showed the deliberate compiler error. Undo did not restore the copied source. The [board manager smoke](../../artifacts/standalone/s07-f0-packaged-managers-final.log) installed the loopback core at 1.0.0 and updated it to 1.1.0. The downgrade attempt left 1.1.0 installed. |
| `node scripts/standalone/parity-smoke.mjs 9335 artifacts/standalone/disabled-H0xFJC --packaged` with additional native Undo commands in a fresh F0 profile | Passed | [Native evidence](../../artifacts/standalone/disabled-H0xFJC/parity-smoke.json) records all four tabs, manual update notice, Uno selection, successful compile, deliberate compiler error, byte-exact source restoration and two hashed HEX exports. The earlier smoke assumed one Undo group for a typed statement. The clean run used three additional Undo commands before saving and exporting. |
| Invoke native Arduino Cloud `Sign in` from the isolated packaged Workbench | Blocked | [Command](../../artifacts/standalone/s07-packaged-cloud-signin-command.log) and [native log](../../artifacts/standalone/s05-s08-packaged-launch.log) show invocation and the local callback listener. The user observed no browser page. Automatic approval review blocked the alternate diagnostic that would inspect the browser launcher arguments. Cloud account and sharing actions remain gated. |

Windows detected the NodeMCU during the USB discovery check and the ESP8266 compile passed in an isolated core directory. Network upload requires a disposable OTA sketch, explicit permission to replace its firmware, and Wi-Fi provisioning on the bench network. The ESP8266 project provides its own OTA workflow. Arduino's firmware and certificate uploader requires hardware supported by that utility. [ESP8266 ArduinoOTA](https://arduino-esp8266.readthedocs.io/en/latest/ota_updates/readme.html) · [Arduino firmware and certificates](https://docs.arduino.cc/software/ide-v2/tutorials/ide-v2-fw-cert-uploader/)

## Execution record (2026-11-08, Windows x64)

```yaml
taskId: TASK-S07
requirements: [REQ-PROD-01, REQ-HW-01, REQ-HW-02, REQ-HW-08]
changedFiles: [tasks/standalone/TASK-S07.md, standalone/arduino-parity.md, standalone/README.md, standalone/package/entry.cjs, scripts/standalone/arduino-parity.test.mjs, scripts/standalone/prepare-parity-fixture.mjs, scripts/standalone/parity-smoke.mjs, scripts/standalone/parity-managers-smoke.mjs, scripts/standalone/package.mjs]
checks:
  - commandOrProcedure: '$env:RWB_ARDUINO_PARITY_CHECKOUT="G:/rwb-arduino-2310"; node --test scripts/standalone/arduino-parity.test.mjs'
    result: passed
    evidence: Two passing checks, with all P01–P23 present and all 23 source anchors checked from immutable commit d969729ca172b807a12fa18797ac04c58244bec9.
  - commandOrProcedure: node scripts/standalone/prepare-parity-fixture.mjs
    result: passed
    evidence: artifacts/standalone/s07-parity-fixture.log and the seven generated sketch, source and data files.
  - commandOrProcedure: Launch the installed Arduino IDE 2.3.10 in a disposable profile, select Arduino Uno, click the native Verify toolbar control, and compare the copied sketch with the source fixture.
    result: passed
    evidence: artifacts/standalone/s07-stock-observed.log; native output reported 444 bytes and the copied sketch was byte-identical. The installed binary is a separate comparison.
  - commandOrProcedure: Run the installed arduino-cli 1.5.1 with the isolated Arduino configuration and compile the generated ParityProbe for arduino:avr:uno into its disposable build directory.
    result: passed
    evidence: artifacts/standalone/s07-cli-parity.log; compile reported 468 bytes. CLI-only fixture evidence.
  - commandOrProcedure: Run node scripts/standalone/parity-smoke.mjs 9335 artifacts/standalone/disabled-H0xFJC --packaged on the isolated F0 package, then complete three additional native Undo commands when the smoke waits for exact source restoration.
    result: passed
    evidence: artifacts/standalone/disabled-H0xFJC/parity-smoke.json records native tabs, manual update notice, board selection, successful compile, compiler failure, byte-exact restore and SHA-256 for both HEX outputs.
remainingGates:
  - Current native matrix, package operations, non-Uno, supported advanced hardware and authorized Cloud account workflows.
  - Rebranded OAuth and packaged updater acceptance.
limitations:
  - Source anchors establish registered native destinations. Fixture creation establishes the test input.
  - Historical Uno development-host observations apply to their recorded profiles and overlay revisions.
```

## Native board manager follow-up, 2026-12-06

```yaml
taskId: TASK-S07
requirements: [REQ-PROD-01, REQ-HW-01, REQ-HW-02, REQ-HW-08]
changedFiles: [scripts/standalone/parity-managers-smoke.mjs, tasks/standalone/TASK-S07.md]
checks:
  - commandOrProcedure: Set RWB_ARDUINO_PARITY_CHECKOUT to G:/rwb-arduino-2310 and run node --test scripts/standalone/arduino-parity.test.mjs under Node 24.18.0.
    result: passed
    evidence: Two tests found all 23 native destinations at d969729ca172b807a12fa18797ac04c58244bec9.
  - commandOrProcedure: Launch the retained s07-package-cq9RQT Windows executable in disabled mode using a new parity profile and run node scripts/standalone/parity-managers-smoke.mjs 9351 artifacts/standalone/disabled-yK2lKA boards.
    result: passed
    evidence: artifacts/standalone/disabled-yK2lKA/parity-managers-smoke-boards.json. The native manager installed 1.0.0, updated to 1.1.0, downgraded to 1.0.0 and removed the isolated loopback package. Each installed version had exact fixture platform bytes.
remainingGates:
  - The current U/F0/F1 matrix and the advanced board, authorized account and updater cases remain open.
limitations:
  - The runner accepts the exact disposable sketch directory or its main .ino as the renderer location. The first attempts occurred before the renderer listened or expected only the directory URI. The passing run used an earlier retained Windows package and made no upload.
```
