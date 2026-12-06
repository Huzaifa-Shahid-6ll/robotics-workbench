# 15 — Serial, telemetry, and experiments

Status: implementation specification. Weights & Biases supplies run-oriented information architecture. The product owns robotics-specific units, timing, device identity, serial behavior, and evidence. The chart engine is a replaceable implementation detail; benchmark candidates against current code before replacing working functionality.

## Serial monitor

Provide source device/port, connection state, baud/configuration controls, timestamp display, search/filter, clear-view, capture/export, and explicit autoscroll state. Sending data is available only when supported by the actual serial authority and transport. Preserve native Arduino monitor capabilities; do not present a decorative input that silently discards data.

The host/device service must coordinate ownership of the physical port. The UI shows when upload, monitor, or another operation owns it and explains transitions. Do not create competing port readers to feed separate views. Views may subscribe to a shared stream. Disconnects preserve existing captured output and label the time at which data stopped.

## Experiment list and run detail

The run table uses Attio-like scanning: run name, start time, duration, target, status, and selected metrics. Filters and sorting retain context. Selecting a run opens its detail view. A run has immutable identity; a friendly name can change without breaking links.

Run detail prioritizes one useful plot. Secondary sections contain configuration, annotations, logs, artifacts, and provenance. Required provenance includes available code revision or working-copy snapshot identity, board/port snapshot, firmware/build identity where known, capture configuration, and clock basis. Missing provenance is explicitly absent, never fabricated.

## Plot contract

Every series identifies its source and unit. Axes identify time basis and measurement units. Hover/crosshair values use appropriate precision without invented accuracy. Provide channel visibility, zoom/reset, legend, and a data/table or export alternative. Series color remains stable across views, with line style or labels providing redundancy.

Live view defaults to following the newest samples until the user pans or zooms. Then show Resume live. Buffer limits, dropped samples, parser failures, and disconnected intervals must be surfaced. A gap is drawn as a gap; interpolation is not the default. Visual downsampling must preserve access to original stored data and be documented. Capture sampling and display refresh are separate settings.

## Run comparison

Compare explicitly selected runs with matching channel identities. Show different configurations alongside the comparison. Time alignment options identify whether they use start time, elapsed time, or a user-selected event. Mixed units must be converted explicitly with a documented conversion or separated. Do not average unrelated channels or imply synchronization between independent clocks.

Comparison begins with two runs and a small number of chosen series; users can expand deliberately. The screen should remain readable at the target resolution with legends and provenance accessible through an inspector rather than permanent extra columns.

## Operation states

Distinguish capturing, paused display, capture stopped, device disconnected, parser error, completed capture, and unknown operation outcome. Pausing the plot is not stopping capture. Stopping capture is not stopping the robot. Clear view is not deletion of stored evidence. Export uses a meaningful filename and includes units and metadata where the format supports it.

## Performance and accessibility

Bound in-memory samples and visible log rows. Pause unnecessary rendering in hidden views while retaining required capture behavior. Avoid animated transitions between incoming samples that suggest unmeasured values. Keyboard controls must expose channel selection, reset zoom, resume live, and export. Charts have textual summaries and data access, not only a canvas image.

## Acceptance criteria

- Disconnect during capture preserves prior data and shows a gap and reason.
- Scrolling serial output pauses autoscroll without stopping capture.
- A malformed line is reported without terminating unrelated valid channels.
- Comparison reveals configuration differences and rejects ambiguous unit mixing.
- Large captures remain interactive on representative hardware; record the fixture and measured results.
- Display pause, capture stop, and device/robot state are visibly distinct.
- Exported data retains timestamps, units, and run identity.
