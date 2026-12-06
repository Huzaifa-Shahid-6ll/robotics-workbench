# 04 — End-to-end user journeys

Status: journey contracts for implementation and acceptance testing. Fixture identifiers are suggestions, not existing test results.

## Journey A: first successful sketch

Entry: no project and tools not yet confirmed. Show recent projects, create/open actions, and setup status. Detect tools without claiming detection means compatibility. Let the user inspect or change paths. Open a sketch; choose board, port, and applicable options; compile; inspect real output; upload through the native operation path. Completion distinguishes compilation, transfer completion, device response, and physical verification.

Recovery: missing tool links to setup; missing port preserves sketch and board choice; compiler error opens the relevant source location; disconnected upload retains operation evidence and shows an unknown or failed outcome according to backend evidence. A retry is an explicit action when operation outcome is uncertain.

## Journey B: hardware-aware agent change

Entry: a project with a selected component and intended wiring. Add component, relevant source, and datasheet references to agent context. Show what was included and whether it is stale. The agent proposes a change; a review destination shows affected code, configuration, and wiring. Apply through the application's transaction mechanism; preserve version checks and undo. Compile and upload remain distinct subsequent operations.

Recovery: stale source opens conflict resolution; invalid wiring remains a proposal with an explanation; cancelled agent work retains completed evidence and unapplied changes. Stop agent does not promise to stop a physical motor.

## Journey C: inspect and compare an experiment

Entry: completed capture or existing run. Open run detail with immutable run identity, timestamps, board configuration, code revision when known, and selected channels. Inspect a large primary plot, change channels, reveal units and sample details, then choose a second run. Compare only compatible signals or explain normalization explicitly.

Recovery: missing channel shows unavailable data rather than a flat zero line; dropped samples remain visible; disconnected capture indicates its boundary. Returning to the run list preserves filters. Export carries metadata and units alongside values.

## Journey D: wiring to documentation and CAD

Entry: selected hardware entity. Open its datasheet while preserving wiring selection. Jump back to the relevant pin or connection. Open supported CAD preview or an external handoff. Show generated artifact identity and modification state. External application launch confirms only launch/handoff evidence, not successful editing or validation.

Recovery: missing viewer offers configuration and export; missing file identifies the unresolved reference; unsupported format provides a readable explanation and safe alternative.

## Shared transition requirements

Every step specifies entry conditions, primary action, observable result, back/cancel behavior, retained state, and failure destination. Progress indicators derive from backend events, never elapsed-time guesses. An action that may discard user work must enumerate the affected work before confirmation. Routine inspection and reversible navigation do not require unnecessary confirmations.

## Acceptance criteria

- Each journey can be completed by keyboard with visible focus.
- A populated fixture and at least one recovery fixture exercise each journey.
- The agent journey never bypasses review/transaction semantics established by the product.
- Run detail remains tied to the captured configuration even after the current project changes.
- User labels distinguish intended wiring from verified physical wiring.
- Back/cancel returns to a useful state without losing unsaved work or context.
- Completion reports identify what was observed and what still requires physical confirmation.
