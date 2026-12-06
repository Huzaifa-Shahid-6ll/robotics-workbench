# 12 — Agent conversation and inspectable context

Status: implementation specification derived from the approved Cursor and Factory references. Use the shared design system; their screenshots provide interaction inspiration rather than exact component measurements. Agent access to information must be explicit, scoped, and inspectable.

## Conversation layout

The agent supports a full workspace view and a secondary-pane view. Both display the same session, messages, actions, and composer. The full view may include session history; the compact view hides history behind a named control. Session titles identify the task rather than the model. Show provider/model and working directory in a compact session header or details popover.

The composer supports text, attached files, selected code, selected components, and references to experiments or documents. Attachments appear as removable, keyboard-accessible chips with names and types. A selected object is not automatically included forever: show whether it is attached, linked dynamically, or merely selected in another activity. Sending preserves the submitted message and immediately exposes an honest queued/running/error state.

## Context inspector

Group context into Project, Code, Hardware, Documents, Experiments, and Session instructions. Each item exposes source identity, inclusion reason, freshness, scope, and availability. An item may be referenced without having its full contents loaded; distinguish these conditions. Do not invent precise token counts where a provider does not supply them.

For hardware, show the selected board/port and the observation timestamp. Intended wiring, declared components, detected device identity, and physically verified connections are separate types of information. Session context should retain the snapshot relevant to an action. A later device change must not retroactively rewrite what the agent used earlier.

Open the context inspector on demand. On the target display, it replaces a secondary detail panel or expands into the primary area; it must not introduce a permanent fourth column. Closing it returns focus to the control that opened it.

## Tool activity and proposals

Render user messages and agent explanations as readable text. Tool activity uses compact expandable rows: action name, target, state, duration when measured, and expandable output. Show user-relevant action summaries, not hidden reasoning. Tool states are queued, running, completed, failed, cancelled, or outcome unknown. Completed rows collapse only according to user preference; never collapse output while someone selects text.

File mutations create reviewable proposals with file names and summary counts. A proposal links to the review workspace and returns to its originating conversation. Hardware actions expose their target and consequence through existing authorization rules. The interface must not introduce blanket confirmation for ordinary reversible edits, nor bypass an established approval boundary.

## Failure and continuity

Handle provider missing, executable missing, authentication expired, rate limit, process crash, cancelled stream, partial response, stale context, and workspace unavailable. Preserve the draft on recoverable failures. Retry is available only where repetition is meaningful; repeat hardware operations require explicit reconciliation of their previous outcome. A stopped agent must state that agent execution stopped and must not imply motors or uploaded firmware stopped.

Streaming must not steal scroll position. If the user scrolls up, show a New activity indicator. Preserve selections and expanded tool rows across updates. Large outputs are bounded or virtualized with access to the complete stored log. Background sessions expose concise activity state without continuous decorative animation.

## Acceptance criteria

- A user can identify exactly which board, files, and run were included in an action.
- Context freshness and missing content are visible without implying omniscience.
- Switching between pane and workspace modes preserves the same session and draft.
- Cancelling a session never labels a physical robot stopped.
- CLI output containing long lines does not widen the application shell.
- Authentication failure preserves unsent text and provides an actionable next step.
- Keyboard and screen-reader users can expand tool details and open linked proposals.
- Agent-generated edits remain proposals until the configured application policy applies them.
