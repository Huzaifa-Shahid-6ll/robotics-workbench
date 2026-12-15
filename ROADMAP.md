# Roadmap

[**Release checklist**](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/21) · [Next preview milestone](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/milestone/1) · [Published v0.1.0](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/releases/tag/v0.1.0)

The Windows x64 VS Code extension is available as a preview. The standalone desktop host is experimental. The milestones below describe the work needed for each decision. Dates and the next version number remain open.

## Next VS Code preview

| Work | Acceptance |
| --- | --- |
| [Versioned packaging](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/12) | A clean install uses the selected build and rejects a stale package. |
| [First run](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/1) | Resume setup, see each tool's readiness and compile offline. |
| [Interrupted uploads](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/2) | Inspect the exact target, build, digest and last phase without replay. |
| [Source conflicts](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/13) | Review concurrent edits and preserve both versions through undo. |
| [Native accessibility](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/3) | Complete the workflow by keyboard at high contrast and 200% zoom. |

## Standalone pilot

1. [Reproduce the installer and first compile](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/14) with a clean profile and an empty output directory.
2. Repeat [source conflict checks](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/13) and [recover a disconnected monitor](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/15) while the host stays open.
3. [Restore and roll back](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/18) without changing the original sketch, evidence or VS Code fallback.
4. [Measure accessibility and performance](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/19) on the installed host, including small windows and sustained recordings.

## Stable release

Complete the [Arduino and provider matrix](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/16) and the [engineering and experiment workflows](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/17). Collect [release evidence](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/20) against the selected build and record separate decisions for each host. A successful pilot alone does not establish full parity.

[Standalone task map](tasks/standalone/README.md) · [Acceptance criteria](docs/testing-and-requirement-traceability.md) · [Discuss priorities](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/discussions)
