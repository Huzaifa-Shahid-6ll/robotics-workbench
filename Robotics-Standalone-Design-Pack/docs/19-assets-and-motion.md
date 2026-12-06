# 19 — Assets and motion

Status: approved direction; implementation specification. No animation or asset is claimed integrated into the application. This document owns motion behavior; document 05 owns token values and document 10 owns accessibility.

## Purpose
Motion communicates cause, location and operation state. Hardware-facing screens prioritize immediate input and trustworthy evidence. The interface must remain usable with all motion disabled. No mascot, confetti, ambient particles, animated backgrounds or autoplay 3D scene is part of this release.

## Motion tokens
Use `motion.fast = 100ms`, `motion.standard = 160ms`, `motion.spatial = 220ms`. Standard easing is `cubic-bezier(0.2,0,0,1)`. Exits can use fast opacity-only transitions. User-driven dragging, typing, resizing, plotting and wire previews are immediate and do not interpolate behind input. Transition completion never gates starting the underlying action or receiving focus.

| Pattern | Trigger and treatment | Reduced-motion equivalent |
|---|---|---|
| Button | Hover/press surface color, 100ms; no scale | Immediate color |
| Menu/tooltip | 100ms fade, up to 4px travel | Immediate appearance |
| Inspector | 160ms entrance; preserve canvas viewport | Immediate placement |
| Activity switch | 100ms content opacity; retain layout state | Immediate switch |
| Accordion | 160ms expansion only on explicit input | Immediate expansion |
| Canvas focus | 220ms pan/zoom to selected object | Jump to target |
| Drag/wire preview | Immediate pointer tracking | Same |
| Valid connection | Brief 160ms selected outline | Static outline and status |
| Invalid connection | Error label and persistent marker | Same; never shake canvas |
| Agent busy | Small localized indeterminate indicator | Static Working label |
| Apply change | Changed region highlight, fade after 1.2s | Static marker until navigation |
| Build/upload | Actual measured progress; unknown is indeterminate | Text and measured progress |
| Completion | Icon/text state replacement, 100ms | Immediate state replacement |
| Device change | Status update and optional short toast | Same without transition |
| Logs | Append without animated entrance | Same |
| Live plot | Draw actual samples at bounded refresh cadence | Same actual samples |
| Toast | 160ms fade/4px movement | Immediate appearance |
| Loading | Static skeleton after a short delay | Same |

## Rules for long-running activity
Keep pending, running, succeeded, failed, cancelled and outcome-unknown distinct. Do not fill a progress bar using a timer. Display time elapsed separately from progress. Agent cancellation does not establish physical motor stop. Upload completion does not establish correct robot behavior. A detached operation retains its operation ID and remains discoverable after navigation. Never make critical recovery depend on catching a toast.

Auto-scroll is enabled only while the user is at the live end of logs or conversation. Scrolling away reveals a New output control. Large tool outputs collapse behind a stable header; streaming must not repeatedly expand and push content. Announce meaningful status changes without announcing every log line or sample.

## Asset register
| Asset family | Format and variants | Implementation location proposal |
|---|---|---|
| Application identity | Original SVG mark; raster desktop icon sizes | `assets/brand/` |
| Navigation/actions | Lucide named mappings, consistent stroke | `ui/icons/` |
| Native host controls | Existing host icons with semantic color mapping | Host theme contribution |
| Hardware symbols | Original precise SVG, labeled pins and connectors | `assets/hardware/` |
| Canvas primitives | Programmatic grid, handles, ports, connections | Canvas components |
| Setup illustrations | SVG preferred; raster only if justified | `assets/setup/` |
| Empty states | Small original SVG; meaningful explanatory text | `assets/states/` |
| Plot markings | Programmatic cursors, thresholds, annotations | Plot adapter |
| Documentation figures | Versioned accurate diagrams with captions | `assets/docs/` |

The paths above are proposed destinations, not audited repository paths. Each delivered asset requires an ID, owner, purpose, source/license, dimensions or viewBox, light/dark behavior, alt-text policy and consuming component. Brand and hardware drawings must not copy another product's trademarks or imply third-party endorsement. Electrical symbols must be reviewed for meaning, not merely visual appeal. Pins remain legible at supported zoom levels and have text equivalents outside the canvas.

## Runtime selection
CSS handles ordinary state transitions. Add Motion only if coordinated transitions are demonstrably simpler and compatible with the host's React version. No need for both GSAP and Motion. Rive is deferred unless a specific interactive onboarding explanation warrants it; require a static fallback and lazy loading. Three-dimensional previews should reuse the supported CAD/preview pipeline rather than introducing a renderer merely for decoration.

## Acceptance
- Reduced-motion mode changes every spatial/looping pattern listed here.
- Keyboard focus never waits on animation and is not lost during panel changes.
- Hidden tabs/windows do not keep decorative animation or preview rendering active.
- Real-time plots/logs have bounded buffers and preserve exported raw data separately.
- Every asset has a provenance record; placeholders are visibly identified in design artifacts.
- Failed, cancelled and uncertain operations remain distinguishable in screenshots with color removed.
- No output animation adds synthetic measurements or implies physical verification.
