# TASK-S15 — Package a side-by-side Windows desktop build

**Status:** Ready when dependencies pass. No standalone acceptance evidence yet.  
**Requirements:** `REQ-ARCH-05`, `REQ-UX-06`  
**Dependencies:** [S03](TASK-S03.md), [S13](TASK-S13.md), [S14](TASK-S14.md)  
**Surfaces:** WB28

**Objective and user-visible outcome:** Package a side-by-side Windows desktop build.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [packaging-release-and-maintenance](../../docs/packaging-release-and-maintenance.md), [dependencies-and-compatibility](../../docs/dependencies-and-compatibility.md); [standalone design 17](../../Robotics-Standalone-Design-Pack/docs/17-setup-settings-and-providers.md), [standalone design 20](../../Robotics-Standalone-Design-Pack/docs/20-visual-qa-and-agent-handoff.md).

**Current implementation evidence:** `scripts/package.mjs` is VSIX-specific, `scripts/native-runtime.mjs` stages native assets, and upstream `electron-app/package.json` defines Electron packaging.

**Scope, expected changes and exclusions:** Standalone packaging/inspection lane, app identity and upstream patch inventory; preserve VSIX scripts/lock. No auto-update service or publication. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Build U/F0/F1 packages, carry all workers/CLIs/native assets/notices, verify scoped updater/profile/protocol/file-association choices. Test clean offline install/launch, side-by-side with stock apps and uninstall. Reapply representative upstream patch in disposable checkout.

**Acceptance:** Clean Windows user can install, launch and uninstall without affecting stock Arduino, VS Code, projects, evidence or associations; optional assets resolve; runtime/license/source obligations recorded before distribution.

**Verification (planned):** `yarn --cwd electron-app package` only after confirming pinned script; `npm run package` separately for VSIX regression. Inspect packaged executable, hashes, ABI and notices; exercise optional tools and offline launch.

**Data preservation and rollback:** Use distinct identity/profile, manual package and untouched originals. Keep a previous runnable package and non-secret export.

**Completion record:** Pending. Record actual changed files, exact executed checks and evidence, remaining gates and limitations before changing status.
