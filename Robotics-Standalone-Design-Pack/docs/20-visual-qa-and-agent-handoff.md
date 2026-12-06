# 20 — Visual QA and coding-agent handoff

Status: executable specification, not a claim that the production application passed. The preview is a deterministic design artifact with fixture data. Repository code, hardware, runtime integrations and packaged desktop behavior require separate verification.

## Implementation order
1. Read README, reference lock, screen inventory, host integration specifications and existing repository instructions. Reconcile instructions that still describe the VS Code extension with the approved standalone migration decision; do not silently change unrelated requirements.
2. Inventory actual reusable components and dependencies. Pin the selected Arduino/Theia baseline. Verify React exports, portals, theme contributions and command lifecycle in a minimal host widget before adopting libraries.
3. Implement semantic tokens and a single theme adapter across host chrome and robotics views. Add typography and icon mapping. Preserve editor preferences.
4. Implement the shared component states and keyboard behavior. Avoid separate near-identical buttons, menus and tables for individual workspaces.
5. Build Code + agent, Wiring + inspector, Experiment detail and Review using realistic fixtures. Compare at 1366×768 before expanding to secondary screens.
6. Connect real services through existing contracts. Preserve document undo, version checks, operation identity, serial ownership and cancellation semantics.
7. Expand screen inventory, recovery states and native Arduino coverage. Test the packaged host and real-device workflows separately.

## Agent coordination
One owner edits tokens, global styles and shared primitives. Workspace agents consume those contracts and edit only assigned paths. Separate read-only reviewers check reference fidelity, accessibility, host integration and hardware truth. A task brief must contain owned paths, input documents, deliverables, dependencies, forbidden assumptions and acceptance criteria. Review findings require exact location, observable impact and reproducible steps. Do not accept a cosmetic score as proof of functional correctness. Checkpoint the commit, changed files, unresolved decisions and next action before context loss.

## Visual test matrix
| Dimension | Required cases |
|---|---|
| Viewport | 1366×768 primary; 1280×720 constrained; 1920×1080 spacious |
| Scaling | Default and 125%/150% effective scaling; actual Windows scaling in packaged app |
| Theme | Dark, light, system preference; forced-color behavior where supported |
| Navigation | Expanded/collapsed sidebar; focus mode; restored layout; reset layout |
| Content | Empty, typical, long names, large tables/logs, malformed data |
| Operations | Pending, running, success, failure, cancelled, unknown outcome |
| Input | Mouse, keyboard only, screen-reader review, reduced motion |
| Connectivity | No board, board present, disconnect, missing tool, offline provider |

Viewport emulation is not proof of operating-system display scaling. Automated accessibility checks do not prove screen-reader usability. A mock operation is not a physical hardware test.

## Fixture specification
Use a local project named `Greenhouse Rover`, an Arduino Uno fixture, a clearly simulated COM3 port, `main.ino`, a moisture sensor and a motor-driver component. Include one disconnected sensor, one wiring validation error, one failed compile, one stale-context item and one uncertain upload outcome in dedicated states. A telemetry fixture must include units, timestamps, sampling gaps and run IDs. Review fixtures include additions, deletions, a rename, unsaved edits and a conflict. Test long paths and long component labels without reducing text to illegibility. Never use actual API keys in fixtures.

## Measurable checks
- No page-level horizontal overflow on the four primary workspaces at supported sizes. Tables, code and canvas may have deliberate local scrolling.
- Primary controls and recovery actions remain reachable when panels are open and text is scaled.
- Normal text reaches WCAG AA contrast target of 4.5:1; large text and relevant non-text controls follow their applicable thresholds. Check actual rendered combinations, including disabled exceptions and chart/background relationships.
- Focus rings are visible; every dialog traps/restores focus appropriately; Escape dismisses only the topmost dismissible surface.
- Canvas interactions have keyboard/text alternatives; charts expose units and a tabular/export path.
- Data colors remain stable across runs and themes; gaps are not silently bridged.
- Applying a change preserves expected undo/version semantics; stale proposals require revalidation.
- Build success, upload success, device response and physical verification are separately labeled.

## Performance and visual regression
Capture initial render, interaction latency, memory, telemetry refresh and hidden-view behavior on the user's target PC. Set release budgets from that baseline; do not advertise performance based on a chart library's benchmarks. Virtualize only when representative data demonstrates need, then verify keyboard navigation. Pause unnecessary rendering in hidden views. Capture deterministic screenshots after fonts/layout settle, with stable fixture IDs and clocks. Compare against reviewed baselines and annotate intentional differences. Test focus and interaction behavior separately from pixels.

## Completion evidence
The handoff must list implemented screens, missing screens, actual commands run, failures and unperformed checks. Attach screenshots or recordings only from authorized non-sensitive fixtures. Report critical defects before polish. A release is blocked by lost edits, incorrect hardware state, inaccessible core actions, invisible failures, or broken native Arduino workflows. Subjective radius preferences are not release blockers.

## Dependency policy
Retain functioning existing libraries where suitable. Radix/shadcn, React Flow, TanStack Table, uPlot, Lucide and Motion are proposed choices, not authorization to install every package. Validate installed versions, licenses, React compatibility, offline packaging and bundle impact. Keep provenance and attribution notices. No external CDN may be required for the desktop app's fundamental UI.
