# Robotics Workbench — Repository-Specific Migration Audit

Date: 7 November 2026

Repository: https://github.com/Huzaifa-Shahid-6ll/robotics-workbench

Inspected branch: `main`

Pinned revision: `8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613`

Commit message: “Publish Robotics Workbench with integrated UI improvements”.

## Outcome

Proceed toward a customized Arduino IDE through a separate host integration, preserving this repository's companion and reusable packages. The source supports incremental migration: it already separates application/domain/contracts, a local service process, provider adapters, and React webviews.

The first implementation should prove a new host bridge, not redesign every screen. Keep the Node 24 companion out of Arduino IDE's older runtime. Then reconcile existing Arduino and workbench hardware ownership before allowing agent-driven execution in the fork.

This document adds code-level findings to the standalone migration plan. It is a read-only source audit, supported by three focused specialist reviews. No repository files, branches, issues or pull requests were changed. No build, Windows host test, provider session or hardware test was executed here. The user reports the extension is built and tested; this audit accepts that baseline while distinguishing what the public checkout independently exposes.

The recursive Git tree contains 414 files and 58 TypeScript `.test.ts` files. Those counts describe the source inventory, not test-case counts or passing results. No `.github` workflow files appear in the inspected tree.

## 1. What the implementation already gives us

### Reusable packages and service layers

The root npm workspace includes `packages/domain`, `packages/contracts`, `packages/application`, `packages/persistence`, `packages/devices`, `packages/agents`, adapters for Arduino/serial/Codex/OpenCode/documents/KiCad/CAD, `packages/webviews`, and `apps/companion`/`apps/extension`.

`apps/companion/src/main.ts` composes project, hardware, agent, review, wiring, document, telemetry, KiCad, CAD, recovery and diagnostics services. This is an existing application service boundary to preserve. Do not move those implementations into Theia widgets.

`scripts/boundaries.test.mjs` checks architectural import restrictions and cycles. Domain imports are constrained, reusable application code cannot import VS Code, and browser code is restricted to an allowlist. Preserve and extend these rules for a second host instead of weakening them to make new imports pass.

The browser views already use typed, validated message contracts. For example, `packages/webviews/src/agent.tsx` exports `AgentApp` with state, send and draft callbacks, while its VS Code-specific bootstrap is separate within the same file. That offers a real reuse seam: keep the component and replace/extract the bootstrap. Validate equivalent seams in wiring/documents/telemetry/engineering before treating them all as interchangeable.

### Existing source protection

`apps/extension/src/source-policy.ts` defines a structural `HostDocument` and `SourcePolicy` without a `vscode` import. It tracks disk baselines, dirty buffers, document versions and save preconditions. This can become a shared host-support module without changing its meaning.

Preserve `SourcePolicy.save()` and `assertUnchanged()` semantics in the Theia adapter. A direct disk-write shortcut would lose protection against agent edits colliding with unsaved user work. Keep native text editing and document models in the IDE; do not replace them with an unrelated embedded editor.

### Existing migration support

`apps/companion/src/project-archive.ts` already supplies `exportProject()` and `restoreProject()`. It checks active operations, uses database backup support, handles engineering files/evidence and requires separate destination directories. `WorkbenchStore` has backup/restore machinery. Test these for host cutover before inventing a second archive format.

The README explicitly limits archive scope to one project and refuses multi-project database export. Retain that limit until an intentional extension is tested.

## 2. Corrections to the earlier generic plan

| Earlier possibility | Actual source finding | Migration consequence |
|---|---|---|
| The extension might be ESM-only | `scripts/build.mjs` outputs CommonJS for extension and companion | ESM conversion is not the first task |
| The companion might fit inside Arduino's backend | Root requires Node >=24.18.0 <25; persistence imports `node:sqlite` | Keep the companion on its existing separate Node runtime |
| A VSIX may load unchanged | Manifest requires VS Code ^1.144.0; extension bundle targets Node 24 | Audit both host API and runtime compatibility; changing the manifest alone is insufficient |
| Existing ownership may already serve multiple windows | Companion uses an account-scoped Windows named pipe solely to refuse another owner | Keep the restriction explicit first; multi-window sharing needs a new broker/lifecycle design |
| Current hardware adapter can become universal Arduino backend | README states exact upload is Uno/AVR-specific and profile-bearing sketches are refused | Do not impose these limits on inherited Arduino IDE functionality |
| Screens need wholesale rebuilding | React views and explicit state/message validation already exist | Adapt transports, bootstraps, resources and themes first |
| New backup subsystem is needed | Project archive and operational snapshot support already exist | Reuse/test the existing mechanism and retain history IDs |

## 3. Runtime split: first architectural decision

### Evidence

- Root `package.json`: Node `>=24.18.0 <25`, npm 11, npm workspaces.
- `scripts/build.mjs`: a common Node build target of `node24` and CJS for both the host extension and companion/workers.
- `packages/persistence/src/index.ts`: `DatabaseSync` imported from `node:sqlite`.
- `apps/companion/src/main.ts`: requires inherited IPC, Windows x64, Node 24 with minimum minor 18.
- `apps/extension/src/companion-client.ts`: spawns the selected external Node executable and uses the Node IPC channel, not stdout, for protocol messages.

### Decision

Retain the companion's external runtime and native dependencies initially. Give the Arduino/Theia host integration its own compatible build target and dependency set. Do not downgrade the entire repository to the Arduino build runtime, and do not force Arduino IDE to adopt Node 24 as a shortcut.

The existing companion transport class is a candidate for reuse behind a small host-specific lifecycle layer; its host-module runtime compatibility must be checked before importing it. Browser code must not launch privileged processes.

Separate three things in build records: the tools used to build the Arduino fork, the runtime executing host code, and the external Node runtime executing the companion. A syntax-target change does not provide missing Node APIs or VS Code APIs.

The initial deliverable is a pinned Arduino development host that can start the unchanged companion and validate `companion.hello`, without initializing board effects. Preserve runtime PID/identity validation, environment scoping and controlled shutdown.

## 4. Ownership and project lifecycle: second architectural decision

`CompanionClient` owns one child and a project binding. `main.ts` creates a pipe derived from the user home, and refuses a second workbench owner with `DEVICE_BUSY`. That pipe is explicitly not a command channel. Treat it as exclusion, not a discoverable shared service.

Consequences:

1. Do not spawn one full companion per Arduino window and expect it to work.
2. Do not change only the pipe name to bypass the restriction; that would remove the cross-host ownership protection.
3. Do not claim old extension and new host can simultaneously use the same operational database or board.
4. For the first prototype, keep one active robotics project/window with an explicit, understandable restriction. Preserve ordinary native Arduino windows where possible.
5. Before broad multi-window support, design one desktop supervisor with project-scoped clients, device arbitration and defined close behavior. This is a distinct implementation task, not a naming tweak.

A renderer loss must not silently erase operation records. Closing an unrelated window must not terminate another window's legitimate operation. Native Arduino service access and the companion need a tested bridge before any sharing claim is made.

## 5. Arduino integration: third architectural decision

The existing implementation deliberately constrains exact-artifact upload to CLI 1.5.1, `arduino:avr:uno`, AVR core 1.8.8, and refuses profile-bearing `sketch.yaml` sketches. These are documented scope choices, not evidence the underlying Arduino IDE lacks broader features.

Preserve the native Arduino backend for full IDE functionality. The agent's currently supported operation capabilities may remain narrower until adapters and evidence models are extended. Both entry points must coordinate resources and report their own validation scope accurately.

Do not replace all native operations with the current Uno adapter. Do not allow two independent serial consumers because one is called “native” and the other “robotics.” Introduce an explicit integration seam that handles:

- Board/options/project state from the actual IDE.
- Build-input and artifact identity sufficient for workbench receipts.
- Native upload, agent upload, monitoring and recording ownership.
- A shared serial stream or documented exclusive handoff, with visible capture gaps.
- Unsupported agent capabilities while native IDE features remain accessible.
- Board-specific transport/reset behavior and unknown outcomes.

The implementation location begins with `apps/companion/src/hardware-service.ts`, `packages/adapters/arduino/src/index.ts`, `packages/adapters/serial/src/native.ts`, `packages/devices/src/index.ts`, and the native Arduino service interfaces discovered in the pinned fork. Do not invent upstream method names before reading them.

The native Arduino language service should remain authoritative in the new host. `apps/extension/src/language-service.ts` is retained for VS Code, but a second language server should not be started automatically in the Arduino fork.

## 6. Exact migration work packets

New package names below are proposed; existing paths are real inspected repository paths. Use a separate Arduino fork checkout/build initially so the npm/Node 24 workspace is not entangled with upstream's build system.

| Task | Existing implementation | Proposed work | Acceptance |
|---|---|---|---|
| R01 Baseline | Root manifest, README, test scripts | Record pinned checkout, local tested artifact and commands | Existing product remains runnable; no claimed rerun without logs |
| R02 Runtime split | `scripts/build.mjs`, companion client/main | Separate host-target build from Node24 service bundle | New host loads bridge; external companion hello passes |
| R03 API map | `apps/extension/src/extension.ts` and controllers | Inventory actual VS Code API calls and map supported equivalents | Missing APIs have owners and a tested alternative |
| R04 Lifecycle | `companion-client.ts`, companion `main.ts` | Add Arduino host supervisor binding without weakening exclusion | Start/reconnect/stop and competing-owner refusal behave correctly |
| R05 Project/buffers | `source-policy.ts`, `task-review.ts`, `review-files.ts` | Shared source policy plus native document/diff adapter | Dirty/external-edit and revert conflicts preserve user work |
| R06 Native state | Extension board/compile commands, hardware service | Read native target/options/project into one agreed context model | No independently drifting target selection |
| R07 Hardware seam | Arduino/serial adapters, hardware service, devices | Inject a backend boundary and route through coordinated native services | Native and agent operations cannot race over same target |
| R08 First agent view | `agent.tsx`, `agent-controller.ts`, `agent-view.ts` | Extract bootstrap and host presentation glue | Existing state/send/draft semantics work in actual new host |
| R09 Full journey | Agent service, review and telemetry services | Reuse one existing provider through edit/review/build/capture | Trace ties source, target, artifact, receipt and recording together |
| R10 View families | Wiring/document/telemetry/engineering controllers and TSX | New host widgets plus reused components and validated transport | Reference journeys pass at small screen and zoom |
| R11 Data cutover | Project archive, recovery service, persistence | Exercise existing backup/restore with separate profile/data root | Historical evidence retained; old host can use its untouched copy |
| R12 Packaging/tests | Build/package/native-runtime/host-test scripts | Separate desktop package and new host test launcher | Packaged assets/native modules resolve; VS Code pipeline still works |
| R13 Scope reconciliation | AGENTS, architecture/scope/task docs, UI ledger | Amend host decision and distinguish retained/modified/new capability | No agent follows obsolete “not an IDE fork” scope by accident |

Dependency order: R01 → R02/R03 → R04/R05/R06 → R07 → R08/R09 → R10 → R11/R12/R13. Some documentation and test work may run earlier; hardware integration cannot be bypassed merely to parallelize views.

## 7. Verification scope and what to preserve

Root scripts provide `npm run check`, `npm test`, `npm run test:host`, `npm run test:packaged`, `npm run package`, task verification and release records. Preserve the existing pipeline and add a separate Arduino-host lane. Do not relabel the VS Code host suite as a Theia suite.

`scripts/build.mjs` also builds document/telemetry workers, the Python CAD runner and bundled native runtime. Desktop packaging must carry every dependency those services actually need. Successfully opening the main window does not validate optional workers or native serial bindings.

The public verification README states that historical raw logs, screenshots, provider output, hardware records and local runtime data are withheld. Task record JSONs contain that disclosure. This is a privacy boundary, not a failed test. Obtain fresh local evidence for the new host; do not require disclosure of private source/conversation logs merely to preserve existing test claims.

The current README describes actual Uno checks and also leaves release/native-UI/vendor-support gates open. The UI coverage ledger marks all eighteen surfaces partial, with specific remaining observations and some missing presentation features. Carry these as inherited gaps, separate from migration regressions. User-tested operation is not the same claim as complete release acceptance.

No current test results were generated in this audit. The project is Windows-specific and the companion actively rejects other platforms. Running a subset under an unrelated Linux environment would not validate the target host or device integration.

## 8. First milestone and stop conditions

First milestone: package a minimal experimental Arduino host that loads the integration, starts the external companion, observes the active sketch and board, and renders the existing Agent UI with preserved draft/state. Demonstrate read-only project context first. Keep normal editing/building available with the robotics module disabled.

Then prove source review and coordinated compile/upload/serial behavior on the selected test setup. Do not migrate every screen before this boundary is demonstrated.

Stop and reassess if:

- Required host APIs cannot be adapted without broad unrelated framework rewrites.
- The runtime change forces Node24 persistence/native code into the old host.
- Native Arduino capabilities must be removed to accommodate Uno-only workbench assumptions.
- Multiple ownership systems remain active.
- The fork cannot preserve ordinary editing with robotics disabled.
- Restoring historical data triggers physical actions or loses new evidence.

The fallback remains the tested extension, not a reduced standalone demo represented as a completed replacement.

## Source links at the audited revision

All repository links below identify the exact revision used for this audit.

- [AGENTS.md](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/blob/8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613/AGENTS.md)
- [README.md](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/blob/8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613/README.md)
- [package.json](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/blob/8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613/package.json)
- [scripts/build.mjs](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/blob/8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613/scripts/build.mjs)
- [scripts/boundaries.test.mjs](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/blob/8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613/scripts/boundaries.test.mjs)
- [apps/extension/package.json](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/blob/8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613/apps/extension/package.json)
- [apps/extension/src/companion-client.ts](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/blob/8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613/apps/extension/src/companion-client.ts)
- [apps/extension/src/source-policy.ts](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/blob/8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613/apps/extension/src/source-policy.ts)
- [apps/companion/src/main.ts](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/blob/8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613/apps/companion/src/main.ts)
- [apps/companion/src/hardware-service.ts](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/blob/8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613/apps/companion/src/hardware-service.ts)
- [apps/companion/src/project-archive.ts](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/blob/8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613/apps/companion/src/project-archive.ts)
- [packages/persistence/src/index.ts](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/blob/8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613/packages/persistence/src/index.ts)
- [packages/webviews/src/agent.tsx](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/blob/8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613/packages/webviews/src/agent.tsx)
- [verification/README.md](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/blob/8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613/verification/README.md)
- [ui-work/2026-11-07-ui-pass/screen-coverage.json](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/blob/8180b28c3e7f6d86c3bd1ef2d4fb8122d6fbd613/ui-work/2026-11-07-ui-pass/screen-coverage.json)

## Specialist follow-up: implementation details that must not be missed

### Production hardware injection

`HardwareService` currently defines a private `ArduinoPort` as a selection of `ArduinoAdapter` methods: `inspect`, `discover`, `compile`, `upload`, and `assertCurrent`. Its optional `testing` parameter accepts an Arduino adapter or serial transport, but its constructor still creates `new DeviceCoordinator(...)` and attaches it to the project.

R07 must therefore introduce production interfaces and authority injection. Passing an IDE-flavored transport into the existing testing parameter does not eliminate the second coordinator. Keep the original standalone implementations for the existing VS Code host. Add an explicit IDE-host mode that delegates through the native hardware authority.

The current `SerialConnection` surface has close/data/disconnect but no write API; it is suitable for capture, not a complete replacement for Arduino's interactive serial monitor. Preserve native send/settings behavior. Feed recording from a native byte-stream subscription before text decoding if available. If only transformed strings are exposed, identify the resulting recording as transformed; never claim exact raw bytes.

Native uploads also need observed events in workbench state. A manual native upload may change the device's firmware without using a previously approved workbench artifact. Record what can actually be attributed and invalidate stale agent assumptions. Do not associate the last successful workbench build with a native upload merely because it happened recently.

`ProjectService.attachDevices()` prevents active coordinator replacement, and shutdown owns jobs/devices/processes. Install host-mode bindings before admitting operations. Define whether shutdown detaches from or cancels host-owned work; it must not kill a shared native daemon or another window's operation by accident.

### Native edits and language tooling

`WiringController.replace()` uses native editor edits with undo stops, and its commit path protects document versions/EOL. The host adapter must preserve these transactions before rendering the migrated wiring view. A visually equivalent component with direct file writes would be a regression.

`ArduinoLanguageService.start()` launches a separate language server for the VS Code host. The new host must reuse one native Arduino language-service authority. Check any existing diagnostic/semantic-token workaround against the actual host before dropping it.

### Existing test commands versus fresh acceptance

Keep `npm ci --ignore-scripts`, `npm run check`, `npm test`, VS Code host/packaged checks and document validation as the existing lane. Packaging currently expects a Windows validation Python environment and produces a win32-x64 VSIX. Add desktop-specific staging, inspection and host-test commands instead of renaming these.

`npm run verify` is not a universal fresh-checkout test command: its orchestration depends on local evidence/tool configuration. Inspect and seed fresh evidence before running it. The source includes maintainer reports of extensive testing, but this audit did not rerun those checks. Public withheld records cannot be treated as either fresh passes or proof of test failure.

### Repository organization recommendation

Keep `robotics-workbench` as the reusable product and VS Code baseline initially. Build the pinned Arduino fork in a separate sibling checkout; consume a versioned robotics service/view bundle or carefully pinned workspace artifacts. Avoid copying diverging domain source into the fork. Decide the final monorepo/package mechanism only after the host spike proves the runtime and build boundaries.

Update the architectural decision and affected instructions before implementation. The existing AGENTS file explicitly allows user instructions to override the old no-fork default, so the new direction is authorized; the docs still need reconciliation to prevent future coding agents from following stale scope.
