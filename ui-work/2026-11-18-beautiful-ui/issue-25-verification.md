# TASK-S08 Beautiful UI follow-up

Issue #25. Base `6e929107747aba8cb91b6ae55a7fe630d81dc17e`. [D02](../../AGENTS.md) governs the record, [D42](../../docs/design-tokens-and-theming.md) governs host presentation, and [D48](../../docs/testing-and-requirement-traceability.md) governs verification.

Checked on 2026-12-06 UTC with Workbench 0.1.0, Windows x64 build 19045, Node 24.18.0, npm 11.16.0, Python 3.11.0 and Edge 158.0.4370.61. Installed the locked dependencies with `npm ci --ignore-scripts` and created the local archive-inspection environment with `python -m venv --without-pip .venv-validation`.

The live panel removes the gallery's negative margins and caps button width within the activity list. The package inventory now includes the full notice for `shadow-plugin@2.1.0`, whose styles enter the bundle through PostCSS. The LoadingState manifest records the hash of the existing local timer fix.

```yaml
taskId: TASK-S08
requirements: [REQ-UX-01, REQ-UX-02, REQ-UX-03, REQ-UX-04, REQ-UX-05]
changedFiles:
  - packages/webviews/src/ui/beautiful/host.css
  - scripts/inspect-vsix.py
  - scripts/package.mjs
  - ui-work/2026-11-18-beautiful-ui/source-manifest.json
  - ui-work/2026-11-18-beautiful-ui/issue-25-verification.md
checks:
  - commandOrProcedure: npm run build, then node scripts/ui/agent-qa.mjs on base 6e92910
    result: failed
    evidence: The baseline reproduced the 440 px horizontal overflow at the existing scrollWidth assertion.
  - commandOrProcedure: npm run package
    result: passed
    evidence: TypeScript, 13 repository checks, full build, seven archive-inspector negative fixtures, and the 295-file VSIX inspection passed.
  - commandOrProcedure: >-
      With the validation venv Python, read the actual VSIX with zipfile and assert the compiled shadow rules and full Florian Kiem MIT notice.
      Check the catalog notice and license inventory, then rewrite a temporary copy omitting only the shadow-plugin notice and run scripts/inspect-vsix.py on it.
    result: passed
    evidence: The package and catalog contained the full notice. The inventory had one bundled MIT entry. The altered VSIX failed with the specific missing-notice assertion.
  - commandOrProcedure: node scripts/ui/agent-qa.mjs
    result: passed
    evidence: The unchanged suite passed all 16 checks, including long label and summary wrapping, independent expansion with duplicate titles, and no list overflow at 440 px.
  - commandOrProcedure: node scripts/ui/beautiful-qa.mjs
    result: passed
    evidence: All 21 components rendered in light and dark. Six browser checks passed, including 360 px layout, host CSS isolation, forced colors, reduced motion, and keyboard dialog behavior.
  - commandOrProcedure: node --test 'artifacts/tests/packages/webviews/test/*.test.cjs'
    result: passed
    evidence: All 29 webview tests passed.
  - commandOrProcedure: Compute SHA-256 for each source-manifest entry using LF-normalized text and raw image bytes.
    result: passed
    evidence: All 32 local hashes matched, including LoadingState.tsx at 70ee6f3b2ceb62e9576cb7ad05c772edf0d4ff84fac024f9b2b4b5036c2581a2.
remainingGates: [Standalone native rebuild and smoke, three-provider review]
limitations: [Synthetic browser fixtures and local archive inspection cover this slice. Provider and hardware journeys were outside its scope.]
```

Local evidence under `artifacts/` is ignored by Git. These checks produced the following artifacts.

| Artifact | SHA-256 |
| --- | --- |
| `beautiful-ui/s08-before/agent/result.json` | `53fac8ce81ca25a0c16b6e070a5881b4f77825b6ed362c92d5f1a345f3877ab1` |
| `beautiful-ui/s08-after/agent/result.json` | `7078438edd1a5a257089b5e3e7fbabc6274d6554da03c5e8fc60365cbfa09b5d` |
| `beautiful-ui/qa/result.json` | `bde1c86170610b51b1abfc919acb539ff3da5420528e6e9d44e49e4b9bcefae7` |
| `robotics-workbench-0.1.0.vsix` | `0b1824873edbcdccdb2156ebe8181d9e56a922330799784138d7524c89ec37f4` |

The 2026-12-06 independent Sol follow-up approved the three fixes at **9.6/10** after reviewing `396c328..4035a24`. That score covers the source, browser fixtures and VSIX. The clean public integration at `fdbdc69` also passed `npm run package` and all 16 checks in `node scripts/ui/agent-qa.mjs`. The packaged standalone smoke and three-provider review remain open in the project tracker.

Gemini independently approved the issue fixes at **9.1/10** for the same browser and VSIX scope. Its review rechecked all 32 provenance hashes and flagged expanded activity coverage at 320 px and 200% text. The follow-up lets the activity chip grow with its text and exercises both cases with the long activity expanded. All 17 Agent Screen checks passed with the pinned Tailwind `4.1.18` build. The result record SHA-256 is `14394fed3137c6f30e9198ef5512cb0dadbb02a1be207f03bbe0032d5544356c`. Claude was unavailable for the third review.

The post-audit `a97b173` Windows CI candidate passed 450 tests and its 295-file VSIX inspection. The exact downloaded VSIX had SHA-256 `54f9cdeb18e94ca54f7d6416f4199938c89a8eb0b0a31625b1bc12fb81052ffc` and passed installed trusted and restricted checks with companion exit observed. [Hosted run](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/actions/runs/47627535912)
