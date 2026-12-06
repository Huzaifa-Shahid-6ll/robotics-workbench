# TASK-S16 — Measure accessibility and sustained performance on the real host

**Status:** Earlier native shell checks supply a baseline. Current-candidate accessibility and performance acceptance remain open.
**Requirements:** `REQ-UX-01`, `REQ-UX-05`, `REQ-UX-04`  
**Dependencies:** [S07](TASK-S07.md), [S13](TASK-S13.md)  
**Surfaces:** All

**Objective and user-visible outcome:** Measure accessibility and sustained performance on the real host.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [accessibility-responsive-layout-and-motion](../../docs/accessibility-responsive-layout-and-motion.md), [quality-and-performance-budgets](../../docs/quality-and-performance-budgets.md), [testing-and-requirement-traceability](../../docs/testing-and-requirement-traceability.md); [standalone design 8](../../Robotics-Standalone-Design-Pack/docs/08-layout-density-small-screens.md), [standalone design 10](../../Robotics-Standalone-Design-Pack/docs/10-desktop-interaction-accessibility.md), [standalone design 19](../../Robotics-Standalone-Design-Pack/docs/19-assets-and-motion.md), [standalone design 20](../../Robotics-Standalone-Design-Pack/docs/20-visual-qa-and-agent-handoff.md).

**Current implementation evidence:** `scripts/performance/{host.mjs,sustained.ts}`, `scripts/ui/contrast.mjs` and standalone design validation establish methods; preview checks are not host results.

**Scope, expected changes and exclusions:** New standalone measurements and per-screen issue fixes coordinated with view owners. No blanket claim from fixture screenshot or faster machine. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Measure U/F0/F1 and existing extension on target-class machine, cold/warm startup, idle/loaded memory, high-rate serial, main thread responsiveness and panel disposal. Check keyboard-only, focus/screen reader, contrast, zoom, reduced motion and canvas/chart alternatives across all WB states.

**Acceptance:** Record thresholds from D07 and measured comparison, meet agreed budgets, and resolve core accessibility blockers or hold release. No unsupported view/zoom claim.

**Verification (planned):** `npm run check`; `node scripts/ui/contrast.mjs` with documented inputs; native timed target-machine scenarios and keyboard/Narrator run at 1366×768 with zoom; packaged confirmation in S17.

**Data preservation and rollback:** Use fixture or authorized device data, avoid telemetry that captures private content; revert localized fixes if budgets regress.

The [S08 native record](TASK-S08.md) retains a 1366 × 768 Windows packaged shell check covering keyboard focus, theme and contrast, zoom through 150%, reduced motion and layout restoration. S16 still requires actual Windows display scaling, 200% app zoom, specialist and recovery workflows, sustained replay, performance budgets and spoken assistive-technology evidence. The earlier shell check and the separately measured VS Code performance remain scoped to those runs.
