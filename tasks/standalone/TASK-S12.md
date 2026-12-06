# TASK-S12 — Read documents and hand off native engineering artifacts

**Status:** Standalone implementation slice. Packaged Windows acceptance remains open.
**Requirements:** `REQ-PROD-05`, `REQ-HW-05`, `REQ-HW-06`, `REQ-HW-07`  
**Dependencies:** [S08](TASK-S08.md)  
**Surfaces:** WB20–WB22

**Objective and user-visible outcome:** Read documents and hand off native engineering artifacts.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [datasheet-and-document-ingestion](../../docs/datasheet-and-document-ingestion.md), [kicad-generation-and-handoff](../../docs/kicad-generation-and-handoff.md), [cad-python-and-3d-preview](../../docs/cad-python-and-3d-preview.md); [standalone design 16](../../Robotics-Standalone-Design-Pack/docs/16-documents-cad-and-handoffs.md).

**Current implementation evidence:** Document/CAD/KiCad services in `apps/companion/src/`, adapters under `packages/adapters/`, existing `packages/webviews/src/{documents,engineering}.tsx` and `scripts/engineering/`.

**Scope, expected changes and exclusions:** Standalone Documents/Artifacts widgets, resource bindings and native handoff. No CAD-kernel replacement, automatic native-file overwrite or OCR service requirement. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Bind original+versioned citations, extraction/unavailable states, CAD generation/preview/export and KiCad independent edits and divergence. Keep original files authoritative and stale previews labeled.

**Acceptance:** Citations resolve page/version; CAD manifests tie source/units/parameters to STL/STEP; KiCad artifacts open externally, and diverged artifacts survive regeneration.

**Verification (planned):** `npm test`; `node scripts/ui/documents-qa.mjs`; `node scripts/ui/engineering-qa.mjs` for legacy comparison. Open standalone citations and staged CAD/KiCad with installed native tools; unavailable tools recorded.

**Data preservation and rollback:** Stage generated output; preserve independent files and stale last-good artifacts. Never replace external user work on retry.

**Standalone entry:** Open Robotics Workbench on a managed sketch and select Documents or Artifacts. The Artifacts tab also retains the native binary export action. Add attachments to ordinary `workbench.json` and declare scripted assets in `mechanical/assets.json`. The Documents tab accepts exact citation JSON, including UUID, artifact SHA-256, extractor version, physical page and optional text range or region.

**Optional tools:** Configure absolute local paths before launching the managed host. Set `RWB_SPIKE_CAD_PYTHON_PATH` for an isolated CAD interpreter, `RWB_SPIKE_KICAD_PATH` for the fixture-tested CLI, and `RWB_SPIKE_KICAD_GUI_PATH` for `eeschema.exe`. The companion retains its existing CLI fingerprint gate and accepts an explicit `RWB_SPIKE_KICAD_SHA256`. When the GUI is absent, a fresh native export is still available if the generation is current. The handoff tells the user whether the process started. Saved KiCad changes can be checked after returning to the workbench.

**Export naming:** Use a new project-root name prefixed with `engineering-`. Documents and production CAD outputs require their selected filename extension. KiCad publishes to a new directory and launches only its independent copy, after confirmation and verification of exported bytes. Subsequent work in an existing directory remains untouched.

**Implementation boundary:** D02, D08, D18, D36–D38, D48, and standalone design 16 govern this slice. Verification covers the versioned standalone RPC, existing companion routes, and preservation failures. Packaged Windows flows are assigned to integration.

**Completion record**

Verification used Node 24.18.0 selected through the process PATH and npm 11.16.0.

```yaml
taskId: TASK-S12
requirements: [REQ-PROD-05, REQ-HW-05, REQ-HW-06, REQ-HW-07]
changedFiles:
  - scripts/standalone/engineering.test.mjs
  - scripts/standalone/stage.mjs
  - standalone/host/robotics-backend.ts
  - standalone/host/robotics-datasheets.tsx
  - standalone/host/robotics-engineering-backend.ts
  - standalone/host/robotics-engineering-protocol.ts
  - standalone/host/robotics-engineering.css
  - standalone/host/robotics-engineering.tsx
  - standalone/host/robotics-shell.tsx
  - standalone/host/robotics-widget.tsx
  - tasks/standalone/TASK-S12.md
checks:
  - commandOrProcedure: npm test
    result: passed
    evidence: 444 tests passed, including the existing CAD, KiCad and document services. The host controller audits also passed.
  - commandOrProcedure: npm run check
    result: passed
    evidence: TypeScript, 13 boundary and evidence tests, and the requirement coverage validator passed.
  - commandOrProcedure: node --test scripts/standalone/engineering.test.mjs
    result: passed
    evidence: Six scoped filesystem and mocked companion tests cover citation substitution, unavailable extraction, revision and path guards, lost acknowledgement, retained CAD and independent KiCad edits.
  - commandOrProcedure: node scripts/standalone/stage.mjs artifacts/standalone/s12-stage-lf
    result: passed
    evidence: Staged into a fresh LF checkout at d969729ca172b807a12fa18797ac04c58244bec9. Loaded the companion client and its four added shared validators under Node 24.18.0.
  - commandOrProcedure: TypeScript no-emit check of the engineering overlay under ES2017 using pinned host compiler options and host declaration shims
    result: passed
    evidence: Scoped browser components, RPC protocol, and backend type-checked. This check did not use Theia or Arduino dependencies.
  - commandOrProcedure: node scripts/ui/engineering-qa.mjs
    result: passed
    evidence: Nine legacy webview browser checks passed and 22 screenshots were written to artifacts/standalone/s12-legacy/task10/evidence.
  - commandOrProcedure: node scripts/ui/documents-qa.mjs
    result: failed
    evidence: The legacy fixture returned DOCUMENT_EXTRACTION_TIMEOUT on both runs before browser checks. The repository document tests and focused standalone citation checks passed independently.
  - commandOrProcedure: Run node scripts/ui/documents-qa.mjs with Node 24.18.0 and Edge in the clean 6776927 VSIX verification checkout, using a separate artifact directory.
    result: passed
    evidence: artifacts/standalone/s12-legacy-recheck-20261206/result.json records all 18 checks. SHA-256 084489a484496007ca9a99bd378fdb8af6c34de4ab957394666bc726e5e048f4. Extraction and rendering finished on the rerun. The cause of the earlier deadline remains unconfirmed.
  - commandOrProcedure: Open the packaged Windows host and use configured CAD and KiCad tools on a disposable managed sketch
    result: not-run
    evidence: Assigned to parent integration. The focused test uses staged files and synthetic receipts.
remainingGates:
  - Build the combined standalone package and verify the shell, document navigation and unavailable extraction in the native UI.
  - Exercise actual CAD generation, stale retention, and STEP and STL handoff against the configured native tools.
  - Open an exported copy in KiCad, then save and verify divergence and preservation during repeat export.
  - Verify native keyboard, narrow sidebar, and external-edit conflict journeys with the integrated document-save work.
limitations:
  - Exact citations can be copied and reopened. Component-canvas return and direct attachment of a citation to an agent task remain open.
  - CAD displays retained geometry bounds and provenance and provides the existing viewer-script handoff. An embedded 3D viewer and exploratory parameter entry remain open.
  - The pane rechecks saved inputs by refresh and rechecks selected KiCad source when the window regains focus. Continuous external CAD watching remains open.
  - The standalone pane uses local ordinary attachments and retained originals. Remote fetch and OCR remain outside this slice.
```
