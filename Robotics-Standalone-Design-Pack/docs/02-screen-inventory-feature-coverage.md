# 02 — Screen inventory and feature coverage

Status: required design coverage. This inventory does not assert that each surface currently exists or works in the standalone host.

## Screen registry

Use these stable IDs in implementation tasks, screenshots, fixtures, and bug reports. A screen can be a workspace, dialog, inspector, or native host surface; it does not require a separate route.

| ID | Surface | Main outcome |
|---|---|---|
| WB01 | Workspace and recent projects | Resume or create the correct project |
| WB02 | Sketchbook, files, examples | Open a sketch or example without losing current work |
| WB03 | Code editor and search | Edit and navigate source |
| WB04 | Diagnostics and build results | Locate compiler errors and inspect output |
| WB05 | Board/port/options picker | Select the intended target and configuration |
| WB06 | Boards manager | Install and manage board packages |
| WB07 | Library manager | Find and manage compatible libraries |
| WB08 | Upload operation detail | Follow the actual upload lifecycle |
| WB09 | Debug workspace | Inspect supported debug sessions |
| WB10 | Serial monitor | Observe and optionally send supported serial data |
| WB11 | Serial plotter | Inspect selected signals over time |
| WB12 | Agent conversation/history | Continue an agent task |
| WB13 | Agent context inspector | Understand available and selected evidence |
| WB14 | Proposed changes | Review code/configuration/wiring changes |
| WB15 | Components inventory/details | Find and configure project components |
| WB16 | Wiring canvas | Express intended connections |
| WB17 | Experiments list | Locate captured runs |
| WB18 | Run detail | Inspect data and provenance |
| WB19 | Run comparison | Compare compatible runs |
| WB20 | Datasheet/document viewer | Read linked technical information |
| WB21 | CAD preview | Inspect supported generated geometry |
| WB22 | KiCad/external handoff | Open or export an artifact honestly |
| WB23 | First-run/tool setup | Establish usable local tools |
| WB24 | Providers and CLI settings | Configure agent integrations |
| WB25 | Preferences/keybindings/themes | Customize the environment |
| WB26 | Recovery center | Resolve interrupted or incomplete work |
| WB27 | Conflict resolution | Resolve stale or conflicting edits |
| WB28 | Updates/about/licenses | Inspect version and update status |
| WB29 | Programmer/bootloader tools | Access native board-dependent actions |
| WB30 | Firmware/certificate tools | Preserve supported native device tools |
| WB31 | Native cloud/shared-space surfaces | Preserve or explicitly disposition host capabilities |

## Required states

Each screen specification must identify loading, populated, empty, unavailable, error, and recovery behavior where applicable. “Unavailable” differs from empty: no runs is empty; missing capture capability is unavailable. Hardware screens additionally cover disconnected, busy, reconnecting, unsupported target, and unknown operation outcome.

Dialogs include unsaved-work resolution, missing tool paths, installation progress, destructive removal, credential configuration, restore confirmation, and operation cancellation. Context menus, command-palette entries, shortcuts, and status-bar entry points must resolve to the same command behavior.

## Feature disposition ledger

For every existing extension command and native Arduino capability, implementation must record source, destination screen ID, command identity, preserve/adapt/defer decision, reason, and verification fixture. A deferred or unsupported feature remains visible in the coverage ledger. Do not infer parity from a matching icon or menu label.

Board-dependent features must show capability-sensitive messaging. Debugging, programmers, bootloaders, firmware tools, and ports should not be presented as universally available. Existing native behavior is the baseline to inspect before modifying its affordances.

## Acceptance criteria

- Every source command maps to a destination or explicit approved disposition.
- All WB IDs have an implementation owner and state matrix before their implementation starts.
- Empty states describe how to begin; unavailable states describe the missing prerequisite.
- Screen recordings or screenshots never serve as proof of physical hardware verification.
- Navigation can reach all supported primary workflows without hidden expert-only commands.
- This registry is updated when host inspection identifies additional native surfaces.
