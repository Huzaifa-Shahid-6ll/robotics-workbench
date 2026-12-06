# 09 — Shared component specifications

Status: implementation contract. Reuse suitable existing components before introducing new dependencies.

**2026-11-18 implementation follow-up:** The project now adapts the free Arc button, input, badge, tabs and empty-state CSS recipes into existing controls. [Library review and component coverage](../../ui-work/2026-11-18-components/library-review.md) identifies every source's role. [Source payloads and hashes](../../ui-work/2026-11-18-components/sources.json) and [MIT notice](../../packages/webviews/src/ui/THIRD-PARTY-NOTICES.md) retain provenance. Existing native controls, React Flow and uPlot remain in use. This source refresh has browser-fixture verification; earlier packaged-host evidence does not verify the changed stylesheet.

The subsequent user-requested [Beautiful UI integration](../../ui-work/2026-11-18-beautiful-ui/component-coverage.md) installs all 21 source components in the project Dev UI. Retained context, observed tool activity, loading and generation JSON use selected components in the React workbench with explicit facts and host tokens. Source demos remain labeled catalog fixtures; native standalone acceptance and physical evidence are not inferred from them.

## Component ownership

Create a shared component layer for new robotics surfaces. Components consume semantic tokens and expose explicit states. Preserve host-native command, editor, menu, and lifecycle behavior. Selected shadcn registry recipes can be adapted without their optional animation runtimes. Use `pick-ui-library` before selecting a new dependency; preserve the pinned host's shared React version. Avoid global resets that alter unrelated widgets.

| Component | Required behavior |
|---|---|
| Button | Default, hover, focus, pressed, disabled, busy; stable label while busy |
| Icon button | Accessible name, tooltip, consistent target size |
| Text field | Label, value, help, error, disabled/read-only distinction |
| Select/combobox | Search where useful, keyboard navigation, empty/no-match state |
| Tabs | Selected state, keyboard behavior, retained panel state policy |
| Table | Sort/filter, selected row, empty/error/loading, column overflow |
| Inspector | Entity identity, grouped properties, dirty/error states |
| Dialog | Named purpose, focus placement, cancel, restoration of focus |
| Toast | Concise notification; critical outcomes also persisted elsewhere |
| Status badge | Text plus semantic visual cue; evidence-specific wording |
| Operation panel | Actual lifecycle, timestamps, output, cancel/retry rules |
| Empty state | Explanation and one relevant next step |

## Form behavior

Validate fields at an appropriate time: required mistakes on submission, format feedback after interaction where useful, and immediate invalid-character handling only when it does not obstruct editing. Preserve entered values after errors. Device/tool paths should distinguish not found, not executable, wrong version, and not yet checked if the backend can provide that evidence.

Labels remain visible outside placeholders. Unit-bearing inputs show their unit and permitted range. Do not silently clamp electrical or timing values without telling the user. Read-only values are copyable; disabled controls are not an adequate substitute for displaying important state.

## Tables and inspectors

Tables present essential columns first. Optional columns are user-controlled. Selection reveals details without requiring every property to become a column. Large datasets need bounded rendering or virtualization when warranted by measurement. Sorting and filtering must expose the active rules and provide a clear reset. Inspectors show the selected entity name, identity/context, editable properties, validation, and related artifacts.

## Dialog and overlay discipline

Use inline feedback for local errors. Use dialogs for focused decisions or workflows that require interruption. Avoid stacked dialogs; replace a subordinate step with a clear back path where possible. Menus and popovers must render within the appropriate host overlay context so they are not clipped or obscured.

## Acceptance criteria

- Component fixtures include default, focus, disabled, error, loading, and long-content states.
- A disabled action has a discoverable reason when it blocks progress.
- Busy state prevents duplicate submissions without destroying cancellation options.
- Every dialog closes through its intended cancel path and restores focus.
- Table navigation and sorting work without a pointer.
- No component conveys status through color alone.
- Custom components and native host widgets coexist without duplicate keyboard handling or broken focus traps.
- Shared component updates propagate to all consuming workspaces.
