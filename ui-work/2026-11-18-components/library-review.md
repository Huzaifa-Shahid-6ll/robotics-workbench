# Library review and component coverage

All 21 unique user-supplied domains were visited. HTTP status, redirect/title, source hashes and source URLs are in `sources.json`. Shoogle's actual MCP responses are retained alongside it. The table distinguishes imported source from visual references and catalogs that do not fit this application.

| Library | Disposition for this project |
| --- | --- |
| Arc (`uiarc.dev`) | Primary source. Pulled button, badge, input, textarea, card, tabs and empty-state registry payloads. Adapted the MIT CSS recipes for controls, fields, chips, tabs, cards and empty states. Keep the native platform semantics and existing React versions; omit the optional Motion/Radix runtime, width morphs and overlays. |
| Beautiful UI | Initially a visual reference. The follow-up verified its MIT license and imported all 21 components; see [source and live-use coverage](../2026-11-18-beautiful-ui/component-coverage.md). |
| ReUI | Table and inspector hierarchy reference. Keep current semantic tables. Pro blocks require an appropriate license; none imported. |
| BoardUI | Table, metric and panel composition reference. Do not install a second theme/Tailwind runtime or Pro template. |
| beUI | Compared through Shoogle for buttons, inputs, tabs and tables. Motion-heavy alternatives add dependencies without improving existing workbench behavior; no source used. |
| Transitions.dev | Reference for restrained interaction feedback. Keep only border transitions; text/background theme changes apply immediately after QA exposed transient contrast failures. |
| termcn | Shoogle identifies Ink/OpenTUI terminal components. These are terminal renderers, not the DOM webviews or native host widgets. Keep the existing bounded serial/log UI. |
| audiocn | Audio-specific React components. The project has no audio player/recording UI; do not add an unrelated audio feature. |
| 23rd | Shader/background/effect components. No shader background in a compact engineering workspace. |
| Bencho | Interaction experiments reviewed as candidates. Retain standard keyboard interactions rather than adding drag/physics effects. |
| Cue | Curated references and prompts, with source/MCP rollout described on its homepage. Do not treat its public catalog as a blanket code license. |
| Sombra | Current homepage is a gradient composer. No gradient authoring feature is needed. |
| FeralUI | Physics-driven UI would conflict with immediate workbench controls and reduced-motion budgets. |
| Pin UI | Public component catalog reviewed; no source/license adopted. Arc provides a consistent control family. |
| Toolcraft | A design-app starter kit and UI library. Keep the existing host and application rather than install another starter. |
| HorizonX | Premium asset catalog. No purchase or gated source import. |
| Originkit | Animated website components. No additional animation runtime needed for the selected controls. |
| ObsidianUI | React/Tailwind component catalog. Avoid a parallel utility/theme layer alongside the installed CSS system. |
| Aceternity | Compared through Shoogle for buttons/tabs/chat/empty states. Primarily motion/landing-page recipes; keep the smaller source treatment chosen for the engineering UI. |
| Astryx | Current beta uses React 19 and StyleX. A new styling compiler is unnecessary and would not match the standalone host's shared React integration. |
| Reverse UI | Animated catalog with lifetime-access offerings. No gated code or distinctive marketing motion imported. |

## Existing component coverage

| Existing component family | Updated implementation |
| --- | --- |
| Buttons, icon actions, busy/disabled controls | Shared Arc-adapted CSS and native `.rw-spike` equivalents; original labels, handlers, submission and capability checks preserved. |
| Inputs, select, textarea, checkbox, invalid/read-only states | Shared field recipes with visible labels, strong borders, preserved draft values, native keyboard behavior and focus rings. |
| Tabs, navigation, disclosure | Existing navigation with shared tab styling; existing keyboard contracts retained. |
| Status, context/evidence chips, errors and notices | Text plus existing semantic symbols, restrained surfaces and explicit outcome-unknown labels. |
| Conversation, approvals, composer and change review | Agent styles and standalone `.rw-agent`/`.rw-review` presentation hooks. |
| Component/connection tables, wiring inspector and canvas controls | Shared table headers/hover states, inspector surface, existing React Flow and accessible table alternative. |
| Document navigation, citations and source identity | Document navigation, provenance and retained excerpt panels. |
| Serial logs, plots and retained runs | Monospace bounded log surface, uPlot retained, run/panel cards and tabular numbers. |
| Engineering sources, generated artifacts and CAD preview | Grouped source/result cards, readable warnings and framed source/artifact tables. |
| Empty/error/stale/loading/unavailable views | Shared empty-state/notice/control treatment; existing per-view failure paths exercised by browser suites. |
| Native menus, editor, board picker and dialogs | Reuse native host controls; no duplicate UI library/focus system installed. |
| Root and design-pack preview | Both load one `component-recipes.css`, preserving the existing palette and simulated-data labels. |

`node scripts/ui/components-qa.mjs` produces an offline component gallery at `artifacts/ui-components/index.html`, screenshots, contrast measurements and a standalone CSS fixture. It uses the actual shared stylesheet; it is not a native host or physical-board result.
