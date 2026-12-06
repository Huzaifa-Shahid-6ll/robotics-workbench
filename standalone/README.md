# Windows standalone host spike

Start with [the migration backlog](../tasks/standalone/README.md). [ADR-013](../docs/architecture-decisions.md) keeps the existing VS Code extension as the fallback. Tools → Robotics Workbench observes native Verify and discovery and opens sketch change review. The companion runs in observation-only mode. Arduino owns the native hardware controls.

[upstream.json](upstream.json) pins the [Arduino IDE 2.3.10 source](https://github.com/arduino/arduino-ide/tree/d969729ca172b807a12fa18797ac04c58244bec9). Keep Arduino's AGPL license, lockfile and bundled notices in the upstream checkout. The overlay patches frontend and backend bindings, native Verify observation and the native file-resource save queue. Staging adds the remaining files. Review those seams before replaying the patch against another pin. Use the Arduino release binary as a separate comparison artifact.

To launch the development build already staged on this machine, run this from the workbench root with Node 24.18.0:

```powershell
node scripts/standalone/launch.mjs enabled 'G:/rwb-arduino-2310/node_modules/electron/dist/electron.exe' 'G:/rwb-arduino-2310/electron-app' "$env:LOCALAPPDATA/Arduino15"
```

The native editor, board selection, Verify success and diagnostics, save and undo, widget reopen during a compile, companion ownership and reconnect, and both themes were tested in isolated profiles. The evidence and limits are recorded in [S02](../tasks/standalone/TASK-S02.md), [S03](../tasks/standalone/TASK-S03.md) and [S04](../tasks/standalone/TASK-S04.md).

Build from Windows x64 PowerShell with Python 3.11, Visual Studio Build Tools 2022 with C++ and Windows SDK, and Git already available. Use a short writable source/tool path. The portable build tools are separate from the Node 24 process that launches the companion. Put these under a scratch directory such as `G:\rwb-host-tools`:

| Tool | Official archive and integrity | Location under the tool directory |
| --- | --- | --- |
| Node 18.17.1 x64 | [ZIP](https://nodejs.org/dist/v18.17.1/node-v18.17.1-win-x64.zip), SHA-256 `afc83f5cf6e8b45a4d3fb842904f604dcd271fefada31ad6654f8302f8da28c9` | `node-v18.17.1-win-x64\node.exe` |
| Yarn 1.22.22 | [tarball](https://registry.npmjs.org/yarn/-/yarn-1.22.22.tgz), SRI `sha512-prL3kGtyG7o9Z9Sv8IPfBNrWTDmXB4Qbes8A9rEzt6wkJV8mUvoirjU0Mp3GGAU06Y0XQyA3/2/RQFVuK7MTfg==` | `package\bin\yarn.js` |
| Go 1.21.13 x64 | [ZIP](https://go.dev/dl/go1.21.13.windows-amd64.zip), SHA-256 `924655193634bfcdf7ec7a34589e0d73458741998a59e4155a929ce85f81af2d` | `go\bin\go.exe` |

Create `yarn.cmd` next to those folders with this one line; nested upstream Yarn scripts must use the same portable Node:

```bat
@"%~dp0node-v18.17.1-win-x64\node.exe" "%~dp0package\bin\yarn.js" %*
```

From the workbench root, with Node 24.18.0 still selected:

```powershell
$arduinoSource = 'G:\rwb-arduino-2310'
$arduinoTools = 'G:\rwb-host-tools'
$coreData = Join-Path $env:LOCALAPPDATA 'Arduino15'
git clone --depth 1 --branch 2.3.10 https://github.com/arduino/arduino-ide.git $arduinoSource
git -C $arduinoSource rev-parse HEAD
& scripts/standalone/build.ps1 -Checkout $arduinoSource -Tools $arduinoTools
$electron = Join-Path $arduinoSource 'node_modules\electron\dist\electron.exe'
$app = Join-Path $arduinoSource 'electron-app'
node scripts/standalone/launch.mjs upstream $electron $app $coreData
```

After the unmodified host opens and you close its window, stage and build the integration in the same checkout so dependencies and native rebuild outputs can be reused:

```powershell
npm run build
node scripts/standalone/stage.mjs $arduinoSource
node --test scripts/standalone/companion.test.mjs
& scripts/standalone/build.ps1 -Checkout $arduinoSource -Tools $arduinoTools -SkipInstall
node scripts/standalone/launch.mjs disabled $electron $app $coreData
# After closing the disabled window:
node scripts/standalone/launch.mjs enabled $electron $app $coreData
```

The launcher copies the AVR 1.8.8 fixture core and Arduino indexes into a fresh test profile under ignored `artifacts/standalone/`, opens a copy of CompileProbe, and points the child at its own CLI data and sketchbook. It does not copy the user's projects or credentials. To use the existing installed binary as a comparison, pass its executable and `-` in place of `$electron $app`. Use the normal Arduino and VS Code launchers to return to their original profiles.

For the real-host check, open **Tools → Robotics Workbench**. Record the active sketch, Uno FQBN, and companion PID. Verify once, add a syntax error to the copy and save via the native editor, and verify again. Record the actual Arduino Output diagnostic and the widget's different result. Undo, save, and verify recovery. Close and reopen the widget and confirm the same companion PID. Close the application and confirm its companion exits. Repeat in light and dark at 1366×768 with keyboard focus visible. A port can remain unselected; no upload is required. A native Verify summary is transient display state, not a persisted artifact receipt or evidence of device behavior.

If frozen restore times out, use a new process-scoped `YARN_CACHE_FOLDER` with the same frozen lock after resolving the download or cache error. For a desktop build without the upstream browser test suite, `PUPPETEER_SKIP_DOWNLOAD=true` skips that suite's separate browser download. The source launcher expects Arduino's `build:dev` resource layout.

For the [S05 conflict check](../tasks/standalone/TASK-S05.md), launch the enabled fixture with `RWB_STANDALONE_REVIEW_FIXTURE=1` and a loopback debug port as the final argument. In a second shell run `node scripts/standalone/document-review-smoke.mjs <port> <fixture-directory-from-launch>`. It stages a native edit, tests Save and Undo, and changes only the disposable copied sketch to exercise conflicts.

For [S07 native parity](../tasks/standalone/TASK-S07.md), set `RWB_STANDALONE_PARITY_FIXTURE=1` before launching each mode and run `node scripts/standalone/parity-smoke.mjs <port> <fixture-directory-from-launch>`. The runner checks native compile, a deliberate compiler error, undo and exported artifact digests. Use a separate fixture for each mode.

To build the Windows parity package from the staged checkout after `npm run build`, run:

```powershell
& scripts/standalone/build.ps1 -Checkout $arduinoSource -Tools $arduinoTools -SkipInstall -Production
node scripts/standalone/package.mjs $arduinoSource
```

Launch the reported `Robotics Workbench.exe` with `-` for the app argument and use `--packaged` on the parity smoke to check the native update command. The unpacked parity package includes the companion and pinned runtimes, uses a separate Windows profile, and follows the manual update policy. Inspect `package-evidence.json` next to `win-unpacked` for the candidate hashes.

For the managed test profile, set `RWB_STANDALONE_MANAGED_FIXTURE=1` and launch `enabled`. The launcher binds a new disposable sketch and workbench data directory to the fixture's Arduino CLI configuration. Add `RWB_SPIKE_CODEX_PATH` or `RWB_SPIKE_OPENCODE_PATH` with absolute executable paths to use an existing signed-in provider route. For a dedicated, authorized Uno bench, also set `RWB_STANDALONE_HARDWARE_FIXTURE=1`. The hardware smoke requires the independently observed port and a separate explicit firmware-replacement flag before it submits Upload.
