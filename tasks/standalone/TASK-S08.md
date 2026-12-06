# TASK-S08 — Make the standalone shell usable on the target display

**Status:** Passed the native packaged shell matrix on Windows 10 x64. Broader Windows assistive-technology and display-scaling verification remains in S16.  
**Requirements:** `REQ-UX-01`, `REQ-UX-05`  
**Dependencies:** [S04](TASK-S04.md)  
**Surfaces:** Shell/all

**Objective and user-visible outcome:** Make the standalone shell usable on the target display.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [design-tokens-and-theming](../../docs/design-tokens-and-theming.md), [information-architecture-and-navigation](../../docs/information-architecture-and-navigation.md), [accessibility-responsive-layout-and-motion](../../docs/accessibility-responsive-layout-and-motion.md); [standalone design 1](../../Robotics-Standalone-Design-Pack/docs/01-design-brief-reference-lock.md), [standalone design 3](../../Robotics-Standalone-Design-Pack/docs/03-information-architecture.md), [standalone design 5](../../Robotics-Standalone-Design-Pack/docs/05-design-tokens.md), [standalone design 6](../../Robotics-Standalone-Design-Pack/docs/06-typography-iconography.md), [standalone design 7](../../Robotics-Standalone-Design-Pack/docs/07-themes-semantic-color.md), [standalone design 8](../../Robotics-Standalone-Design-Pack/docs/08-layout-density-small-screens.md), [standalone design 9](../../Robotics-Standalone-Design-Pack/docs/09-shared-component-specifications.md), [standalone design 10](../../Robotics-Standalone-Design-Pack/docs/10-desktop-interaction-accessibility.md), [standalone design 19](../../Robotics-Standalone-Design-Pack/docs/19-assets-and-motion.md), [standalone design 20](../../Robotics-Standalone-Design-Pack/docs/20-visual-qa-and-agent-handoff.md).

**Current implementation evidence:** `packages/webviews/src/workbench.css` and `ui-work/2026-11-07-ui-pass/screen-coverage.json` are existing extension UI work; standalone tokens are approved in the new pack.

**Scope, expected changes and exclusions:** Standalone shell/theme/visual harness; consume existing design-pack JSON/CSS; leave extension WIP styles intact. No experimental Perspectives or all-screen rewrite. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Use native shell commands and persisted layout, semantic light/dark/contrast tokens, Plex fallbacks and reduced motion; provide one primary surface with optional inspector/agent, and discoverable keyboard entry points. Compare Code, Hardware, Test, Artifacts transitions to existing host.

**Acceptance:** No critical action unreachable at 1366×768 or prescribed zoom; keyboard focus and panel restore work; owner records comparative user workflow results before mass migration.

**Verification (planned):** `npm run check`; visual native QA per standalone docs 08/10/20 at 1366×768 and 100/125/150%, light/dark/contrast and reduced motion. Record manual outcomes independently of screenshots.

**Data preservation and rollback:** Retain default/familiar layout option and do not overwrite an existing user layout on activation.

## Design decisions

| Decision | Authority | Implementation |
| --- | --- | --- |
| Quiet, compact secondary panel | Approved standalone design 01 and 05; [Linear's changelog](https://linear.app/changelog) informs hierarchy and restrained separators | Use the supplied palette and spacing, Plex with local fallbacks, and the host's editor and native menus. |
| One main working surface | Standalone design 03 and 08; [Spline](https://spline.design) informs the use of a primary workspace | Keep the editor in the main area. The optional right pane provides activity controls and the user can collapse the native left sidebar. |
| Selection and keyboard focus | Standalone design 07 and 10; [Attio](https://attio.com) informs subdued chrome and explicit boundaries | Use selection fill, underline, a focus outline and standard tab keyboard behavior. Map contrast to the host theme and forced colors to system colors. |
| No duplicate effects | ADR-013 and D43 | Code focuses the current editor, Hardware opens the native board picker, Test opens Arduino Output, and Artifacts invokes native binary export. Native restore persists the activity and panel geometry without persisting source or prompts. |

Theia behavior is checked against the pinned 1.57.0 types and Arduino sources. The optional Workbench pane uses the native Tools menu and Ctrl+Alt+Shift+W. The existing host layout remains the starting point until the user explicitly toggles a pane. Follow system is an opt-in user preference. It uses the registered native light, dark and contrast themes and yields to an explicit theme change in Arduino Preferences.

## Host workflow comparison

| Activity | VS Code baseline | Standalone shell observation |
| --- | --- | --- |
| Code | The existing editor owns tabs and unsaved buffers. The trusted and restricted host smoke runs passed in the existing [host log](../../artifacts/standalone/vscode-host-retry.log). | Focus sketch editor returned keyboard focus to the open native sketch, and reload restored its tab. |
| Hardware | Robotics: Select Observed Device chooses a discovered identity. | Choose board and port used Arduino's native configuration dialog. The test selected the Uno board configuration and opened no serial connection. |
| Test | Robotics: Compile routes an operation through the extension coordinator. | Open Arduino Output focused the Arduino output view. Observation-mode compile status describes the native attempt. |
| Artifacts | Compile receipts retain build and artifact identities. | Export compiled binary ran native export and produced two hashed HEX files in the copied sketch folder. S06 separately governs managed build receipts and exact upload admission. |

## Execution record (2026-11-09, Windows x64)

```yaml
taskId: TASK-S08
requirements: [REQ-UX-01, REQ-UX-05]
changedFiles: [standalone/host/robotics-shell.tsx, standalone/host/robotics-widget.css, standalone/host/robotics-widget.tsx, scripts/standalone/stage.mjs, scripts/standalone/shell-smoke.mjs, tasks/standalone/TASK-S08.md]
checks:
  - commandOrProcedure: node --check scripts/standalone/shell-smoke.mjs
    result: passed
    evidence: Node exited zero for the syntax check.
  - commandOrProcedure: npm run check
    result: passed
    evidence: 13 repository boundary and evidence tests passed. The repository TypeScript config does not compile the standalone overlay.
  - commandOrProcedure: Compute WCAG contrast ratios for the twelve selected light/dark foreground and background token pairs.
    result: passed
    evidence: artifacts/standalone/s08-design-token-contrast.log. Body and control text pairs measured 6.32–16.26, control boundaries 3.54–3.58, and focus outlines 6.10–8.14 before rendering.
  - commandOrProcedure: Launch an isolated enabled or disabled Windows development host and run node scripts/standalone/shell-smoke.mjs with its loopback port and fixture path.
    result: not-run
    evidence: Packaged Windows QA exercised the native renderer instead.
  - commandOrProcedure: node scripts/standalone/shell-smoke.mjs 9330 artifacts/standalone/enabled-qPHFL1
    result: failed
    evidence: artifacts/standalone/s08-native-packaged-matrix.log and artifacts/standalone/enabled-qPHFL1/shell-evidence/pre-fix-package-contrast.json. The first package passed keyboard traversal, native board dialog and focus return, native binary export, sidebar controls, 100/125/150% Electron zoom and ten dark/light layout cases. Dark high-contrast hovered tab text measured 1.0:1 because the unset native hover token fell back to a white system canvas. The source fix now uses the host editor surface and a visible hover border.
  - commandOrProcedure: Inject the current source stylesheet with Playwright addStyleTag into the first packaged renderer and rerun node scripts/standalone/shell-smoke.mjs 9330 artifacts/standalone/enabled-qPHFL1.
    result: passed
    evidence: artifacts/standalone/s08-native-packaged-diagnostic-css.log and artifacts/standalone/enabled-qPHFL1/shell-evidence/result.json. All 15 layout cases and forced colors passed, with minimum measured text contrast 10.89, control border 3.54 and focus outline 6.10. Follow system and native manual theme override passed. The native reload restored activity, sidebar and sketch. The temporary stylesheet makes this a diagnostic, not packaged acceptance.
  - commandOrProcedure: Launch the refreshed s07-package-SqA8V8 application on loopback port 9334 using scripts/standalone/launch.mjs in enabled observation mode, then run node scripts/standalone/shell-smoke.mjs 9334 artifacts/standalone/enabled-Twa0cK.
    result: passed
    evidence: artifacts/standalone/s08-refreshed-package-matrix-final.log, artifacts/standalone/enabled-Twa0cK/shell-evidence/result.json, its 16 screenshots, and artifacts/standalone/s07-package-SqA8V8/package-evidence.json. Packaged frontend containing the corrected CSS SHA-256 054f2c71451fc6c9264c90adb87597edbad2191071064e35ae894a09d972129f. Windows 10 build 19045 x64, actual 1366×768 display, native Electron 100/125/150 percent zoom, 15 emulated layout cases across dark/light/high contrast, forced colors, reduced motion, accessible tree, keyboard focus and native reload. Minimum measured text 10.89, focus 6.10 and control border 3.54. The run produced two hashed native exports, preserved source bytes, and closed the disposable application gracefully.
  - commandOrProcedure: Undo and save the disposable sketch in the native editor after an early Tab in a superseded harness run, then compare exact source bytes to the fixture.
    result: passed
    evidence: artifacts/standalone/s08-refreshed-package-fixture-undo.log. A Tab before widget activation had inserted two leading spaces into the copied sketch. The final harness waits for the native preload and widget focus; the verified final run preserved the fixture bytes.
remainingGates:
  - Windows screen-reader speech and OS-level DPI scaling require separate S16 evidence.
limitations:
  - Specialist wiring, experiment, agent, and engineering views have their own task packets. S08 provides navigation to existing native functions while those workspaces are implemented.
  - Viewport emulation and native Electron zoom are recorded separately from Windows DPI scaling. The native board dialog sometimes requires one Tab to reach search on a repeated open. Escape returns focus to the invoking Workbench button. The packaged harness selected the native Uno row with a pointer.
```

## Component source refresh (2026-11-18)

The user requested a project-wide component refresh using `pick-ui-library`, Shoogle and 21 supplied component catalogs. [The source/decision record](../../ui-work/2026-11-18-components/README.md) and [completion record](../../ui-work/2026-11-18-components/completion.json) cover this follow-up. The five webviews, standalone Robotics widget/agent/review styles and both design previews use the selected source treatments, retaining host tokens and existing runtime dependencies. The extension VSIX includes the MIT notice; standalone packaging includes a separate Arc notice.

Current evidence is source-level, browser-fixture and extension-package verification. The 2026-11-09 native packaged observations above remain evidence for that earlier package and are not upgraded to acceptance for the changed standalone stylesheet. Rebuild/package/native smoke and Windows assistive-technology checks remain required before standalone release acceptance.
