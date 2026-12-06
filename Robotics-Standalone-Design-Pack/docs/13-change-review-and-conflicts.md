# 13 — Change review and conflict resolution

Status: implementation specification. GitHub supplies the reference pattern for file navigation and explicit review; the native host supplies document transactions and editor behavior. Do not add repository collaboration controls that have no role in this personal desktop application.

## Review surface

The primary area displays a proposed change. A compact optional left list groups changed files and non-code artifacts. The header shows proposal title, originating session, workspace, creation time, and application state. Counts must distinguish additions/deletions from changed records or connections; do not represent a wiring operation as a fictional line diff.

Code supports unified and side-by-side diffs. Default to unified when the available width cannot display useful code on both sides. Preserve syntax highlighting and use line markers as well as red/green styling. A file is marked viewed only by explicit user interaction or a documented visibility rule; viewed does not mean approved.

## Artifact review contracts

| Artifact | Required comparison |
| --- | --- |
| Source file | Before/after content, path, document version |
| Project configuration | Changed fields and their effective consequences |
| Wiring | Added/removed components, pins, and intended connections |
| Component specification | Changed values, units, and evidence/source |
| Generated CAD script | Source diff plus optional labeled preview |
| Binary/generated artifact | Metadata, source operation, preview if supported; no fabricated textual diff |

A wiring review may show a visual overlay and an accessible change table. The overlay uses both color and line treatment. It must not claim the physical circuit has changed. External generated outputs must be clearly separate from authoritative editable source.

## Apply and reject behavior

Apply performs a precondition check against the current document or record versions. Changes must use host undo-aware transactions where applicable. A proposal can be pending, applying, applied, rejected, conflicted, partially applied, or failed. Each state has a persistent explanation and actual affected artifacts.

Apply all is available only when the implementation can validate and report its transaction boundary. If cross-artifact atomicity is unavailable, disclose it and report each successful or failed item. Do not label an entire proposal applied when some changes failed. Partial/hunk application is exposed only if the existing change engine genuinely supports it; otherwise use file-level review.

Reject closes the proposal without changing working files. Preserve an audit entry and allow reopening its details. Undo applied edits uses the native document history or an explicit restore operation with version checks; do not silently overwrite subsequent user work.

## Conflict workspace

A conflict identifies the base content, current working content, and proposed content where available. Explain the trigger in ordinary language: “This file changed after the proposal was created.” Offer inspect, regenerate against current content, or supported manual resolution. Never resolve by choosing the agent version automatically.

Dirty buffers are authoritative for editor operations. Disk content alone is insufficient. External modifications, renamed files, deleted paths, changed workspace roots, and overlapping proposals require precondition checks. A warning banner stays attached to the affected item until reconciled, while independent items remain inspectable.

## Focus and density

Review opens the selected file and changed region. Returning to conversation restores its scroll position. Inline comment-like explanations are optional and collapsible. Avoid stacked cards around every hunk. The primary Apply/Reject controls remain discoverable without covering code. Large files and many-file proposals require search/filter and bounded rendering.

## Acceptance criteria

- Modify a file after proposal creation: Apply is blocked or reconciled with a visible conflict.
- Apply a supported file change: native undo restores the previous buffer state.
- Reject a proposal: no file mutation occurs.
- Inject a failure midway through multi-artifact application: the UI reports exact per-item outcomes.
- A wiring-only proposal is reviewable without interpreting raw JSON.
- Unified diff remains usable at the target display and increased text scaling.
- Keyboard navigation reaches changed files, hunks, and actions without focus loss.
- Source revision, proposal identity, and operation evidence remain traceable after application.
