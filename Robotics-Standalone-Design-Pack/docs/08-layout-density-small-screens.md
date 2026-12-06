# 08 — Layout, density, and small-screen behavior

Status: proposed geometry. Validate against actual host chrome and display scaling before freezing minimum dimensions.

## Target and composition

Primary validation viewport is 1366 × 768. Also inspect 1280 × 720 and effective reduced workspace caused by UI scaling, window borders, taskbar, and host menus. Do not assume the physical monitor resolution equals usable application content dimensions.

Every activity has one dominant surface. A compact activity rail can replace the expanded navigation sidebar. Standard mode supports one principal secondary panel, such as the explorer, agent, or properties inspector. Opening another secondary surface should replace or temporarily overlay the relevant panel with an explicit return path rather than silently squeezing the main surface.

Proposed layout dimensions: collapsed rail 48 px; expanded navigation 208–240 px; inspector 280–340 px; agent approximately 340–420 px when docked; compact toolbar 36–40 px. These are starting constraints, not mandatory widths at every scale. If the available main area becomes unusable, collapse secondary navigation before shrinking text.

## Per-activity rules

Code prioritizes the editor. Agent and explorer can alternate in the secondary area at narrow widths. Diagnostics and logs open below only when relevant or requested. Hardware prioritizes the wiring canvas with a contextual inspector for one selected entity. Experiments prioritize one readable plot; additional charts stack or use deliberate comparison layouts. Review uses unified diffs at narrow widths and side-by-side only when lines remain usable. Documents retain readable text width; CAD previews maximize the visual artifact.

Canvas floating toolbars use compact groups and avoid covering the selected object where possible. Inspector content scrolls independently while its title and essential actions remain discoverable. Do not place several nested scrolling regions in a small inspector unless their independence is necessary.

## Density and scaling

Offer Standard and Compact density. Density adjusts row height, spacing, and control padding within readable limits; it does not reduce all typography. Comfortable controls can be used in setup flows and primary dialogs. Display scaling and editor zoom remain separate user preferences.

Responsive changes follow measured content fit, not assumptions that a breakpoint implies a phone. The application is desktop software; narrow layouts do not require bottom-tab navigation or touch-only gestures. Keyboard, pointer, and native window behavior remain first-class.

## Persistence and reset

Remember per-activity panel visibility and sizes. Clamp restored sizes when the window is smaller than the saved geometry. Reset layout returns to a documented baseline without modifying domain data. A hidden panel with active work must retain a visible status entry point.

## Acceptance criteria

- At 1366 × 768, all four representative screens expose their primary action and operation status without page-wide horizontal scrolling.
- Increased UI scaling does not hide cancel, close, or recovery actions.
- Long labels and populated data do not push primary controls offscreen.
- Drag resizing respects usable minimums and has a keyboard-accessible alternative.
- No default layout opens four persistent columns.
- Switching activity restores the previous viewport and selection where supported.
- Dialogs fit the available window and scroll their content without losing actions.
