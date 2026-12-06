# 14 — Components, wiring canvas, and contextual properties

Status: implementation specification. Spline guides canvas composition; n8n guides connection interactions and contextual properties; Attio guides component inventory. All surfaces use the common typography, colors, controls, and focus treatment.

## Component inventory

Provide a table with search, type filters, selected rows, and configurable columns. Initial columns are name, type/model, project role, and validation status. Electrical details belong in the selected-component inspector rather than a permanently wide table. Keep units visible with values. Unknown values are labeled Unknown, not zero.

Component detail includes identity, declared model, pin definitions, voltage information where recorded, source/datasheet links, notes, and usage in project wiring. Editing a specification records its source and whether it is user-declared or imported. Do not infer physical inventory from a project declaration. Duplicate component instances have unique project IDs even when sharing a model definition.

## Canvas structure

The main surface is a large pan/zoom canvas with a subdued grid. A compact toolbar exposes select, connect, fit, zoom, and relevant editing commands. A component palette opens on demand. The selected-object inspector appears at the edge and can collapse. On small screens, the palette and inspector do not remain open simultaneously by default.

Boards and components use purpose-built symbols with readable names, pin labels, and a clear selection outline. Wiring connects explicit pins, not just component boxes. Electrical symbols are precise SVG or programmatic geometry. Decorative generated imagery must not substitute for pin geometry. Maintain reasonable label readability across zoom levels; expose full labels in the inspector and accessible connection list.

## Connection lifecycle

1. Select a source pin or invoke Connect from its keyboard-accessible action.
2. Show candidate destinations and known constraints.
3. Preview the intended connection while tracking the pointer immediately.
4. Validate against available definitions.
5. Create an intended connection, or explain why creation is blocked.

Validation is bounded by known data. “No known issue” does not mean electrically safe or physically verified. Missing voltage/current/pin information produces an explicit unknown/incomplete result. Warnings identify endpoints, rule, evidence, and corrective action when available. Color must not be the sole signal.

## Editing and review

Selection drives the inspector: component identity for a node, endpoints and connection properties for an edge. Multi-selection exposes only meaningful common actions. Delete names affected connections and respects undo. Dragging updates geometry, not electrical state. Auto-layout, if implemented, is reversible and preserves connectivity. Do not promise auto-routing or simulation unless implemented.

Agent changes open the change-review workflow. Proposed additions and removals use overlays and an equivalent change table. Intended wiring has a persistent label. A separate verification record may capture user-observed physical wiring, with timestamp and scope; it cannot be inferred from a successful upload.

## Continuity and performance

Preserve canvas viewport and selection when opening a datasheet, asking the agent, or switching activities. Provide Fit selection and Fit all. Virtualization or detail reduction may improve large graphs, but must not hide selection or errors. Canvas animations are restricted to deliberate navigation; drag and connection tracking remain immediate. Reduced motion removes animated viewport movement.

## Required states

No components, no selected object, missing definition, invalid connection, unknown compatibility, stale imported definition, unsupported component, deleted endpoint, read-only project, unsaved change, and conflicting proposal all require purposeful treatments. Recovery offers Undo or Restore where genuinely available.

## Acceptance criteria

- A user can add a component, connect named pins, inspect the connection, and undo it.
- Keyboard users have an equivalent connection creation and inspection path.
- Long component names and dense pin groups remain accessible without overlap.
- Changing a component definition revalidates affected connections visibly.
- A successful build or upload never marks wiring physically verified.
- Source links, intended state, and validation uncertainty remain visible in the inspector.
- Switching activities preserves the viewport and selection.
- Tests cover invalid, incomplete, and stale definitions, not only valid examples.
