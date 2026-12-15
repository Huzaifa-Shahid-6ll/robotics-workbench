<div align="center">

# Robotics Workbench

**Build an Arduino sketch, inspect its wiring, and compare recorded runs inside VS Code.**

[![Windows CI](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/actions/workflows/ci.yml/badge.svg)](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/actions/workflows/ci.yml)
[![Preview v0.1.0](https://img.shields.io/badge/preview-v0.1.0-087c73)](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/releases/tag/v0.1.0)
[![Windows x64](https://img.shields.io/badge/Windows-x64-28659d)](docs/quickstart.md)
[![License MIT](https://img.shields.io/badge/license-MIT-486787)](LICENSE)

[**Download the VSIX**](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/releases/tag/v0.1.0) · [Quickstart](docs/quickstart.md) · [Watch the demo](https://huzaifa-shahid-6ll.github.io/robotics-workbench/assets/compare-runs.mp4) · [Documentation](https://huzaifa-shahid-6ll.github.io/robotics-workbench/) · [Roadmap](ROADMAP.md)

</div>

![A sketch becomes a recorded build. Two example traces stop at a gap in the serial recording and resume when samples return.](docs/assets/bench-trace.svg)

Open an existing sketch without moving its `.ino`, `.h` or `.cpp` files. Robotics Workbench adds a `workbench.json` manifest and keeps build records, source hashes and serial captures outside your source folder. You can compile with the board disconnected and come back later to inspect what ran.

> [!NOTE]
> **v0.1.0 is a Windows x64 preview for VS Code.** The [standalone desktop app](standalone/README.md) is experimental. The [release checklist](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/21) tracks both paths.

## First compile

Use a local Windows folder, VS Code 1.144.0 and Node.js 24.18.0. For the tested Uno setup, install Arduino CLI 1.5.1 and Arduino AVR Boards 1.8.8. You can start without a provider account or a connected board.

1. Download the [VSIX and SHA-256 file](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/releases/tag/v0.1.0). In PowerShell, compare the hash below with the downloaded checksum.
   ```powershell
   Get-FileHash .\robotics-workbench-0.1.0.vsix -Algorithm SHA256
   ```
2. In the VS Code Command Palette, run **Extensions: Install from VSIX…** and select the file.
3. Open your sketch folder. Grant Workspace Trust only to a project you trust. Run **Robotics: Import Existing Sketch** and choose the compiler target.
4. Run **Robotics: Check Tools**, then **Robotics: Compile**. Review the save prompt and open **Problems** for compiler diagnostics.

If a tool is missing, check the [executable paths and troubleshooting guide](docs/personal-installation-and-troubleshooting.md). The extension runs on a local Windows host. Remote, WSL, container and web sessions are outside the preview.

## Look inside a recording

[![Video preview of two synthetic runs with a gap in the recorded samples. Open the 14-second MP4.](docs/assets/compare-preview.png)](https://huzaifa-shahid-6ll.github.io/robotics-workbench/assets/compare-runs.mp4)

**[Watch the 14-second demo](https://huzaifa-shahid-6ll.github.io/robotics-workbench/assets/compare-runs.mp4)** · [MP4 file](docs/assets/compare-runs.mp4) · [Full comparison screenshot](docs/assets/telemetry-demo.png)

The demo uses synthetic data in the extension’s telemetry view. Open **Runs & comparison**, isolate the candidate’s power channel, then expand the sample table. The break in the trace marks missing data. The two runs use different procedure versions, so the comparison can't establish an improvement.

<details>
<summary><strong>Explore the wiring editor</strong></summary>

![Three synthetic components connected by a shared bus, with the front range module selected in the inspector](docs/assets/wiring-demo.png)

Select a component on the canvas or use the keyboard-accessible connection table. The diagram records intended connections. Check the physical assembly separately.

</details>

## What you can do

| Workflow | What the workbench keeps |
| --- | --- |
| **Edit and review** | Inspect context sent to Codex or OpenCode. Compare proposed changes with the current editor before applying them. |
| **Compile and upload** | Inspect diagnostics for saved source. Select an observed device and confirm the exact build artifact before upload. The tested upload target is `arduino:avr:uno`. |
| **Record and compare** | Retain raw serial bytes, timestamps and gaps. Review parsed intervals and compare runs without changing the original capture. |
| **Document a design** | Link parts to specific document versions. Open schematics in KiCad or hand off scripted CAD with the inputs used for export. |
| **Recover work** | Inspect interrupted operations, export a project backup and restore it to an empty directory. [Recovery guide](docs/workbench-guide.md) |

> [!IMPORTANT]
> Compiling never uploads. Opening a serial port can reset an Uno. An upload receipt records the uploader's result. Verify physical behavior separately. If an upload outcome is unknown, inspect the retained evidence before deciding what to do next.

## How it fits together

The VS Code extension owns editor actions and views. A local Node companion coordinates tools, device access and operational records. Ordinary files remain editable outside the workbench. Codex, OpenCode, KiCad and scripted CAD are optional. Providers use their own sign-in and may send selected context to their services.

[Architecture](docs/system-architecture.md) · [Source map](docs/repository-and-module-map.md) · [Data boundaries](docs/security-and-data-boundaries.md) · [Verification scope](verification/README.md)

<details>
<summary><strong>Build from source on Windows</strong></summary>

From the repository root with Node.js 24.18.0 and npm 11, run the following in PowerShell.

```powershell
npm ci --ignore-scripts
npm run check
npm test
npm run launch
```

The last command opens an Extension Development Host. Use **Robotics: Check Tools** in a trusted folder. See [CONTRIBUTING.md](CONTRIBUTING.md) for native tests and [the workbench guide](docs/workbench-guide.md) for packaging.

</details>

## Contribute

Pick a task from the [next preview milestone](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/milestone/1), [report a bug](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/issues/new/choose) or [start a discussion](https://github.com/Huzaifa-Shahid-6ll/robotics-workbench/discussions). Use the [private reporting process](SECURITY.md) for security concerns. Remove credentials, personal paths and hardware identifiers from shared logs.

[Contributor guide](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Changelog](CHANGELOG.md) · [Citation](CITATION.cff)

## License

Robotics Workbench is available under the [MIT License](LICENSE). Third-party components retain their own licenses. See the [dependency notes](docs/dependencies-and-compatibility.md) and the notices bundled with the VSIX.
