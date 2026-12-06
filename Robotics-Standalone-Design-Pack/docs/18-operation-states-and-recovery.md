# 18 — Operation states and recovery

Status: implementation specification. This contract is shared by build, upload, agent actions, installation, capture, CAD generation, and external handoffs. Existing backend state and authority rules remain authoritative. Visual design must never manufacture certainty that the backend does not possess.

## Shared operation model

Each operation exposes a stable identifier, type, target, initiating context, start time, relevant configuration snapshot, current state, and available evidence. Display duration only from measured timestamps. The operation header remains compact, with expanded details and logs available on demand.

| State | User-facing meaning | Available next step |
| --- | --- | --- |
| Queued | Accepted but not executing | Cancel if supported |
| Running | Execution is observed | Inspect; cancel if supported |
| Succeeded | Defined operation completion was confirmed | Inspect result |
| Failed | Failure was confirmed | Inspect cause; appropriate recovery |
| Cancel requested | Stop request sent; final state pending | Wait/inspect |
| Cancelled | Cancellation was confirmed | Inspect partial artifacts |
| Outcome unknown | Completion cannot be established | Reconcile before repetition |

Do not substitute a generic red failure for outcome unknown. Do not show percentage progress unless the producer supplies meaningful progress. For unknown-duration tasks, use an indeterminate indicator with phase or recent activity. A quiet process is not necessarily stalled; display last observed activity without inventing liveness guarantees.

## Hardware truth boundaries

Compilation success proves the toolchain accepted a build, not that the firmware was uploaded. Upload success proves the reported upload operation completed, not that the physical robot behaves correctly. A serial response is evidence with a source and timestamp. Physical verification is a separate user-observed record. Stopping an agent, closing a view, or stopping capture does not stop uploaded firmware or motors.

When a connection drops during a hardware operation, show the known facts and unresolved outcome. Never automatically replay a possibly completed upload/programmer/physical action merely because the UI reconnected. Reconciliation may inspect process state, artifacts, device identity, or logs according to backend support.

## Recovery center

Provide a compact list of interrupted operations, unresolved conflicts, available backups, and actionable environment problems. Each item includes affected project, time, reason, current evidence, and specific recovery actions. Global notifications link here; persistent problems must not exist only in a disappearing toast.

Backups display scope and creation time. Restore previews affected files and checks current versions before writing. Preserve or offer a backup of current state according to existing restore behavior. Restore is not synonymous with undo and must not silently discard later work. A recovery action creates its own operation record linked to the original incident.

## Notification hierarchy

Use inline messages for local field problems, surface banners for blocked workspace actions, and concise toasts for reversible acknowledgments. Critical operation failures persist in history and the relevant surface. Avoid duplicate messages from host and custom layers for the same event. Deduplicate by operation identity while retaining logs.

Success notices are restrained. Hardware-target warnings identify the actual selected device. Background completion may produce a small badge or notification but must not steal focus. Screen-reader announcements prioritize state changes without reading every streaming log line.

## Crash and restart behavior

On restart, restore layout and user drafts independently of operation recovery. Previously running operations begin as reconciling/unknown until checked; never assume failure or success from absence of a frontend process. Saved captures and logs remain inspectable. The UI explicitly distinguishes recoverable draft state, persisted artifacts, and unsaved content that could not be recovered.

## Acceptance criteria

- Kill/restart the UI during an operation: no automatic hardware replay occurs.
- Request cancellation: the interface remains pending until the backend confirms its outcome.
- Disconnect a board mid-upload: status expresses uncertainty when appropriate.
- Restore over changed files triggers a preview/version check.
- A failed operation remains reachable after its toast disappears.
- Screen-reader status updates are useful without log flooding.
- Native and custom views report the same operation identity and state.
- Every success label is tied to a defined observable completion condition.
