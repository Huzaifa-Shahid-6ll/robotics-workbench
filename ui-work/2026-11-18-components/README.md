# Project component refresh — TASK-S08 / TASK-06–10 follow-up

Status: source refresh and browser-fixture verification passed. Requested scope: all existing project UI components and the design preview. No source, provider, operation, storage or hardware contract changes. The changed standalone source has not been rebuilt into a native desktop package.

Owning documents: D02, D08 ADR-013, D41–D47, D48/D50, TASK-S08, and standalone design documents 05/07/09/10/19/20.
Requirements: REQ-UX-01, REQ-UX-02, REQ-UX-03, REQ-UX-04, REQ-UX-05.

Build target: the existing Robotics design pack, retaining its semantic palette, compact density, host fonts, native commands, ordinary files and truthful evidence states. `pick-ui-library` was explicitly invoked and read in full before UI planning. Existing React, React Flow and uPlot remain installed; native controls retain their behavior.

## Reference lock

| Decision | Source | Adaptation |
| --- | --- | --- |
| Button, field, badge, tab and empty-state treatment | Arc free MIT registry source, retained in `upstream/arc/` | Translate CSS-module recipes to existing class names and host tokens; use CSS transitions instead of importing the source's label morphing/Motion runtime. Preserve readable disabled text and a visible focus ring. |
| Agent composer, context, approval, operation and review hierarchy | Beautiful UI public component previews | Bordered composer, compact evidence chips, grouped context and explicit proposal states; original application logic and wording remain authoritative. Visual reference only; no unlicensed code copied. |
| Tables, inspectors and metrics | ReUI and BoardUI public previews | Muted headers, row hover/selection, aligned numeric values and clear section boundaries. Keep existing table semantics and uPlot/React Flow. Visual reference only. |
| Disclosure and restrained motion | Arc tabs/empty-state source and Transitions.dev public previews | Short border transitions only, disabled for reduced motion. Text/background theme changes apply immediately. No autoplay effects in engineering views. |

Sources were fetched on 2026-11-18. Shoogle is installed as a streamable HTTP MCP server at `https://mcp.shoogle.dev/mcp` in the user's existing Codex configuration, without changing other server entries. MCP tools/list, general/scoped button search and seven category searches succeeded using the already-installed MCP SDK. Scoped lookup must use `@` registry names. Refero live research returned `NO_SUBSCRIPTION`; user-supplied sources and the existing approved design system provide the reference lock. All 21 supplied homepages returned HTTP 200 through direct fetch; some were unavailable to the web text extractor. Reachability alone is not source/license validation.

Expected changes: shared webview CSS, five feature stylesheets, scoped standalone widget styles and presentation classes, both design previews, component source/license ledger, task evidence and a focused browser QA harness. Existing unrelated working-tree changes are preserved. No global reset is added to the standalone host.

Verification scope: build/check, existing five browser fixture suites, shared control states/keyboard/reduced motion/forced colors at narrow and desktop widths, both previews and standalone CSS fixture. Native packaged desktop, physical hardware, Windows screen reader speech, and full release gates remain separate.

## Results

All five existing browser suites passed: agent 15 checks, wiring 22, documents 18, telemetry 17 and engineering 9. Together they retained 111 screenshots and 66 contrast audits. The new component/preview harness passed and retained 13 more screenshots. The 25 webview unit tests and 3 standalone agent boundary tests passed. Build, repository check, specification validation and VSIX package/inspection passed; the package includes Arc's MIT notice. See `completion.json` for exact procedures and evidence paths.

One initial wiring QA attempt read a disabled button before React committed a posted trust update. The harness now waits for the matching rendered Restricted Mode notice before asserting the disabled state; the retry passed. An initial gallery contrast audit also exposed color transitions during a theme switch, fixed by making text/background changes immediate. Failed attempts are retained in the artifact logs and are not reported as final passes.

Open `artifacts/ui-components/index.html` for the offline control gallery, or the root `Robotics-Design-Preview.html` for the updated interactive design preview. Both are fixture data, not live hardware.
