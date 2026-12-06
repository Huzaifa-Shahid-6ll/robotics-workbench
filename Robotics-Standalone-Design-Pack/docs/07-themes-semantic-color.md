# 07 — Themes and semantic color

Status: starting values approved; contrast and rendered interaction checks remain required.

## Theme values

| Role | Dark | Light |
|---|---|---|
| Application background | #111418 | #F3F5F7 |
| Main surface | #181D23 | #FFFFFF |
| Elevated surface | #212831 | #FFFFFF |
| Hover surface | #29333E | #E9EEF3 |
| Subtle divider | #303B47 | #DCE2E8 |
| Strong boundary | #647487 | #7B8998 |
| Primary text | #E8EDF3 | #18212B |
| Secondary text | #A9B5C4 | #526174 |
| Interaction accent | #5BD6C5 | #087C70 |
| Text on accent | #111418 | #FFFFFF |
| Selected surface | #173D3B | #DDF3EF |
| Focus | #8CB4FF | #245BCC |
| Success | #74D6A0 | #167443 |
| Warning | #F3C66A | #875900 |
| Error | #FF929B | #B42335 |

Dark is the proposed initial theme; Light and Follow system are equally supported. Theme choice must apply to the whole workbench, including native surfaces through supported host mapping. External applications remain outside this theme contract.

## Semantic rules

Teal indicates interaction emphasis. It never means a physical circuit was verified. Success requires evidence and a label describing the actual completed step. Warning identifies an actionable uncertainty or risk; error denotes failure or a prohibited action. Selected rows use selected surface plus a clear text or boundary treatment, not accent text alone.

Subtle dividers are decorative grouping aids and may not provide sufficient contrast for required control boundaries. Use the strong-boundary role where a boundary is necessary to identify a control. Disabled controls remain distinguishable but must provide a visible explanation when their unavailability blocks a workflow.

Primary filled buttons use an appropriate on-accent foreground tested against their actual fill. Avoid assuming white works on the light teal dark-theme accent. Status badges require separate surface/text combinations; the listed status colors are foreground starting values, not universal fill colors.

## Data and hardware colors

Chart palettes are defined independently and indexed by stable channel identity. Labels, legends, line patterns, and hover values supplement color. A channel should not change color when another is hidden. Missing data is a gap or explicit missing marker, not a zero-valued line.

Electrical net colors are user/domain data. Selection uses an additional outline or halo; validation uses labeled markers. Do not recolor ground, power, or existing user nets merely to match the application theme. Syntax and diff palettes are separate roles. Added/deleted text retains plus/minus or equivalent markers.

## Accessibility and acceptance

- Normal text targets WCAG AA contrast against its actual background; large text and required nontext controls are evaluated under their applicable criteria.
- Status meaning survives grayscale viewing and color-vision differences.
- Focus remains visible on selected, hovered, and error states.
- Both themes cover menus, tooltips, dialogs, scrollbars, charts, canvas labels, and embedded previews.
- Forced-colors behavior is inspected rather than assumed from dark/light theme support.
- Switching theme does not reset activity, selected run, canvas position, or unsaved edits.
- The final report distinguishes computed token contrast from browser-rendered and assistive-technology testing.
