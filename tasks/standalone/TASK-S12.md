# TASK-S12 — Read documents and hand off native engineering artifacts

**Status:** Ready when dependencies pass. No standalone acceptance evidence yet.  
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

**Completion record:** Pending. Record actual changed files, exact executed checks and evidence, remaining gates and limitations before changing status.
