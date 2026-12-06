# 10 — Desktop interaction and accessibility

Status: acceptance specification; no accessibility conformance claim is made by this document.

## Keyboard and focus

All primary workflows must be operable by keyboard. Integrate with native command and keybinding services; do not introduce competing global listeners for existing commands. Retain familiar host behavior where practical. New shortcuts require conflict checks and discoverable labels in menus or tooltips.

Focus follows the user's action. Opening a dialog moves focus to its meaningful initial control. Closing it returns focus to the trigger or a logical surviving element. Opening details from a table preserves the selected row. Switching activity restores useful focus, not an arbitrary first element. Focus indicators remain visible on all themes and states.

Use standard keyboard patterns for tabs, menus, trees, and grids. Arrow-key behavior inside a canvas must be scoped so editing text or moving through a form does not move a node. Escape cancels the innermost transient interaction before closing broader context. Never bind Escape to an ambiguous destructive action.

## Canvas alternatives

Canvas interaction cannot depend exclusively on dragging. Provide a structured components/connections view with selectable entities and editable endpoints. A user should be able to identify a connection, inspect its pins, change or remove it, and read validation without interpreting a visual wire. Zoom and fit controls have accessible names and keyboard commands.

Dragging and connection creation provide an immediate preview and a clear cancellation path. Invalid targets have a reason, not only a red glow. Selection remains distinguishable from hover and focus. A keyboard-focused node should be brought into view without unnecessary animated travel when reduced motion is enabled.

## Assistive information

Use semantic controls and meaningful accessible names. Associate errors and help with their fields. Announce operation changes selectively: started, completed, failed, cancelled, or disconnected. Do not stream every serial line or agent token into a live region. Provide user-controlled access to full output.

Charts need titles, axis units, legends, textual summaries, and access to underlying data where practical. Explain missing or partial data. Complex technical visuals can include a concise description plus a structured inspector instead of an enormous unhelpful image label.

## Desktop ergonomics

Respect native window controls, clipboard conventions, text selection, context menus, and user scaling. Do not disable ordinary copy operations on logs or technical values. Support reduced motion and inspect forced-color behavior. Tooltips supplement labels; they must not be the only route to essential instructions.

## Acceptance criteria

- Complete first sketch, review change, inspect wiring, and inspect a run using keyboard-only interaction.
- No keyboard traps remain in dialogs, canvases, editors, or nested panels.
- Focus remains visible during all meaningful states.
- Increased scaling preserves content and actions without destructive clipping.
- Screen-reader checks cover names, roles, errors, focus movement, and operation announcements.
- Long agent/serial streams do not overwhelm assistive announcements.
- Charts and wiring expose meaningful nonvisual inspection paths.
- Results distinguish automated checks, manual keyboard checks, screen-reader checks, and untested cases.
