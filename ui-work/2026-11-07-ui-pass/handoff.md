# Handoff

The work is in the working tree at baseline `67f4a89`. The six implementation slices and their verification paths are listed in [tasks.json](tasks.json). The current Windows VSIX and generated screenshots live under `artifacts/ui-pass/integrated/`. The previous local VSIX was retained under `artifacts/ui-pass/baseline/`.

Remaining implementation work is named in [screen coverage](screen-coverage.json). The highest-impact open surfaces are S12 tool readiness with individual checks and configuration actions, S13 a resumable walkthrough, and S15 upload detail that can retrieve original target/build/artifact evidence even for an interrupted receipt. S18 still needs a reviewed merge/resolution workflow beyond the read-only conflict comparison. Keep those changes behind existing data-authority and exact-request contracts.

For verification, use the reproduction commands in [README](README.md). Then capture the native S01–S18 states at 1366×768, narrow pane widths and 200% zoom, with particular attention to keyboard focus and native recovery. Existing G6 limitations include Windows vendor support applicability and the user's decision to stop Narrator participation. Live provider, USB, firmware and physical checks retain their existing release gate and evidence boundaries.
