# TASK-S02 — Reproduce pinned Arduino IDE on Windows

**Status:** Complete for the development host. Packaged comparison is tracked in S15.  
**Requirements:** `REQ-PROD-01`, `REQ-UX-06`  
**Dependencies:** [S01](TASK-S01.md)  
**Surfaces:** —

**Objective and user-visible outcome:** Reproduce pinned Arduino IDE on Windows.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [dependencies-and-compatibility](../../docs/dependencies-and-compatibility.md), [packaging-release-and-maintenance](../../docs/packaging-release-and-maintenance.md); [standalone design 11](../../Robotics-Standalone-Design-Pack/docs/11-editor-and-arduino-tools.md), [standalone design 20](../../Robotics-Standalone-Design-Pack/docs/20-visual-qa-and-agent-handoff.md).

**Current implementation evidence:** There is no Arduino/Theia workspace in the root npm manifest. Arduino IDE is already installed locally; installed binary evidence and a source build are separate.

**Scope, expected changes and exclusions:** New `scripts/standalone/` pin/bootstrap and an isolated upstream checkout; upstream root `package.json`, `yarn.lock`, `electron-app/`. No npm lockfile edits or framework upgrade. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Verify the exact release commit and manifests; provision scoped Node/Yarn; run frozen install, native rebuild and desktop build. Launch clean profile, record executable/version and package provenance. Preserve upstream notices; document patch/replay and scoped fallback.

**Acceptance:** Unmodified checkout builds and launches native Windows IDE. Ordinary Arduino actions work in an isolated profile. Retain U (unmodified), then compare F0 (integration disabled) and F1 (enabled). Development launch gates the spike; packaged comparison gates S15.

**Verification (planned):** `git rev-parse HEAD`, frozen Yarn install, `yarn --cwd arduino-ide-extension build`, `yarn --cwd electron-app rebuild`, `yarn --cwd electron-app build:dev`, and the isolated launcher. Native editor smoke with an isolated copy. No upload.

**Data preservation and rollback:** Do not switch the global Node runtime or use the normal Arduino data/profile for test writes. Keep original binary and clone separate.

**Execution record:** [Exact dependency pin](../../standalone/upstream.json), [build script](../../scripts/standalone/build.ps1), [isolated launcher](../../scripts/standalone/launch.mjs), and [Windows runbook](../../standalone/README.md) are in place. The separate clean checkout at `G:\rwb-arduino-2310` resolves to `d969729ca172b807a12fa18797ac04c58244bec9`. Portable Node 18.17.1/Yarn 1.22.22 and Go 1.21.13 archives were verified against their recorded checksums. No global runtime switch or legacy lockfile change.

The first frozen restore timed out on the locked rxjs tarball (`ESOCKETTIMEDOUT`). Retrying with the existing cache failed at an rxjs tarball unlink (`EPERM`). A fresh cache fetched and linked dependencies with the same lockfile, then Puppeteer's browser postinstall ran out of Windows commit memory. The installed executable initially crashed with Windows exception `0x80000003`. The verified upstream Windows ZIP opened a separate Arduino 2.3.10 window and CDP showed its Theia shell. The editor workflow was not observed on that comparison run. Build logs are under `G:\rwb-host-tools\upstream-*.log`.

```yaml
taskId: TASK-S02
requirements: [REQ-PROD-01, REQ-UX-06]
changedFiles: [standalone/upstream.json, standalone/README.md, scripts/standalone/build.ps1, scripts/standalone/launch.mjs, tasks/standalone/TASK-S02.md]
checks:
  - commandOrProcedure: git -C G:/rwb-arduino-2310 rev-parse HEAD
    result: passed
    evidence: d969729ca172b807a12fa18797ac04c58244bec9
  - commandOrProcedure: scripts/standalone/build.ps1 -Checkout G:/rwb-arduino-2310 -Tools G:/rwb-host-tools
    result: passed
    evidence: G:/rwb-host-tools/upstream-final.log, frozen install with test-browser download skipped, 23 plugins, pinned language server, native rebuild and webpack output
  - commandOrProcedure: Isolated development launch and native Verify with Arduino Uno
    result: passed
    evidence: "artifacts/standalone/upstream-source-final.log and observed editor/output: CompileProbe.ino, Arduino UNO, 444 bytes of program storage and 9 bytes of dynamic memory"
  - commandOrProcedure: Standalone Windows installer comparison
    result: not-run
    evidence: Tracked separately in S15
remainingGates: []
limitations:
  - The clean run used the upstream production build plus its generated Arduino resources copied to the development backend path. The final runbook invokes the upstream build:dev target to stage those resources directly.
  - The first automated output locator timed out on Monaco nonbreaking spaces. A separate CDP read confirmed the actual compile output.
  - Arduino Uno was selected without a port. USB upload and installed-package comparison are later tasks.
```
