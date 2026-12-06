# 01 — Design brief and reference lock

Status: approved direction; implementation specification, not verified product behavior.

## Purpose and constraints

Robotics Workbench is a personal desktop engineering environment integrating existing Arduino IDE workflows and the user's tested robotics extension capabilities. The planned standalone foundation is Arduino/Theia; host feasibility remains an engineering gate. Design must preserve sketch editing, board configuration, compiling, uploading, debugging where supported, serial tooling, and package management. The new shell must improve task clarity on a 1366 × 768 Windows display.

The visual thesis is a quiet engineering studio: charcoal or clean light surfaces, readable typography, restrained teal interaction emphasis, and purposeful technical graphics. The application must feel like one system despite distinct task layouts. No mascot is planned. Assets must explain operations or improve recognition rather than occupy valuable working space.

## Approved reference responsibilities

| Reference | Adopt | Do not import wholesale |
|---|---|---|
| Linear | Quiet application shell and hierarchy | Tiny text or an issue-tracker information architecture |
| Spline | Spacious canvas and contextual tools | Permanent opposing inspectors at small widths |
| n8n | Connection editing and selected-object configuration | Workflow execution semantics for physical circuits |
| Weights & Biases | Runs, configuration, plots, comparisons | A dashboard of tiny charts as the default |
| GitHub | Changed-file navigation and explicit review | Repository marketing or unrelated navigation chrome |
| Attio | Tables, filters, record inspectors | CRM terminology or billing interface |
| Factory | Inspectable agent context and expandable activity | Several always-open context columns |
| Cursor | Conversation continuity and session activity | An assumption that every tool action succeeded |

Reference URLs are recorded in the source index accompanying the pack. Screenshots establish visual and structural inspiration; they do not establish source component implementation, accessibility compliance, or exact numeric design tokens.

## Product principles

1. One dominant task surface. Secondary information is available without competing equally for attention.
2. Stable context. Changing activity preserves selection, editor state, viewport, filters, and run identity where technically possible.
3. Visible authority. The user can distinguish a proposal, local file change, device operation, and physical observation.
4. Readable evidence. Logs, traces, source revisions, board configuration, and timestamps remain linked.
5. Reversible exploration. Inspecting details or opening the agent should not discard the previous activity.
6. Honest feedback. Unknown outcomes are labeled unknown; software success cannot certify physical behavior.

## Scope of customization

The shared system owns color roles, typography, spacing, controls, feedback, focus, and navigation. Specialist workspaces may vary composition: tables for inventory, canvases for wiring, plots for experiments, and diffs for review. Theme choice applies across them. Native host components should be themed through supported integration points rather than replaced for cosmetic uniformity.

## Acceptance criteria

- Four representative screens—code/agent, wiring/properties, experiment detail, and change review—use the same foundations.
- Each screen has a clear primary task and a usable keyboard path.
- Arduino feature coverage is explicit in document 02, including supported conditional tools.
- Design decisions are marked proposed, implemented, or verified separately.
- At least one populated, one empty, and one failure state is reviewed for each workspace family.
- No decorative asset falsely implies verified connectivity or physical safety.
