# 16 — Documents, CAD previews, and external handoffs

Status: implementation specification. Spline guides preview composition and contextual properties. The application remains a robotics development hub with scripted CAD and external-tool handoffs; this design does not authorize building a complete CAD editor or simulator.

## Document workspace

The primary surface displays a document or datasheet. A collapsible outline/search region provides navigation. An optional detail inspector records title, source, file identity, revision when known, retrieval/import date, and component associations. Local documents remain usable offline. Remote references show whether content is cached or requires a connection.

Page navigation, zoom, search, and copy/reference actions must be available through named controls. Document text extraction is not assumed perfect. If a scanned document lacks searchable text, explain that limitation. An agent citation should link to an actual page/section when available, and identify uncertainty rather than fabricate exact locations.

Opening a datasheet from a selected component retains the originating canvas selection and viewport. Back returns to that context. Referencing a passage in agent chat attaches its document identity and location; users can inspect what was included. Agent summaries remain distinct from the original source.

## Scripted CAD workspace

Where supported, show source script and generated preview through task-appropriate modes: Script, Preview, and optionally split view when width permits. Preview includes source revision, generation time, tool/version when known, and generation state. Changes to source mark the preview Stale until successful regeneration. A visually attractive preview must not conceal stale geometry.

Use a restrained canvas, compact view controls, and an optional object/property inspector. View controls may include orbit, pan, zoom, fit, and reset only if supported by the chosen viewer. A static image is labeled Static preview and must not display nonfunctional 3D controls. Units and scale require explicit labels where the model provides them.

## External tool handoff

KiCad and other external tools open through a configured executable and explicit project/artifact path. The handoff screen shows target application, file to open, available configuration, and last-known result. Launch success means the process was started or the launch request accepted; it does not prove the file was edited, validated, or saved.

When returning, detect changes through supported file observation/version mechanisms. Show changed artifacts and allow refresh/review. Do not claim live synchronization unless it exists. External modification of an open dirty file uses the conflict workflow. Missing executables offer configuration guidance and reveal the expected file path without exposing unrelated environment details.

## Screen and state inventory

| Surface | Critical states |
| --- | --- |
| Datasheet viewer | Loading, ready, unreadable, missing, cached/offline, unsupported format |
| Document search | Results, none, extraction unavailable, source changed |
| CAD generation | Queued, running, completed, failed, cancelled, unknown |
| CAD preview | Current, stale, absent, unsupported renderer |
| External handoff | Tool missing, path invalid, launched, launch failed, returned changes |

Generation logs identify the actual command/tool and artifact paths through the operation model. Cancellation preserves usable source and previous outputs, clearly labeling their age. Failed regeneration must not replace a valid old preview with an unlabeled blank surface.

## Assets and technical correctness

Engineering diagrams and component geometry use exact source data where possible. Generated decorative imagery is never used as manufacturing output or proof of electrical correctness. Exports preserve supported units and formats; the UI must not list unsupported export choices. File names and paths can be long and require truncation with full-value access.

## Acceptance criteria

- A component → datasheet → agent reference → return journey preserves context.
- Editing a script immediately marks its previous preview stale.
- Failed generation retains source, logs, and any previous preview with a stale label.
- Missing external tool has an actionable configuration path.
- External edits to dirty documents trigger conflict handling instead of silent overwrite.
- Launching KiCad never produces a false “design validated” state.
- Keyboard users can navigate document pages and reach preview controls.
- Offline documents and uncached remote references have distinct behavior.
