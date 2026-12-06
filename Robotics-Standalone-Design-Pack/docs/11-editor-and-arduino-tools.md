# 11 — Editor and Arduino tools

Status: approved design direction; behavioral specification for implementation. The Arduino/Theia desktop host is the planned foundation, not a verified compatibility claim. Preserve native capabilities until feature-parity tests prove their replacements. This document adds a consistent presentation contract; it does not authorize rewriting working firmware tooling.

## Surfaces and hierarchy

The Code activity contains an editor as its dominant surface. Its optional left explorer exposes sketches, source files, examples, and search results. An optional secondary pane contains Agent or contextual details, never both by default on a small screen. Diagnostics and build output share an initially collapsed bottom region. Build, Upload, board selection, and port selection remain discoverable through toolbar commands and the command palette. Do not duplicate the host's commands with independently maintained state.

Use the shared charcoal/teal theme and typography tokens around the native editor. Preserve editor font, syntax-theme, wrapping, indentation, minimap, and accessibility preferences. Theme mappings must extend native semantic tokens rather than hardcode custom colors into Monaco internals. Tabs show dirty state independently of compilation state; long paths truncate visually but remain available to assistive technology and tooltips.

## Screen contracts

| Surface | Required content | Primary action |
| --- | --- | --- |
| Sketchbook and examples | Search, location, recent projects, example ownership and destination | Open or create writable copy |
| Editor | File identity, dirty state, cursor, diagnostics, selection | Edit and save |
| Board/port picker | Detected device, explicit board identity, port, disconnected state | Select target |
| Boards manager | Package, source, installed version, available version, operation state | Install/update/remove |
| Library manager | Library name, version, source, compatibility information when available | Install/update/remove |
| Board options | Options supplied by the selected board package | Apply selection |
| Build output | Operation ID, target/configuration snapshot, diagnostics, raw output | Navigate to error |
| Debugger | Native supported controls, breakpoints, variables, execution state | Continue/step/stop |

Programmer selection, upload using programmer, bootloader actions, firmware/certificate utilities, preferences, and any supported cloud/shared-space features require explicit parity entries. Do not silently omit a feature because the robotics extension did not expose it. Hardware-dependent capabilities may be unavailable; explain the reason and offer the relevant setup action.

## Interaction rules

Board options belong to the selected target configuration. Changing a board refreshes applicable options and invalidates incompatible selections visibly. Build and upload summaries retain the configuration actually used, even if the user changes the current target afterward. Upload labels must include the chosen device/port where ambiguity exists.

The host owns language-server lifecycle, editor documents, diagnostics, and debugger integration. Custom screens issue host commands through an adapter. A second Arduino language server must not be started merely to populate a custom view. File edits use host document transactions so undo, dirty state, version checks, and external changes remain coherent.

At 1366 × 768, opening the agent can collapse the explorer while preserving its selection. Closing the agent restores the previous layout only if the user has not subsequently rearranged it. No forced layout changes during compilation. Output autoscroll pauses when the user scrolls away and exposes a Jump to latest control.

## States and recovery

Include no project, read-only example, missing toolchain, unsupported debugger, package index unavailable, installation in progress, installation failed, disconnected port, and compilation errors. Keep successful build output distinct from successful upload and from observed physical behavior. Cancelling a package operation must display the backend's actual outcome; do not claim rollback if it is unverified.

## Acceptance criteria

- Native sketch edit → compile → upload remains usable without opening the agent.
- Open/save/undo, diagnostics navigation, examples, board options, and package managers have parity evidence.
- A long board name and path remain usable at 125% scaling on the target display.
- Keyboard users can select a target, build, navigate a diagnostic, and return to editing.
- Switching activities does not discard unsaved documents or reset debugger state.
- Native and custom surfaces agree on board, port, theme, and operation status.
- Unsupported features are labeled with a reason, never simulated as working.
