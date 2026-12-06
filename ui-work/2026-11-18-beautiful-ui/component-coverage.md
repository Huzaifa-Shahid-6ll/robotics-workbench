# Component coverage

All 21 components are imported from the pinned upstream source and mounted by the project Dev UI. Run `npm run dev:ui` and open http://127.0.0.1:4173. `npm run build:ui` produces the offline catalog in `artifacts/beautiful-ui/`. Runtime dependencies and React 19 stay in the existing webviews workspace; the source does not require a Next.js host. Compiler packages are build-only. Existing locked package versions were not upgraded.

| Component | Available in Dev UI | Live workbench disposition |
| --- | --- | --- |
| Loading State | Drive, Dots, Orbit, Surfer/fallback | Agent retained-state refresh, with a supplied label. Local display elapsed time is not an operation receipt. |
| Thinking | Steps, Reasoning, Search, Coding | Catalog fixture. Never expose a canned trace as provider reasoning or a real tool result. |
| Streaming Text | Interactive source/follow-up treatment | Catalog fixture. Preserve the actual provider message stream and its completion state. |
| Approval Card | Local multi-question interaction | Catalog fixture. Existing one-time, expiring, revision-scoped application approvals remain authoritative. |
| Tool Chips | Expandable activity and diff chips | Actual observed agent activity. Stable activity IDs separate repeated labels; supplied facts appear immediately and collapsed details are hidden semantically. |
| Task Rows | Capsules and List | Catalog fixture. Source's timed success sequence must not become an operation lifecycle. |
| Chat | Interactive local conversation | Catalog fixture. Existing provider routing, drafts, attribution and submission guards stay in the workbench. |
| Prompt Bar | Rounded and Pill | Catalog fixture. Dictation/model/source-picker simulations are not connected capabilities. Decorative WebGL is optional and respects reduced motion. |
| Recommendation Card | Local suggestion/accept flow | Catalog fixture. No synthetic confidence score or proposed hardware action is promoted into project evidence. |
| Context Cards | Retained-source card styling | Actual identified context summaries, locations and source text. Source/pin actions remain in existing typed application controls. |
| Diff Table | Local before/after table interaction | Catalog fixture. The native source-review transaction retains conflict protection and actual edit-state meaning. |
| Records Table | Sorting, selection, column controls | Catalog fixture. Existing project component/connection tables retain stable engineering IDs. |
| Filter Table | Interactive status filtering | Catalog fixture. Filtered rows now use `hidden`, including for assistive technology. |
| Sidebar Nav | Collapse/search/workspace treatment | Catalog fixture. Twelve paid Central Icons glyph imports were replaced by MIT Iconoir glyphs; no Central Icons license dependency remains. |
| Search | Filter/no-match/clear behavior | Catalog fixture. Existing document search retains its bounded request and citation semantics. |
| Flowchart | Draggable workflow nodes | Catalog fixture. This is a workflow illustration, never an electrical net model or replacement for React Flow wiring. |
| Insight Cards | Paged charts | Catalog fixture. Existing uPlot plots retain exact recordings, clocks, gaps and downsampling disclosures. Liveline runs only in the Dev UI. |
| Code Block | Code/Diff and copy | Actual generation-result JSON in engineering receipts. Copy failures retain content and present a readable recovery message. |
| Fine-tune Card | Inspector controls | Catalog fixture. No unreviewed electrical value or CAD parameter write. |
| Selection Actions | Local passage/rewrite interaction | Catalog fixture. No simulated edit is applied to source or documentation. |
| Agent Screen | Static image, expanded viewer, local timer | Catalog fixture. No screen capture or recording API. Native dialog keyboard focus is contained and restored. |

## Integration choices

The imported foundation and generated utility selectors are contained inside CSS `@scope (.beautiful-ui)`; fonts, resets and utilities cannot apply to unrelated host widgets. Global keyframe names are prefixed, portals target an isolated themed container, and the live wrapper maps surfaces, borders, text, focus and geometry back to workbench tokens. The Dev UI renders one specimen at a time to avoid running 21 demo timers/charts together.

Upstream defaults remain available inside the visibly labeled catalog. Live entry points pass all data explicitly and disable staged reveals; tests check that demo content never leaks into those live views. No component receives arbitrary filesystem access, provider credentials or a hardware transport.

## Local source changes

Relative imports replace upstream app aliases; animation names and portal destinations are isolated. Context Cards and Tool Chips accept an `animate` flag for immediate live evidence. Tool Chips also accepts stable IDs, hides collapsed details and omits empty diff controls. Filter Table hides filtered rows. Code Block handles rejected/unavailable clipboard access. Agent Screen uses a native dialog with focus containment/restoration and preserves the prior scroll setting. Prompt Bar does not replace global `Math.random`, and an unavailable/deferred shader does not prevent using the component.

MIT attribution is retained in the source, generated catalog notices, extension packaging and standalone packaging rules. The upstream image is a local static fixture. No paid assets, API credentials, account setup, Next.js migration or real recording capability were added.
