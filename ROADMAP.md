# Roadmap

[**Release checklist**](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/21) · [Next preview milestone](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/milestone/1) · [Published v0.1.0](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/releases/tag/v0.1.0)

The Windows x64 VS Code extension is available as a preview. The standalone desktop host is experimental. Dates and the next version number remain open.

## Launch work by area

**Preview** covers the next Windows VSIX. **Pilot** covers the experimental desktop app. **Stable** covers the v1.0 decision. The [Next preview milestone](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/milestone/1) contains the five public issues for the next VSIX. Select an area to filter GitHub Issues.

| Area | Stage | Issue | Acceptance |
| --- | --- | --- | --- |
| [UI & accessibility](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22area%3A%20ui%22) | Preview | [#3](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/3) | Verify the VS Code workflow with keyboard navigation, high contrast and 200% zoom. |
|  | Pilot | [#19](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/19) | Measure desktop accessibility and performance in small windows and during sustained recording. |
| [Backend & integrations](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22area%3A%20backend%22) | Pilot | [#15](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/15) | Keep one device owner and recover a disconnected serial monitor without restart or replay. |
|  | Stable | [#16](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/16) | Verify Arduino workflows, account access and real Codex and OpenCode compile results. |
| [Data integrity & recovery](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22area%3A%20data%20integrity%22) | Preview | [#2](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/2) | Show the exact target, build, digest and last phase after an interrupted upload without replaying it. |
|  | Preview + pilot | [#13](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/13) | Preserve editor and provider changes through conflict resolution and Undo in both hosts. |
|  | Pilot | [#18](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/18) | Migrate, restore and roll back without losing projects or evidence. |
| [Workflow improvements](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22area%3A%20improvements%22) | Preview | [#1](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/1) | Resume setup, check each tool independently and compile offline. |
|  | Stable | [#17](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/17) | Validate wiring edits, experiment replay, document citations and KiCad and CAD handoffs. |
| Security | Preview + stable | Private | Review findings privately and verify fixes against the selected build. |
| [Packaging & release](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22area%3A%20release%22) | Preview | [#12](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/12) | Build and verify the selected version and reject stale VSIX files and checksums. |
|  | Pilot | [#14](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/14) | Reproduce the desktop installer and first compile from a clean profile and empty output directory. |
|  | Stable | [#20](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/20) | Collect current evidence for one supported Windows candidate and decide acceptance for each host. |

## Release decisions

- **Next preview** — Verify a clean Windows installation and publish the inspected VSIX with its matching checksum and known limitations after approval.
- **Desktop pilot** — Verify the primary workflows on one installed build. Keep VS Code available as a fallback.
- **Stable release** — Resolve mandatory failures, verify rollback and record separate decisions for each supported host. A successful pilot alone does not establish full parity.

[Standalone task map](tasks/standalone/README.md) · [Acceptance criteria](docs/testing-and-requirement-traceability.md) · [Discuss priorities](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/discussions)
