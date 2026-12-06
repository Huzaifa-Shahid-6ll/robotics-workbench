# 05 — Design token contract

Status: approved starting palette and dimensions; runtime mapping and contrast verification are pending.

## Source and ownership

`../tokens/design-tokens.json` is the machine-readable starting source. Implement a token adapter into supported host theme registration and component variables. Do not inject arbitrary global CSS that overrides unrelated host widgets. Native host role names and registration requirements must be checked against the pinned Arduino/Theia version.

Tokens express purpose. Components consume `text.primary`, `surface.main`, `interaction.accent`, and `status.error`, not literal color values. Theme changes replace semantic values without changing component markup. Domain palettes such as chart series, electrical wiring, and syntax highlighting are separate namespaces.

## Core scales

Spacing uses 4, 8, 12, 16, 24, and 32 px. A 2 px optical adjustment is permitted only with a documented component reason. Standard controls are 32 px high; comfortable controls 36 px. Standard table rows are 36 px; compact rows 30 px. Text inputs and action buttons within a group share height.

Corners use 6 px for controls, 8 px for panels, and 12 px for dialogs. Circular status indicators and actual icon-only circular controls are exceptions with meaningful roles. Avoid arbitrary per-screen radii. Border thickness is normally 1 px; focus uses a clearly visible 2 px indicator with enough separation from the control boundary.

Type roles: body 14 px (minimum for primary interface text); secondary 12–13 px; workspace heading 18–20 px; editor default 14 px, user-configurable. Font families use local bundled assets when approved and available, with system fallbacks. Do not add runtime network dependence for typography.

Motion durations are 100 ms fast, 160 ms standard, and 220 ms spatial. Gesture tracking, drag operations, and incoming data updates remain immediate. Reduced-motion preference resolves spatial durations to zero while retaining state indicators.

## Token extension process

Before adding a token, identify the missing semantic role, inspect existing tokens, and document the owning component. Add both light and dark values. Include interaction states and high-contrast mapping where relevant. Avoid tokens named after a reference product; `attioGray` and `githubGreen` would bind implementation to inspiration instead of purpose.

Theme colors do not determine electrical net colors. Selected wire emphasis must remain distinguishable from net identity. Chart colors must be stable by channel identity and supported by labels or line patterns. Diff additions/deletions use dedicated tokens and textual markers.

## Verification and acceptance

- A search for literal colors in new components yields only approved token definitions or documented domain exceptions.
- Both theme objects expose the same semantic keys.
- Token changes update all four representative screens without per-screen patching.
- Body text, secondary text, focus, control boundaries, and semantic states receive contrast checks against actual adjacent surfaces.
- Host theme switching updates native and custom surfaces coherently.
- User editor-font and zoom settings remain effective.
- Missing custom tokens fail visibly during development rather than silently producing transparent or unreadable controls.
- Density is a deliberate user preference; it does not shrink text indiscriminately.
