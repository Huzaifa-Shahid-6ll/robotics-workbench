# Robotics Workbench: Standalone Migration Plan

Prepared 7 November 2026. Status: researched architecture and execution plan; repository-specific audit pending.

## 1. Decision and scope

Build a standalone robotics IDE by starting with a pinned Arduino IDE release, retaining its Arduino functionality, and adding a thin host integration layer for the tested robotics product. Preserve the existing VS Code extension as a working baseline and fallback during migration. Do not rebuild firmware tooling, language services, or the editor merely to gain control of layout.

This recommendation minimizes feature-parity reconstruction risk; it is not a measured promise that this fork will be the fastest implementation. A compatibility and ownership prototype must earn the final choice. If it fails, escalate through the alternatives in section 9 rather than discard the tested extension.

The user confirms the existing extension is built end-to-end and tested. Treat that as the existing product baseline, not an unfinished prototype. No extension repository, VSIX, commit, test report, or executable was inspected in this research session. Exact paths, compatibility, effort, and reuse percentages remain unknown. The user selected sharing a GitHub link; the actual URL is still needed.

Required end state:

- All capabilities of the selected current Arduino IDE baseline remain available, including uncommon and board-dependent workflows.
- All existing robotics/agent functionality remains available and connected to the same project and operation state.
- A standalone window supports manual coding as well as agent-assisted work.
- The interface is comfortable on a 1366×768 Windows desktop; preserving features does not require displaying them all simultaneously.
- Standard Arduino source, native engineering artifacts, local CLI/subscription integrations, and historical evidence remain usable.
- No mascot; functional visual assets and motion may be reused or adapted.

Not authorized by this planning task: code changes to the user's project, real hardware operations, publishing, account changes, or purchases. Real-device validation is a later explicit execution step on a selected test setup.

## 2. Research coverage and confidence

Six specialist agents examined six initial tracks, followed by six focused follow-up investigations. The root integrated findings and checked primary sources. These are twelve investigations, not twelve simultaneously running agents or fifty independent reports.

| Initial track | Follow-up track |
|---|---|
| IDE foundation alternatives | Failure escalation and fallback decision tree |
| Host architecture and extension compatibility | Data, credentials, multiple windows/projects, rollback |
| Arduino parity and hardware semantics | Representative equipment and test-status matrix |
| Desktop UI and layout integration | Comparative usability evaluation |
| Windows build, distribution, upstream maintenance | External-service and application-identity constraints |
| Independent migration challenge and test strategy | First implementation backlog and dependencies |

Evidence classes used throughout: **verified upstream documentation/source**, **user-reported current product status**, **proposed engineering decision**, and **requires repository/runtime proof**. None of the research constitutes a passing build, extension-host test, hardware test, or measured performance result.

### Upstream findings that materially change the plan

Arduino IDE uses Theia/Electron and an Arduino CLI daemon. This supplies much of the desired IDE foundation. Its documentation describes separate frontend/backend processes and pinned CLI protocol compatibility. Reuse that composition before considering a new IDE assembly. [S1]

Inspected `main` manifests identify development version 2.3.11, Theia 1.57.0, and Node >=18.17.0 <21. These are observations of `main`, not the final migration dependency pin. Research identified the 2.3.10 release as the stable candidate to verify. Inspect the selected release commit itself before setting up tools; do not combine release code with assumptions drawn from a newer branch. The user's Node 24 environment cannot simply be assumed compatible with the inspected engine range. [S2–S4]

Current Theia documentation describes ESM extension support from 1.72 and experimental Perspectives from 1.74. These cannot be assumed available in the older framework observed in Arduino's source. Test the actual extension and choose a compatible build or adapter; do not upgrade the entire framework merely to obtain a convenient layout API. [S5–S6]

Theia provides both runtime VS Code-extension hosting and compile-time native contributions. A native contribution can bridge services and layout unavailable through the portable extension API. Neither approach guarantees the existing VSIX works unchanged. [S7]

## 3. Architecture to prove

Keep domain behavior independent of UI host. The exact package names below are proposals, not existing repository paths.

| Proposed boundary | Owns | Must not own |
|---|---|---|
| Robotics domain/core | Project identity, components/nets, provenance, operation contracts, context snapshots | VS Code or Theia UI imports |
| Provider adapters | Supported CLI/API sessions, events, permission requests, cancellation mapping | Hardware access bypassing the operation coordinator |
| Arduino host adapter | Native board/configuration state, compile/upload integration, document edits, host services | A second conflicting source of board/port truth |
| Robotics application service | Context assembly, receipts, artifacts, recordings and feature coordination | Window-specific layout or direct renderer privileges |
| Desktop views | Code/Hardware/Test/Artifacts layouts, conversations, review, accessible interactions | Creating success receipts or inferring physical verification |
| Existing VS Code host adapter | Preserves old-host behavior during migration | Fork-specific dependencies |

Likely reusable candidates: pure schemas, domain rules, provider protocols, parsing, experiment queries, context assembly, and host-independent UI components. Audit imports and side effects before declaring them portable. Likely adaptation points: `vscode` imports, `acquireVsCodeApi`, resource URIs, commands, edits, diagnostics, settings, credentials, process lifecycle, and theme variables.

Define small host ports only where actual dependencies require them: documents, views, commands, settings, credentials, lifecycle, and Arduino operations. Do not build a broad imitation of the VS Code API.

### One hardware authority

Prefer delegating through the existing Arduino backend and monitor services. Put robotics receipts/arbitration around that path. If an alternative ownership design proves necessary, every native toolbar/menu and agent operation must route through the same tested authority.

One authority does not mean one board globally. Different boards may operate independently; the same target/probe cannot have conflicting owners. Multiple displays of the same serial data should subscribe to the same stream. Account for physical identity, transport/protocol, reset/re-enumeration and application/bootloader ports, not just a project-local device ID.

Coordinate native upload, agent upload, serial monitor, serial plotter, recording, debugger, programmers, firmware updating, and certificate tooling wherever they contend. Do not replace board recipe behavior with a generic delay or hardcoded COM-port assumption. Preserve operation gaps and outcomes truthfully. [S8]

Service startup must not occur independently for each renderer. If retaining the existing companion process best preserves tested behavior, let the backend supervise/attach to it through a defined protocol. Prove cross-window and cross-application ownership before allowing concurrent writers. Do not merge the companion into the backend and simultaneously leave the old scheduler running.

### Context and history

Native board selection must update the agent's observable context. Agent file edits must respect current document versions and unsaved buffers. Historical runs retain their build/artifact/target/design identities. A layout switch must not erase the selected interval or agent draft. The agent's completion is not upload success; a successful upload is not verified robot behavior.

## 4. Feature preservation inventory: 50 aspects

This is a planning inventory, not a claim that every row has been verified in a chosen release. Expand it using the actual baseline's menus, commands, settings, bundled modules, and test suite. Record each as inherited unchanged, wrapped, modified, or blocked; test status is separate.

| ID | Aspect | Required preservation/proof |
|---|---|---|
| P01 | Sketch lifecycle | New/open/recent/save/save-as/reopen and normal sketch-folder semantics |
| P02 | Multi-file projects | `.ino`, `.h`, `.cpp`, recursive source/data conventions and external edits |
| P03 | Editing | Undo/redo, dirty buffers, find/replace, shortcuts and formatting |
| P04 | Language intelligence | Completion, navigation, diagnostics and target-dependent refresh |
| P05 | Examples/sketchbook | Bundled, board and library examples; existing local sketchbook |
| P06 | Board selection | FQBN, options and selected package version; native/robotics views agree |
| P07 | Discovery | Missing metadata, duplicate-looking devices and reconnect/re-enumeration |
| P08 | Board packages | Install/update/remove/downgrade and third-party indexes |
| P09 | Libraries | Search, versions, dependencies, ZIP/manual paths supported by baseline |
| P10 | Verify/build | Errors, warning/verbosity preferences, cancellation and size reporting |
| P11 | Build outputs | Exported compiled artifacts and actual uploaded artifact fingerprints |
| P12 | Serial upload | Board recipe/reset behavior and correct selected target |
| P13 | Network upload | Protocol/address/custom-field behavior and credential prompts |
| P14 | Programmer upload | Distinct programmer selection and Upload Using Programmer |
| P15 | Bootloader | Burn Bootloader capability and effect-specific invocation |
| P16 | Serial monitor | Transport options, baud/line endings, send, timestamps and scrolling |
| P17 | Serial plotter | Existing protocol/display behavior and shared stream ownership |
| P18 | Debugger | Supported board/probe workflows, debug configuration and cleanup |
| P19 | Firmware updater | Existing supported devices and overwrite consequences |
| P20 | Certificate uploader | Existing supported-board/certificate workflow |
| P21 | Cloud sketchbook | Authentication, pull/push, conflicts and offline behavior |
| P22 | Shared sketches | Existing account-dependent shared-space capability |
| P23 | Preferences | Theme, zoom, locale, paths, proxy and keyboard configuration |
| P24 | Provider integrations | Existing supported local CLI/API providers and sessions |
| P25 | Context provenance | Available vs supplied/retrieved sources; versioned references |
| P26 | Agent conversation | Streaming, drafts, errors, interruption and session identity |
| P27 | Permissions | Supported provider approval/cancellation semantics |
| P28 | Change review | Proposed vs applied changes, undo conflicts, user-edit preservation |
| P29 | Components | Identity, pin metadata, units, unknown values and dependencies |
| P30 | Intended wiring | Nets, visual layout, validation and physical-observation separation |
| P31 | Capture | Recording ownership, bounded data flow, gaps and disk failures |
| P32 | Run detail | Artifact/target/revision provenance and immutable selections |
| P33 | Comparison | Time bases, units, missing samples and series readability |
| P34 | Documents | Versioned citations, extraction/OCR limitations and originals |
| P35 | KiCad handoff | Native file integrity, external edits and regeneration conflicts |
| P36 | Scripted CAD | Source/artifact identity, units, stale previews and export |
| P37 | Tool readiness | Version/path detection, auth vs capability, optional-tool fallback |
| P38 | Onboarding | Existing-sketch opening without forced conversion/account setup |
| P39 | Recovery | Unknown outcomes, retained evidence and no automatic physical replay |
| P40 | Conflict resolution | Base/current/proposed versions and scoped resolution |
| P41 | Multi-window | Project boundaries, shared service lifetime and device arbitration |
| P42 | Data migration | Consistent snapshots, hashes, schema compatibility and cutover |
| P43 | Credentials | Supported host/provider stores; no secret database copying |
| P44 | Small-screen layout | Primary work area, optional panels, focus and zoom |
| P45 | Accessibility | Keyboard, theme contrast, readable state, chart/canvas alternatives |
| P46 | Performance | Startup, idle/load memory, serial rendering and panel disposal |
| P47 | Packaging | Native module ABI, assets, tools, plugins, offline launch |
| P48 | App identity | Profiles, update feeds, file associations, protocols, uninstall |
| P49 | Maintenance | Upstream replay, pinned dependencies, vulnerability response |
| P50 | Licensing/branding | Notices, bundled dependencies, distinct identity before distribution |

No feature is silently removed because it is uncommon. External-account or equipment-dependent capabilities may be preserved but unverified. That status prevents a full-parity claim; it does not automatically prevent a clearly scoped personal pilot.

## 5. Delivery phases and gates

### Phase A — Freeze and inventory

Inputs: repository URL, tested branch/commit, existing test commands/results, current package/VSIX if available. Record known limitations without reopening every passing feature as a redesign project. Preserve the tested baseline and lockfile.

Outputs: extension API/import inventory; current feature matrix; storage/config/credential map; release baseline manifest; migration risk register. Establish explicit paths after inspection.

Gate A: every existing feature and host dependency has an owner and disposition. No estimates of percent reuse without evidence.

### Phase B — Reproduce upstream

Choose exact Arduino release and commit. Build it unchanged, package for Windows, and record dependencies/checksums. Use the selected revision's build instructions and CI configuration. Avoid global Node changes; isolate build tooling. A compatibility build does not settle the security support status of shipped runtimes. Track runtime modernization separately. [S1–S4, S9]

Retain three identifiable artifacts: U = unmodified upstream; F0 = custom build with robotics disabled; F1 = robotics enabled. Compare U to F0 for fork regressions, F0 to F1 for integration regressions. The existing extension remains a fourth reference for robotics behavior.

Gate B: reproducible development and packaged launch, ordinary Arduino workflows intact. Failure blocks feature migration until the baseline is understood.

### Phase C — Host compatibility spike

Try the packaged extension in the actual pinned application. Exercise activation, commands, views, webviews, custom editors if used, workspace edits, diagnostics, configuration, secrets, terminals, native modules, subprocesses, cancellation and reload. Installation and a rendered panel are insufficient.

Classify each failure: packaging/module format; unsupported API; host semantic difference; unavailable Arduino integration; existing product defect. A compatibility build may fix loader issues; it cannot implement an absent API. Keep missing native seams in a small Theia/Arduino contribution.

Gate C: real project, board selection and document state reach robotics views accurately. No major framework upgrade unless a required primitive demonstrably needs it.

### Phase D — Prove one complete engineering workflow

Use a copied project and deliberate test hardware:

1. Select target and options in native Arduino controls.
2. Observe identical state in robotics UI/context.
3. Ask an existing provider for a bounded edit.
4. Review actual host changes with dirty-buffer/conflict protection.
5. Compile through the shared execution path.
6. Upload the identified artifact to the selected target when the test is authorized.
7. Reacquire serial monitoring and record actual output.
8. Link recording to operation, artifact and design/source revision.
9. Restart; recover evidence without repeating physical actions.

Gate D: actual host logs, operation IDs, artifact digest, target identity and recording references prove continuity. Also test contention from native and agent entry points. A second independent CLI hidden behind a synchronized label fails this gate.

### Phase E — Prove the layout improves use

Prototype Code, Hardware, Test, and Documents/CAD activities. Keep one main canvas, a contextual inspector, and optional agent panel. Preserve a familiar Arduino-style layout/fallback and command discoverability. Avoid presenting unrelated controls permanently.

The activity concept does not depend on the new experimental Perspectives API. Use available pinned shell/widget contributions and a small replaceable layout adapter. Preserve restored user layouts rather than resetting them on every activation. Translate theme tokens deliberately. [S6–S7]

Compare the same tasks in the tested extension and candidate. Use upstream as the reference for ordinary Arduino workflows, not as a competitor expected to perform robotics features. Record completion, mistakes, obscured controls, panel switching, context loss and readability at 1366×768. Measure startup/memory separately. Establish numerical thresholds from actual baseline data, not invented benchmark claims.

Gate E: no core task becomes unreachable at small dimensions or zoom; the user finds the new layout meaningfully better; no critical workflow regression. If not, adjust layout before migrating every view.

### Phase F — Migrate feature families

Order: agents/context/review; components/wiring; telemetry/experiments; documents/KiCad/CAD; recovery/settings/onboarding. Migrate shared models once, not separately for each view. Preserve old-host CI while the bridge is active. Integrate each family before assigning work that depends on it.

Gate F: all existing feature acceptance tests have equivalents in the new host, with real-host evidence and explicit limitations. No frontend fixture is treated as proof of CLI/device behavior.

### Phase G — Data, packaging and maintenance rehearsal

Use an isolated application identity/profile/update strategy before daily use. Begin with a manual-install package if sufficient for personal use; an auto-update service is not required for the pilot. Verify clean install, side-by-side operation, uninstall preservation and packaged native dependencies.

Perform data migration and rollback rehearsal, then apply one representative upstream patch in a disposable branch. Track changes to upstream files by purpose and removal condition. Separate branding, host integration, UI, schema and dependency changes so conflicts are understandable.

Gate G: the application can be installed and removed without harming stock Arduino/VS Code; evidence survives migration; no unknown update endpoint can replace it; maintenance is demonstrated rather than assumed.

## 6. Data and credential migration

Treat project source, mutable database, immutable artifacts, caches, layout preferences and secrets as different classes. Preserve stable project/evidence IDs. Rebuild caches and layout state when necessary; never regenerate historical measurements.

If SQLite is used, employ a consistent supported backup/snapshot process rather than copying only a live database file. Synchronize the snapshot boundary with artifact finalization so receipts cannot point to missing data. Stage in a new directory, verify schema/counts/references/hashes, and activate only after validation. [S10]

Export nonsecret application-owned host state through supported APIs when available. Do not copy opaque encrypted VS Code stores. Provider-managed login stays provider-managed; test supported reuse or reauthenticate. Generate fresh local IPC secrets, ownership epochs and endpoints. Do not restore process IDs, device leases, queued uploads or approvals as live state.

Test interruption during each migration phase, active recordings, corrupt/missing artifacts, low disk space, read-only paths, Unicode/UNC/junction/case variants, duplicate project IDs and unsupported newer schemas. Original data stays usable until validated cutover.

Rollback before new writes can reactivate the original compatible copy. After new writes, preserve/export new evidence first; a stale backup cannot simply replace it. Never open a newer schema with an older writer unless compatibility is proven. Software rollback does not reverse firmware or physical wiring.

## 7. Validation and equipment

Use explicit statuses: passed-real-host, passed-fixture, preserved-unverified, failed, blocked, and not-applicable-with-reason. Keep implementation and verification status separate. Mocks cannot prove USB reset behavior, a debugger probe, OAuth callbacks, or hardware results.

Available Uno testing can validate representative edit/build/serial-upload/monitor flows. It does not prove all supported Arduino boards or debugging. Broader coverage needs representative native-USB, network-upload, programmer, debugger and firmware/certificate-capable devices or credible existing test infrastructure. Record missing equipment; do not require purchases merely to write the plan.

Personal pilot acceptance: primary existing workflows pass, no source/evidence loss, correct ownership, package isolation, and visible limits for unverified features. Full-parity acceptance: every requirement is accounted for and applicable behavior is validated to the stated scope. External-service blocks remain explicit, not silently waived.

Compare compiler outcome/configuration/diagnostics and artifact provenance. Do not demand byte-identical builds unless reproducibility under those inputs and paths is established. Always identify the actual artifact uploaded.

## 8. External services, distribution and maintenance

Cloud functionality requires special attention. Keeping source code does not prove a rebranded application's identity, callbacks or credentials are accepted by an external service. Preserve the feature and test authorized login/sync paths; document any blocked configuration before claiming all-feature parity.

Existing CLI subscriptions are not generic API credits. Reuse supported provider authentication/interfaces; do not scrape tokens, impersonate another client, or infer that a subscription covers every API route. Preserve user permissions and truthful capability reporting.

Audit app ID, display name, profile directories, single-instance locks, URI schemes, file associations, updater feed, installer identity and uninstall paths. Forking source does not grant Arduino signing keys or update infrastructure. Do not change normal file associations silently in a pilot.

Arduino source identifies AGPL licensing; trademark policy distinguishes software reuse from branding. Retain notices and inventory bundled components. Review applicable source-distribution obligations before sharing a binary and use a distinct product identity. This is a planning dependency, not a legal conclusion about a future combined distribution. [S11–S12]

Old dependency pinning solves reproducibility, not lifecycle security. Assess development toolchain versus shipped runtime separately. Maintain a defined path for upstream security updates; do not freeze obsolete runtime dependencies indefinitely merely because the first build succeeded.

## 9. Fallback decision tree

| Failure class | First response | Escalation condition |
|---|---|---|
| Loader/module target | Tested compatibility VSIX build | Required behavior still unavailable |
| Missing extension API but native service exists | Narrow host adapter/native contribution | Broad unrelated internals require patching |
| Isolated upstream defect | Small contained backport with regression proof | Depends on a chain of framework changes |
| Required framework/runtime primitive absent | Coherent version upgrade spike | Arduino features regress without bounded repairs |
| Existing composition blocks viable upgrade | Compare clean Theia composition with ported Arduino modules | Cannot preserve full baseline without unacceptable rebuild |
| No candidate passes parity/ownership | Pause standalone cutover; keep tested extension | Resume only with an evidence-backed solution |

Custom Electron plus an editor remains a possible long-term architecture, but does not satisfy the fastest full-parity objective by itself. Never reinterpret a failed migration as permission to drop required Arduino capabilities.

## 10. First implementation backlog

Task names and outputs are proposed; exact code paths follow repository inspection.

| Task | Depends on | Output and acceptance |
|---|---|---|
| M01 Freeze tested extension | Repository access | Commit/VSIX/lockfile/test evidence identified |
| M02 Inventory host API usage | M01 | Every actual host dependency classified |
| M03 Inventory data and processes | M01 | Storage, credentials, CLI/process and ownership map |
| M04 Pin Arduino release | None | Exact tag/commit and dependency manifest |
| M05 Build unchanged baseline | M04 | Development plus packaged Windows launch |
| M06 Establish parity inventory | M01,M04 | Requirements with reproducible procedures |
| M07 Probe extension loading | M02,M05 | Activation/module/native-dependency results |
| M08 Prove document/board bridge | M07 | Correct live project, board and buffer state |
| M09 Define ownership contract | M03,M08 | Native/agent entry points mapped to one authority |
| M10 Integrate compile and monitor | M09 | Shared configuration and contention fixtures pass |
| M11 Run deliberate upload journey | M10 | Actual target/artifact/result/capture linkage |
| M12 Test crash and rollback | M03,M11 | No replay; original project/evidence preserved |
| M13 Compare small-screen layouts | M08 | Recorded task comparison, not only screenshots |
| M14 Decide migration route | M06–M13 | Written proceed/adapt/pivot decision with evidence |

Do not assign M11 before ownership is established. Do not begin mass screen migration before M14. Do not estimate the full calendar until M02/M05/M07 reveal compatibility and build friction.

## 11. Coding-agent coordination

Use a root integrator and bounded workers with file/worktree ownership. On the user's 16 GB machine, begin with three implementation workers and only one heavy integration build/host test session; increase concurrency only if measured resources permit. Research parallelism does not justify parallel hardware writers.

Root owns dependency pins, shared contracts, migrations, merge order, and the final acceptance ledger. Workers may inspect shared code but must request changes outside their exclusive write scope. An independent reviewer examines integrated behavior and evidence using a freed worker slot. Avoid nested uncontrolled delegation.

Every task packet includes: exact baseline, objective, dependency IDs, relevant specs, writable paths, forbidden scope, discovered commands, required fixtures/evidence, and stop condition. Every handoff includes actual changes, tests run, limitations and the next action. Compaction/restarts recover from files and current Git state, not conversation memory alone.

Required project artifacts: baseline manifest; feature-parity matrix; host API compatibility matrix; architecture decision; process/ownership contract; migration/rollback procedure; test evidence ledger; patch inventory; package identity manifest; and concise execution backlog. Generate only repository-specific documents missing from the existing pack. The previous VSCode-specific UI execution prompt must not be applied unchanged to the standalone host; revise its host assumptions after the architecture gate.

## 12. Decisions still needing user or repository input

Immediate: provide the GitHub repository URL and tested branch/commit. If private access fails, a source ZIP excluding credentials and dependency caches is sufficient for the audit.

Later, only when required: confirm actual connected test boards/probes; confirm whether Arduino Cloud is used and accounts can be tested; choose final product identity before packaging distribution; decide whether to share the fork beyond personal use. Preserve Cloud and other baseline features in scope even if they are not part of the first personal test session.

No naming, visual redesign, new paid service or hardware purchase decision is required to begin the read-only repository audit.

## Primary source register

Accessed 7 November 2026. Mutable `main` URLs are research pointers; implementation must record immutable commit URLs.

- S1 — Arduino development architecture and build guide: https://github.com/arduino/arduino-ide/blob/main/docs/development.md
- S2 — Root package and engine range: https://github.com/arduino/arduino-ide/blob/main/package.json
- S3 — Arduino/Theia package composition: https://github.com/arduino/arduino-ide/blob/main/arduino-ide-extension/package.json
- S4 — Release candidate and release inventory: https://github.com/arduino/arduino-ide/releases/tag/2.3.10 and https://github.com/arduino/arduino-ide/releases
- S5 — Theia VS Code-extension authoring: https://theia-ide.org/docs/authoring_vscode_extensions/
- S6 — Experimental Perspectives: https://theia-ide.org/docs/perspectives/
- S7 — Theia extension mechanisms: https://theia-ide.org/docs/extensions/
- S8 — Arduino platform recipes and transport behavior: https://docs.arduino.cc/arduino-cli/platform-specification/
- S9 — Windows/build workflow: https://github.com/arduino/arduino-ide/blob/main/.github/workflows/build.yml
- S10 — SQLite backup semantics: https://sqlite.org/backup.html
- S11 — License: https://github.com/arduino/arduino-ide/blob/main/LICENSE.txt
- S12 — Arduino branding policy: https://www.arduino.cc/en/trademark/
- S13 — Feature inventory starting point: https://docs.arduino.cc/software/ide/
- S14 — Monitor transport: https://docs.arduino.cc/arduino-cli/pluggable-monitor-specification/
- S15 — Sketch structure: https://docs.arduino.cc/arduino-cli/sketch-specification/
- S16 — Firmware/certificate tooling: https://docs.arduino.cc/software/ide-v2/tutorials/ide-v2-fw-cert-uploader/
- S17 — Cloud synchronization: https://docs.arduino.cc/software/ide-v2/tutorials/ide-v2-cloud-sketch-sync
- S18 — Narrow Theia backports: https://theia-ide.org/docs/consume_theia_fixes_master/

Source findings support feasibility and constraints. The task decomposition, test gates, ownership design and proposed layouts are project-specific engineering judgments that still require implementation evidence.

## Appendix A — Concrete comparison and failure procedures

### Five usability journeys

1. Resume an existing sketch, identify target, find an intentional compile error and build after correction.
2. Change a sensor pin, review changes, compile and locate the intended upload action without accidental execution.
3. Resolve a connection question using wiring plus a datasheet; retain a deliberately unresolved fact as unknown.
4. Find an anomalous interval in a saved recording and compare units, gaps and firmware identity with another run.
5. Recover after a simulated provider disconnect or stale preview and inspect an unknown upload result without replay.

Give each environment familiarization time and rotate test order. Record actual task duration separately from tool/network waits, errors, panel toggles, external-app switches, assistance, context loss, and the user's confidence/ease rating. Repeat in another session. For Arduino-only missing features, record unavailability or explicit external-tool steps rather than inventing native functionality. The result is evidence for this personal workstation, not a general usability benchmark.

Immediate no-go: lost edits, wrong-target behavior, false success, inaccessible required controls, or hidden uncertainty. Revise if basic coding/building repeatedly regresses or activity changes lose context. Proceed when core Arduino work remains usable and robotics journeys reduce unnecessary steps or improve correct interpretation, with the user's preference confirmed after use.

### Representative test execution

| Layer | Example cases | What the evidence proves |
|---|---|---|
| Mock/fixture | Delayed monitor release, concurrent requests, ambiguous port, changed bootloader address, interrupted operation | Coordination under modeled conditions only |
| Real tools without board | Compile success/error, libraries/cores in isolated configuration, formatter, examples, artifact export | Actual tool and host integration |
| Available Uno | Deliberate upload, serial read/write, monitor/upload handoff, ordinary unplug/reconnect, external port contention | Behavior on recorded board/driver/OS only |
| Additional equipment | Native-USB re-enumeration, network upload, programmer, probe, firmware/certificate tooling, multiple boards | Those specific physical capability paths |
| Authorized accounts | Cloud login, pull/push/shared-space behavior and provider sessions | Those actual account/service integrations |

Do not deliberately interrupt flashing merely to obtain a failure screenshot. Use deterministic failure simulation first. If no known original firmware artifact exists, do not promise to restore whatever was on the board before testing.

An acceptance record should include separate execution status, outcome, evidence class, baseline identity, capability scope, reason and artifact links. A mock pass and a missing physical test remain two records.

### Ownership and recovery edge cases

- Start old host and fork together: ownership conflict must be explicit; neither silently assumes sole access.
- Open two projects targeting the same board: arbitration uses physical/transport identity, not only project-local identifiers.
- Kill service, then reconnect a stale renderer: reject stale ownership epochs and do not replay queued mutations.
- Close one window while another captures: preserve the shared service according to actual active leases/jobs.
- Project A requests Project B's artifacts/events/cancellation: enforce scope at the service boundary.
- Import a saved conversation with pending approval/tool calls: restore inert history, not live permissions.
- Import changed executable paths or endpoints: do not execute or transmit automatically.
- Detect a provider-account mismatch: do not silently resume against a different account.

### First milestone success statement

A correct milestone report would say: “The experimental packaged host preserves the baseline Arduino workflow on the tested configuration; one existing provider performs edit/review/compile and a deliberately authorized Uno upload with shared serial recording. The listed API, hardware and account cases remain unverified.”

It must not say “all Arduino functionality is verified” merely because a panel loads or an Uno sketch uploads.
