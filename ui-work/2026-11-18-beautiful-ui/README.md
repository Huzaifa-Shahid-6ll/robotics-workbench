# Beautiful UI integration and Sol review

Task: TASK-S08 follow-up, with TASK-06/08/09/10 presentation integration. Requirements: REQ-UX-01 through REQ-UX-05. Owners: D02, D08 ADR-013, D41–D48, D50 and standalone design 09/10/19/20.

User request: use all components from https://www.beautifului.dev/, run `sol-loop` to a 9.5/10 target, and use `council` without unavailable Muse/Claude accounts. `pick-ui-library`, `sol-loop` and `council` were explicitly read before implementation. Refero's existing reference lock remains in effect; Beautiful UI is the user-selected source.

Build target: all 21 public Beautiful UI components available in the project Dev UI, plus suitable components connected to existing workbench presentation. Preserve native host theme, existing runtime/tool/hardware behavior, stable identities and capability checks. Demo-only upstream effects must stay visibly labeled as fixtures; no simulated success or screen recording may become application evidence.

Source: MIT, copyright 2026 Shane Levine. Public source pinned at `44a274e598395ab61e7c96c26fda2758780253b7` from https://github.com/slev12397/beautiful-ui. Registry at https://www.beautifului.dev/r/registry.json; license at https://www.beautifului.dev/license. The registry omits Agent Screen, which is present in that pinned repository and the public gallery. Source and local adaptation hashes are recorded in the manifest.

Expected files: `packages/webviews/src/ui/beautiful/`, the Dev UI entry and build/QA scripts, selected existing view integration, package manifests/lockfile, package notice assembly, design-system documentation, and review/evidence records here. Preserve pre-existing working-tree changes. No backend or hardware implementation changes.

Dependencies: install only the packages actually imported by these components and their stylesheet compiler. Keep React/React DOM, React Flow and uPlot versions. Compile the imported stylesheet into a scoped output so its theme/reset/utilities cannot restyle unrelated host widgets. Do not install Next.js or replace the application host.

Review scope: this integration and the preceding source-style refresh from the same chat; unrelated companion, hardware, domain and provider changes are out of scope. No Git remote is configured, so Sol uses HEAD `c8369cd70aebba63f18a6d449b71911cf0406e79` for uncommitted change review, plus untracked scoped source. One read-only GPT Sol reviewer, reused across rounds, with no further delegation. Council's three-provider quorum is unavailable: only OpenAI models are exposed, and Gemini/Claude/Muse CLIs were not found. No provider substitution or invented score.

Verification planned: component count/provenance, TypeScript/build, actual-browser catalog interactions and every component render, host CSS isolation, theme/forced-colors/reduced motion, selected live-component failure paths, existing five UI suites, package notices and independent Sol review. Standalone native rebuild/physical release acceptance remains a separate gate.
