# 03 — Information architecture

Status: proposed interaction architecture implementing the approved design direction.

## Activity model

The primary activities are Code, Hardware, Experiments, and Documents. Review is a focused destination opened from an agent proposal or source-change entry. The agent is a cross-activity workspace capability rather than a separate application. Settings, recovery, and help occupy secondary navigation.

The top-level project context includes project identity, active board/port, and concise operation state. Details remain available through explicit controls. Build and upload commands use the host command system; duplicate buttons must call the same authority rather than separate implementations.

## Navigation ownership

| Region | Responsibility |
|---|---|
| Activity rail/sidebar | Change work mode and show current location |
| Main area | Editor, canvas, plot, document, or review |
| Contextual inspector | Properties of the currently selected entity |
| Agent area | Conversation and actions tied to the project |
| Bottom utility area | Diagnostics, logs, terminal, serial output as appropriate |
| Status area | Target, connection, and operation summaries |

The standard small-screen layout exposes one secondary panel. Agent context, selected-object properties, and file navigation must not expand simultaneously into four persistent columns. Users can deliberately arrange more panels at larger widths, but Reset layout always restores a readable baseline.

## Entity identity and links

Navigation passes stable entity references: project ID, component ID, file URI plus revision where applicable, run ID, operation ID, and document identity. Display names are labels, not keys. A renamed component must retain its wiring, documentation, and run associations.

Cross-links should offer “Open details,” “Show in wiring,” “Open source,” “Inspect run,” and “Add to agent context” where meaningful. Linking an entity to agent context must be observable and reversible. A UI selection does not automatically grant unrestricted tool execution.

## State preservation

Remember editor tabs, unsaved buffers through host facilities, last activity, canvas viewport and selection, experiment filters, plot channels, and per-activity panel sizing. Persist only appropriate nonsecret UI state. Authentication tokens, complete telemetry payloads, and sensitive prompt contents do not belong in generic layout storage.

Back navigation returns to the prior meaningful destination with its selection restored. Closing a transient inspector restores focus to its trigger. Closing a changed file uses native unsaved-work behavior. Project switching must resolve active operations and unsaved work through the existing lifecycle rather than silently unloading them.

## Command architecture

Every significant action has one command identity, availability condition, disabled explanation, and keyboard/menu exposure. The command palette is an acceleration surface, not the sole discoverability path. Context menus show entity-specific operations; they must not contain an unrelated miniature application menu.

## Acceptance criteria

- Opening an experiment from the agent preserves the originating conversation.
- Moving between Code and Hardware restores each activity's prior working state.
- Board selection remains consistent across visible target controls.
- Opening an inspector does not obscure the only cancel or operation-status control.
- Disabled commands communicate missing prerequisites.
- Focus and back behavior are specified for every transient navigation surface.
- Layout reset affects presentation only and does not alter source, wiring, credentials, or device state.
