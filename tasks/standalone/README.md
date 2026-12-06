# Standalone migration backlog

Keep the [original extension task lane](../task-index.json) and its verification records intact. This lane starts from the actual working tree at `67f4a892e5601aabf66d2871e55cb013b8cd48eb` plus existing uncommitted work; the audit describes an earlier snapshot. New desktop work must not change what previously passed in the VS Code lane.

Authority: [migration plan](../../Robotics-Standalone-Migration-Plan.md) sets the target; the [audit](../../Robotics-Repository-Migration-Audit.md) identifies existing seams; [D08](../../docs/architecture-decisions.md) records the scope decision. Use the [standalone design pack](../../Robotics-Standalone-Design-Pack/README.md), [tokens](../../Robotics-Standalone-Design-Pack/tokens/), [validation](../../Robotics-Standalone-Design-Pack/validation/) and [WB screen registry](../../Robotics-Standalone-Design-Pack/docs/02-screen-inventory-feature-coverage.md) for the standalone UI. The [root preview](../../Robotics-Design-Preview.html) is a fixture; the [old UI prompt](../../ROBOTICS-WORKBENCH-UI-MASTER-PROMPT.md) describes the extension. [D01](../../00-START-HERE.md) routes original functional contracts, [D06](../../docs/requirements-and-acceptance.md) defines the requirement IDs, and [D48](../../docs/testing-and-requirement-traceability.md) defines verification. Original component and hardware guarantees still apply.

| Task | Depends on | Acceptance boundary |
| --- | --- | --- |
| [S01](TASK-S01.md) | — | Freeze and verify the VS Code fallback |
| [S02](TASK-S02.md) | S01 | Reproduce pinned Arduino IDE on Windows |
| [S03](TASK-S03.md) | S02 | Connect one native widget to the external companion |
| [S04](TASK-S04.md) | S03 | Open, edit and verify a sketch in the native host |
| [S05](TASK-S05.md) | S04 | Protect native document edits and review transactions |
| [S06](TASK-S06.md) | S04 | Route native and agent hardware through one authority |
| [S07](TASK-S07.md) | S04, S06 | Verify Arduino editing, packages and advanced native parity |
| [S08](TASK-S08.md) | S04 | Make the standalone shell usable on the target display |
| [S09](TASK-S09.md) | S05, S06, S08 | Carry agent context and review through one real workflow |
| [S10](TASK-S10.md) | S05, S08 | Edit components and wiring with stable identity |
| [S11](TASK-S11.md) | S06, S08 | Capture and compare runs from the shared serial stream |
| [S12](TASK-S12.md) | S08 | Read documents and hand off native engineering artifacts |
| [S13](TASK-S13.md) | S09, S10, S11, S12 | Recover interrupted work and expose setup state |
| [S14](TASK-S14.md) | S05, S06 | Rehearse lossless copy, restore and rollback |
| [S15](TASK-S15.md) | S03, S13, S14 | Package a side-by-side Windows desktop build |
| [S16](TASK-S16.md) | S07, S13 | Measure accessibility and sustained performance on the real host |
| [S17](TASK-S17.md) | S07, S14, S15, S16 | Decide pilot readiness and full-parity release separately |

**First standalone-host milestone:** S01–S04 passed for the Windows development workflow. The native editor saved and restored a copied sketch, native Verify reported genuine success and failure, and the widget retained the active compile and companion across a close and reopen. See the [Windows launch and reproduction steps](../../standalone/README.md). Keep agent and companion hardware effects disabled until S06 proves one authority. S05 and S06 are ready for the native conflict and hardware authority work, with shell work in S08 available in parallel. S07–S17 track parity, migration and release.

**Current verification:** S05 passed packaged native conflict protection and live proposal apply/save/undo. S06 passed native Verify and exact-artifact Uno upload, plus live monitor receive/send and plotter display on the runtime-complete package. After a physical disconnect, the monitor recovered on host restart without another upload. S07 has a validated 23-workflow ledger, a packaged-stock comparison, and isolated Uno and ESP8266 compile evidence. S08 passed the packaged shell matrix. S09 passed an OpenCode proposal through native review and observed live Codex completion with no operation receipt for a provider-reported approval block. The task records identify the remaining parity, physical and account gates.

The current source integrates [parts and wiring](TASK-S10.md), [Test and Experiments](TASK-S11.md), and [engineering documents and handoffs](TASK-S12.md). Windows fixture checks cover wiring review and exact-byte writes, the simulated shared serial stream, retained replay, and versioned document citations. The current integrated source still needs packaged acceptance.

The integrated repository regression passed 440 tests and the requirement-evidence check passed. The pinned host compiled and bundled in the Windows packaged layout. See [regression](../../artifacts/standalone/s05-s09-regression-retry.log), [requirement evidence](../../artifacts/standalone/s05-s09-package-check-final.log), and [runtime-complete package hashes](../../artifacts/standalone/s07-package-cq9RQT/package-evidence.json).

**Parallel-ready after prerequisites:** S05 (documents), S06 (hardware) and S08 (shell) have separate work. S07 and S14 can proceed alongside independent view work after their respective prerequisites. S09–S12 can integrate independently after their own prerequisites; only one heavy desktop build and one hardware writer at a time. S15 and S16 can run independently after their dependencies; S17 integrates both.

**Single write owners:** S02 owns upstream pin and dependency lock; S03 owns host composition/RPC registration through integration; S05 owns native document/source editing; S06 owns hardware admission, Arduino/serial bindings and operational authority; S08 owns shell/theme tokens; S14 owns schema/profile migration; S15 owns package identity and staging. Feature owners change their own adapters/views and submit shared changes to the owning task. Root integrator owns integration order, shared contract changes, and the final evidence ledger.

**Coverage routing:** Arduino P01–P23 → S04/S06/S07; providers/context/review P24–P28 → S05/S09; parts/wiring P29–P30 → S10; capture and runs P31–P33 → S11; documents/engineering P34–P36 → S12; setup/recovery/conflicts/windows P37–P41 → S05/S06/S13; data/credentials P42–P43 → S14; layout/accessibility/performance P44–P46 → S08/S16; packaging and maintenance P47–P50 → S15/S17. S07 expands pinned native parity by actual command, and S17 checks every P and WB ID for disposition and evidence.

Keep status separate from evidence (`passed-real-host`, `passed-fixture`, `preserved-unverified`, `failed`, `blocked`, `not-run`, or `not-applicable-with-reason`). Each completed packet needs a D02 record: task ID, requirement IDs, actual changed files, exact command/procedure, result and evidence, remaining gates and limitations. Manual/USB/provider observations are separate from deterministic tests. Store raw private traces locally and link sanitized records here.
