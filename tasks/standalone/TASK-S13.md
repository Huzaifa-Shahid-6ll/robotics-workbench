# TASK-S13 — Recover interrupted work and expose setup state

**Status:** Setup and Recovery are integrated into the Windows host source. Packaged acceptance remains pending.

**Requirements:** `REQ-ARCH-03`, `REQ-ARCH-05`, `REQ-UX-04`  
**Dependencies:** [S09](TASK-S09.md), [S10](TASK-S10.md), [S11](TASK-S11.md), [S12](TASK-S12.md)  
**Surfaces:** WB23–WB27

**Objective and user-visible outcome:** Recover interrupted work and expose setup state.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [journeys-states-and-recovery](../../docs/journeys-states-and-recovery.md), [personal-installation-and-troubleshooting](../../docs/personal-installation-and-troubleshooting.md), [accounts-subscriptions-and-api-routing](../../docs/accounts-subscriptions-and-api-routing.md); [standalone design 17](../../Robotics-Standalone-Design-Pack/docs/17-setup-settings-and-providers.md), [standalone design 18](../../Robotics-Standalone-Design-Pack/docs/18-operation-states-and-recovery.md).

**Current implementation evidence:** The [standalone adapter](../../standalone/host/robotics-recovery-backend.ts)
routes to the existing Recovery, Diagnostics, Project and Hardware services.
The [setup snapshot](../../standalone/host/robotics-setup.ts) distinguishes a
configured path, executable presence, and an explicit Arduino toolchain capability
check. Provider authentication remains unverified. History and receipt inspection
read the bound companion without starting a worker or scanning for devices.
The host registers a separate recovery RPC instance per window connection.
Ready bindings are checked against canonical roots and the current companion
instance on dispatch. This invalidates earlier approvals across reconnect.

**Native integration:** Stage the recovery protocol in `common/` and both
backend modules in `node/`. Register `roboticsRecoveryPath` with one
`RoboticsRecoveryBackend` per authenticated native window connection. Supply
the four validators from the existing companion client bundle, including
`isRecoverySnapshot`, `isDiagnosticPreview` and
`isDiagnosticExportResult`. `RecoveryHost.binding()` uses the canonical
roots and instance identity of the ready companion. `requestProject` must
check that same binding and dispatch without implicitly connecting or requiring a
valid current manifest for retained reads. Keep the companion's revision checks on
mutations. Wire the dashboard, history and typed recovery actions to these routes.
Use an explicit operator confirmation for a stopped uploader and the host's save
picker for the local JSON destination after inspecting the sanitized preview.
The Workbench panel opens Setup and Recovery from the status view. Scoped actions
require the active workspace to match the managed project root. Diagnostic export
opens Arduino's native save dialog after the redacted preview is shown.

**Scope, expected changes and exclusions:** Standalone setup/settings/recovery views and command routing. No generic installer, cloud login requirement, silent repair or physical replay. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Bounded software slice (base `e0ef122`):** D02, D08/ADR-013, D19, D20,
D46, D48 and standalone design 17–18 govern the recovery and setup adapter.
The expected files are `standalone/host/robotics-recovery-protocol.ts`,
`standalone/host/robotics-recovery-backend.ts`, `standalone/host/robotics-setup.ts`,
one focused standalone fixture, and this record. Verification uses Node 24.18.0
and synthetic fault and persisted service fixtures. Host composition and
packaging belong to the integration pass.

**Implementation steps:** Surface tool path/version/auth versus capability, onboarding existing project, recovery actions for busy port/disk failure/restart/missing workers, and real stale/conflict provenance. Keep supported credential stores provider-owned.

**Acceptance:** Recovery selects valid action from real state; unknown uploads never retry automatically; redacted diagnostics contain no credentials.

**Verification (planned):** `npm test`; `node scripts/recovery/journeys.mjs` existing fixture reference; native restart/fault/settings and keyboard recovery tests.

**Data preservation and rollback:** Keep original preferences and artifacts, preserve pending/unknown receipts, generate only new scoped runtime secrets.

**Completion record**

```yaml
taskId: TASK-S13
requirements: [REQ-ARCH-03, REQ-ARCH-05, REQ-UX-04]
changedFiles:
  - scripts/standalone/stage.mjs
  - scripts/standalone/companion.test.mjs
  - scripts/standalone/retained-project-binding.test.mjs
  - standalone/host/robotics-backend.ts
  - standalone/host/robotics-protocol.ts
  - standalone/host/robotics-widget.tsx
  - standalone/host/robotics-recovery-panel.tsx
  - standalone/host/robotics-recovery.css
  - standalone/host/robotics-recovery-protocol.ts
  - standalone/host/robotics-recovery-backend.ts
  - standalone/host/robotics-setup.ts
  - scripts/standalone/recovery.test.mjs
  - scripts/standalone/recovery-panel.test.mjs
  - tasks/standalone/TASK-S13.md
checks:
  - commandOrProcedure: node --test --test-reporter=tap scripts/standalone/recovery.test.mjs
    result: passed
    evidence: "6/6 on Node 24.18.0, Windows 10.0.19045, app 0.1.0, starting from e0ef122. 2026-12-06 07:17:57–07:17:59 UTC. Local artifacts/task-s13-recovery.tap SHA-256 8703f7eb6d4ffec0a37be9266c7f13969b323f0421954d2ca79ae7fd1a77e6f3."
  - commandOrProcedure: node node_modules/typescript/bin/tsc --noEmit --strict --target ES2022 --module NodeNext --moduleResolution NodeNext --skipLibCheck --types node --typeRoots node_modules/@types <temporary-stage>/node/robotics-recovery-backend.ts
    result: passed
    evidence: "Exit 0 on Node 24.18.0 with the companion status and recovery protocols staged in common/."
  - commandOrProcedure: Integrated suite, native restart and fault journeys, native settings and keyboard checks
    result: not-run
    evidence: "The fixture run was scoped to the software boundary. Native package and integrated checks belong to the parent integration pass."
  - commandOrProcedure: node --test scripts/standalone/recovery.test.mjs scripts/standalone/retained-project-binding.test.mjs
    result: passed
    evidence: Eight parent fixtures passed, including refusal of a stale companion instance, replacement data path and unrelated hardware effect.
  - commandOrProcedure: node --test scripts/standalone/recovery-panel.test.mjs scripts/standalone/recovery.test.mjs scripts/standalone/retained-project-binding.test.mjs
    result: passed
    evidence: Twelve checks passed on Node 24.18.0, including three Edge browser scenarios for explicit reconnect, acknowledgment, and diagnostic preview and export.
  - commandOrProcedure: node scripts/standalone/stage.mjs G:/rwb-native-stage-wiring-1206
    result: passed
    evidence: The combined host overlay and recovery frontend staged against the exact Arduino IDE pin.
  - commandOrProcedure: node --test scripts/standalone/recovery.test.mjs scripts/standalone/retained-project-binding.test.mjs
    result: passed
    evidence: Nine fixtures passed after the first-launch fix at efd7039. The new regression uses a fresh filesystem path and a lazy synthetic companion to verify that startup creates and binds the operational data directory before the companion handshake.
remainingGates:
  - Complete the remaining WB23–WB27 routes, including existing project onboarding and native archive and restore.
  - Repeat managed first launch and specialist checks with the rebuilt package as recorded in TASK-S15.
  - Verify native restarts, stale and corrupt manifests, pending drafts, busy port and storage or worker failures.
  - Verify native diagnostics picker and keyboard and screen-reader recovery on a packaged host.
  - Verify physical unplug and interruption behavior separately on an authorized device.
limitations:
  - The isolated fixture uses the real local SQLite services and synthetic Arduino and serial adapters.
  - Recovery acknowledgment keeps the original upload receipt and firmware state unknown.
  - Export covers the redacted diagnostic format. Native archive and restore are separate.
  - Current provider authentication and live connectivity remain unverified.
```
