# Robotics Workbench — Standalone Design Pack

Version: 1.0, 2026-11-07. Purpose: agent-ready design specification for the approved standalone robotics IDE direction.

## Start here
Open `Robotics-Design-Preview.html` in a browser for the four representative workspaces. The preview uses fixture data and is not connected to Arduino, agents, serial ports, files or external applications. Read docs in numeric order for the initial pass; then consult the specific workspace document while implementing.

The approved direction combines Spline canvas composition, n8n connection editing, Weights & Biases experiment organization, GitHub change review, Attio tables, Factory context visibility, Cursor conversation continuity and Linear shell restraint. All workspaces share one semantic theme and component system. User approved charcoal/teal, Plex typography with fallbacks, restrained motion and both themes. No mascot is in scope.

## Deliverables
- `docs/01` through `docs/20`: design decisions, screens, states, components and acceptance criteria.
- `tokens/`: machine-readable design tokens and generated CSS if provided.
- `Robotics-Design-Preview.html`: offline representative visual prototype.
- `validation/`: actual checks and unverified production requirements.

## Authority and limits
User decisions in this pack are authoritative for the new design direction. Exact production package versions, host APIs and implementation paths require repository verification. The Arduino/Theia fork is the planning foundation, subject to its integration gate. This pack does not assert that migration is implemented. It does not replace hardware, firmware, persistence or security contracts. Preserve all supported native Arduino workflows and existing robotics features; document any gaps before release.

Tokens govern shared appearance; workspace specs govern task-specific behavior. In a conflict, preserve data and hardware truth, accessibility and the native host contract before aesthetics; record the decision. Reference screenshots are inspiration, not licenses to copy branding or proof of behavior.

## Suggested coding-agent kickoff
Read this README and docs 01, 02, 05, 08, 10, 11 and 20. Inspect the repository and report the pinned host baseline, reusable components and gaps. Implement the shared theme adapter and one representative Code workspace first. Validate the host React integration and small-screen layout. Continue through Wiring, Experiments and Review, then the remaining inventory. Use explicit per-file ownership for parallel work. Do not remove native Arduino functionality, fabricate hardware success, overwrite unsaved edits, or replace working libraries without a demonstrated reason. Maintain a screen/state checklist and report actual verification separately from untested requirements.

## Document index

- [01 design brief reference lock](docs/01-design-brief-reference-lock.md)
- [02 screen inventory feature coverage](docs/02-screen-inventory-feature-coverage.md)
- [03 information architecture](docs/03-information-architecture.md)
- [04 end to end journeys](docs/04-end-to-end-journeys.md)
- [05 design tokens](docs/05-design-tokens.md)
- [06 typography iconography](docs/06-typography-iconography.md)
- [07 themes semantic color](docs/07-themes-semantic-color.md)
- [08 layout density small screens](docs/08-layout-density-small-screens.md)
- [09 shared component specifications](docs/09-shared-component-specifications.md)
- [10 desktop interaction accessibility](docs/10-desktop-interaction-accessibility.md)
- [11 editor and arduino tools](docs/11-editor-and-arduino-tools.md)
- [12 agent and context](docs/12-agent-and-context.md)
- [13 change review and conflicts](docs/13-change-review-and-conflicts.md)
- [14 components and wiring](docs/14-components-and-wiring.md)
- [15 serial and experiments](docs/15-serial-and-experiments.md)
- [16 documents cad and handoffs](docs/16-documents-cad-and-handoffs.md)
- [17 setup settings and providers](docs/17-setup-settings-and-providers.md)
- [18 operation states and recovery](docs/18-operation-states-and-recovery.md)
- [19 assets and motion](docs/19-assets-and-motion.md)
- [20 visual qa and agent handoff](docs/20-visual-qa-and-agent-handoff.md)
