# TASK-S15 — Package a side-by-side Windows desktop build

**Status:** The unpacked Windows candidate at `dcd94cf` passed artifact checks. A startup issue found in its clean profile has a source fix at `efd7039`. The patched package and release acceptance remain open.
**Requirements:** `REQ-ARCH-05`, `REQ-UX-06`  
**Dependencies:** [S03](TASK-S03.md), [S13](TASK-S13.md), [S14](TASK-S14.md)  
**Surfaces:** WB28

**Objective and user-visible outcome:** Package a side-by-side Windows desktop build.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [packaging-release-and-maintenance](../../docs/packaging-release-and-maintenance.md), [dependencies-and-compatibility](../../docs/dependencies-and-compatibility.md); [standalone design 17](../../Robotics-Standalone-Design-Pack/docs/17-setup-settings-and-providers.md), [standalone design 20](../../Robotics-Standalone-Design-Pack/docs/20-visual-qa-and-agent-handoff.md).

**Current implementation evidence:** [The standalone packager](../../scripts/standalone/package.mjs) creates a Windows x64 directory with a dedicated app ID, URI scheme, profile and manual updates. [The build runbook](../../standalone/README.md) pins the upstream source and build tools. The separate VSIX route stages its own runtime and provides the notices used for the standalone package.

**Scope, expected changes and exclusions:** Standalone packaging/inspection lane, app identity and upstream patch inventory; preserve VSIX scripts/lock. No auto-update service or publication. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Build U/F0/F1 packages, carry all workers/CLIs/native assets/notices, verify scoped updater/profile/protocol/file-association choices. Test clean offline install/launch, side-by-side with stock apps and uninstall. Reapply representative upstream patch in disposable checkout.

**Acceptance:** Clean Windows user can install, launch and uninstall without affecting stock Arduino, VS Code, projects, evidence or associations; optional assets resolve; runtime/license/source obligations recorded before distribution.

**Verification (planned):** `yarn --cwd electron-app package` only after confirming pinned script; `npm run package` separately for VSIX regression. Inspect packaged executable, hashes, ABI and notices; exercise optional tools and offline launch.

**Data preservation and rollback:** Use distinct identity/profile, manual package and untouched originals. Keep a previous runnable package and non-secret export.

**Verification record**

```yaml
taskId: TASK-S15
requirements: [REQ-ARCH-05, REQ-UX-06]
changedFiles: [tasks/standalone/TASK-S15.md]
checks:
  - commandOrProcedure: Verify all package-evidence.json hashes, verifyNativeRuntime, and check for an update feed
    result: passed
    evidence: All 11 retained package hashes and 261 Windows x64 runtime inventory files matched. The retained unpacked package had no app-update.yml. Evidence at artifacts/standalone/s07-package-cq9RQT/package-evidence.json.
  - commandOrProcedure: Stage the integrated source and check the upstream pin
    result: passed
    evidence: Both overlays applied to a disposable checkout at Arduino IDE d969729ca172b807a12fa18797ac04c58244bec9.
  - commandOrProcedure: scripts/standalone/build.ps1 -Checkout G:/rwb-native-stage-wiring-1206 -Tools G:/rwb-host-tools -SkipInstall -Production
    result: passed
    evidence: The restored pin passed TypeScript and bundled the Windows desktop application after preparing the two workspaces and rebuilding the Electron native dependencies with the isolated SDK.
  - commandOrProcedure: node scripts/standalone/package.mjs G:/rwb-native-stage-wiring-1206
    result: passed
    evidence: The public source at dcd94cf produced an unpacked Windows x64 candidate. Rechecked 11 hashes, 261 runtime inventory files, and absence of app-update.yml. Loaded the SerialPort binding without opening a port.
  - commandOrProcedure: Launch the dcd94cf executable with the managed fixture in a fresh Windows profile
    result: failed
    evidence: Startup attempted to canonicalize the managed data directory before it existed. The package needed a manually created directory to reconnect. The specialist smoke subsequently timed out on the saved design control.
  - commandOrProcedure: Rebuild the patched Windows package from efd7039 after the T3 restart
    result: failed
    evidence: The prior attempt passed pinned TypeScript compilation and was interrupted during Theia bundling. The resumed attempt exited with Windows status 0xC00000FD (stack overflow) during TypeScript compilation under low available virtual memory. No patched executable was produced.
remainingGates:
  - Build the patched source and repeat the fresh managed startup and specialist smoke. Launch the resulting candidate offline outside the checkout.
  - Verify Windows profile and association isolation, side-by-side stock tools and portable removal with copied data.
  - Confirm runtime and license inventories and source-distribution disposition before distribution.
limitations:
  - The packages use the development optimization mode with the packaged module layout. The portable directory does not exercise an installer or uninstaller.
```

The `dcd94cf` executable has SHA-256 `df9704ce34e32153c5cc6dc09b90764ce4f57b6d070c6d29302956630934f36d`. The local evidence record `artifacts/standalone/s15-package-dcd94cf.json` has SHA-256 `96b1af4cf3d6446dfec4dc5b11b23577d142bc8cba09801e3d17edad40db0acb`. The native build used signed Microsoft Windows SDK C++ packages at `10.0.26100.1` through process-local settings. [SDK package](https://www.nuget.org/packages/Microsoft.Windows.SDK.CPP/10.0.26100.1) · [SDK x64 libraries](https://www.nuget.org/packages/Microsoft.Windows.SDK.CPP.x64/10.0.26100.1)
