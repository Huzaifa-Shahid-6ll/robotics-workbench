import * as React from '@theia/core/shared/react';
import {
  telemetryRequest, type Actions, type Device, type Gap, type Live, type Profile, type RawPage,
  type Receipt, type Replay, type RoboticsTelemetryService, type Snapshot,
} from '../common/robotics-telemetry-protocol';
import { RoboticsExperimentPanel } from './robotics-experiment-panel';

type Props = { sketchUri: string; service: RoboticsTelemetryService };
const pending = (receipt: Receipt | undefined) => !!receipt && ['queued', 'running', 'awaiting-input'].includes(receipt.status);
const message = (error: unknown) => error instanceof Error ? error.message : 'Test is unavailable. Refresh retained state.';
const pollMs = 1250;

function Gaps({ gaps, omitted = 0 }: { gaps: Gap[]; omitted?: number }): React.ReactElement | null {
  if (!gaps.length && !omitted) return null;
  return <div><h4>Capture gaps</h4><ul>
    {gaps.map((g, index) => <li key={index}>{g.cause} at {g.startHostReceiveMs} ms
      {g.endHostReceiveMs === null ? ' · end unknown' : ' to ' + g.endHostReceiveMs + ' ms'}
      {' · '}{g.lostBytes === null ? 'bytes lost unknown' : g.lostBytes + ' bytes lost'}
      {' · session '}{g.connectionSessionId}</li>)}
  </ul>{omitted > 0 && <p>Additional gaps outside this preview: {omitted}</p>}</div>;
}

function ReplayTable({ replay }: { replay: Replay }): React.ReactElement {
  const { selection } = replay;
  const stats = replay.statistics[0];
  return <section aria-label="Retained replay">
    <h4>Retained replay</h4>
    <p>{selection.channelIds[0]} · {stats?.unit ?? 'Unknown unit'} · {replay.totalSamples} samples from {selection.start} to {selection.end} ms host receive elapsed.</p>
    {stats?.count > 0 && <p>Min {stats.min} · Max {stats.max} · Mean {stats.mean}</p>}
    <p>{replay.displayResolution}</p>
    <details><summary>Recording and derivation provenance</summary><dl>
      <dt>Recording</dt><dd>{selection.recordingId}</dd>
      <dt>Design revision</dt><dd>{selection.projectRevision}</dd>
      <dt>Raw SHA-256</dt><dd>{replay.rawSha256}</dd>
      <dt>Segment SHA-256</dt><dd>{replay.segmentSha256s.join(', ') || 'No retained segments'}</dd>
      <dt>Derivation</dt><dd>{selection.derivationId}</dd>
      <dt>Derivation SHA-256</dt><dd>{replay.derivationSha256}</dd>
      <dt>Parser version and configuration SHA-256</dt><dd>{selection.parserVersion} · {selection.configurationSha256}</dd>
    </dl></details>
    <Gaps gaps={replay.gaps.slice(0, 100)} omitted={Math.max(0, replay.gaps.length - 100)} />
    {replay.issues.length > 0 && <details><summary>{replay.issues.length} parser or clock issues</summary><ul>
      {replay.issues.slice(0, 100).map((issue, index) => <li key={index}>{issue.hostReceiveMs} ms · {issue.code} · {issue.message}</li>)}
    </ul>{replay.issues.length > 100 && <p>Narrow the interval to see further issues.</p>}</details>}
    {replay.samples.length > 0 && <table>
      <caption>{replay.samples.length} displayed samples and their raw byte references</caption>
      <thead><tr><th scope="col">Host receive elapsed (ms)</th><th scope="col">Value</th><th scope="col">Source bytes</th></tr></thead>
      <tbody>{replay.samples.map((sample, index) => <tr key={index}>
        <td>{sample.hostReceiveMs}</td><td>{sample.value} {sample.unit}</td>
        <td><details><summary>{sample.raw.length} byte {sample.raw.length === 1 ? 'span' : 'spans'}</summary>
          <ul>{sample.raw.map((span, rawIndex) => <li key={rawIndex}>Session {span.connectionSessionId}, sequence {span.sequence}
            {span.lastSequence === undefined ? '' : '–' + span.lastSequence}, offsets {span.byteStart}–{span.byteEnd}</li>)}</ul>
        </details></td>
      </tr>)}</tbody>
    </table>}
  </section>;
}

export function RoboticsTelemetryPanel(props: Props): React.ReactElement {
  return <TestPanel key={props.sketchUri} {...props} />;
}

function TestPanel({ sketchUri, service }: Props): React.ReactElement {
  const [snapshot, setSnapshot] = React.useState<Snapshot>();
  const [problem, setProblem] = React.useState('');
  const [actionError, setActionError] = React.useState('');
  const [devices, setDevices] = React.useState<Device[]>([]);
  const [deviceId, setDeviceId] = React.useState('');
  const [baudRate, setBaudRate] = React.useState(9600);
  const [seconds, setSeconds] = React.useState(10);
  const [recordingId, setRecordingId] = React.useState('');
  const [profileId, setProfileId] = React.useState('');
  const [paused, setPaused] = React.useState(false);
  const [live, setLive] = React.useState<Live>();
  const [liveError, setLiveError] = React.useState('');
  const [capture, setCapture] = React.useState<Receipt>();
  const [derive, setDerive] = React.useState<Receipt>();
  const [raw, setRaw] = React.useState<RawPage>();
  const [derivationId, setDerivationId] = React.useState('');
  const [retained, setRetained] = React.useState<{ derivationId: string; recordingId: string; profile: Profile }>();
  const [channelId, setChannelId] = React.useState('');
  const [start, setStart] = React.useState(0);
  const [end, setEnd] = React.useState(10000);
  const [replay, setReplay] = React.useState<Replay>();
  const [busy, setBusy] = React.useState(false);
  const working = React.useRef(false);
  const mounted = React.useRef(false);
  const projectId = snapshot?.project.projectId;
  const projectRevision = snapshot?.project.projectRevision;
  const recording = snapshot?.recordings.find(item => item.recordingId === recordingId);
  const active = recording?.completion === 'active';
  const usableRecording = recording && ['complete', 'partial'].includes(recording.completion);
  const selectedDevice = devices.find(device => device.deviceId === deviceId);
  const activeProfileId = profileId || snapshot?.profiles.find(item => item.mode === 'raw-text')?.id;
  const hasProfile = snapshot?.profiles.some(item => item.id === activeProfileId);

  const request = React.useCallback(<K extends keyof Actions>(action: K, params: Actions[K][0]) =>
    telemetryRequest(service, sketchUri, action, params, projectId), [service, sketchUri, projectId]);
  const act = React.useCallback((action: () => Promise<void>) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setActionError('');
    void action().catch(error => {
      if (mounted.current) setActionError(message(error));
    }).finally(() => {
      working.current = false;
      if (mounted.current) setBusy(false);
    });
  }, []);

  // This view owns only polling. No useEffect cleanup sends an operation cancellation or closes serial.
  React.useEffect(() => {
    mounted.current = true;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const next = await telemetryRequest(service, sketchUri, 'snapshot', {});
        if (!disposed) { setSnapshot(next); setProblem(''); }
      } catch (error) {
        if (!disposed) setProblem(message(error));
      } finally {
        if (!disposed) timer = setTimeout(() => void poll(), pollMs);
      }
    };
    void poll();
    return () => { disposed = true; mounted.current = false; clearTimeout(timer); };
  }, [service, sketchUri]);

  React.useEffect(() => {
    if (!pending(capture) && !pending(derive)) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const read = (receipt: Receipt | undefined) => receipt && pending(receipt) ?
      request('operation', { operationId: receipt.operationId }) : Promise.resolve(undefined);
    const poll = async () => {
      const [latestCapture, latestDerive] = await Promise.allSettled([read(capture), read(derive)]);
      if (disposed) return;
      if (latestCapture.status === 'fulfilled' && latestCapture.value) setCapture(latestCapture.value);
      if (latestDerive.status === 'fulfilled' && latestDerive.value) {
        setDerive(latestDerive.value);
        if (latestDerive.value.derivationId) setDerivationId(latestDerive.value.derivationId);
      }
      const failure = [latestCapture, latestDerive].find(item => item.status === 'rejected');
      if (failure?.status === 'rejected') setActionError(message(failure.reason));
      timer = setTimeout(() => void poll(), pollMs);
    };
    timer = setTimeout(() => void poll(), pollMs);
    return () => { disposed = true; clearTimeout(timer); };
  }, [request, capture, derive]);

  React.useEffect(() => {
    setLiveError('');
    if (!active || !recordingId || !activeProfileId || paused) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const next = await request('live', { recordingId, profileId: activeProfileId });
        if (!disposed) { setLive(next); setLiveError(''); }
      } catch (error) {
        if (!disposed) setLiveError(message(error));
      } finally {
        if (!disposed) timer = setTimeout(() => void poll(), pollMs);
      }
    };
    void poll();
    return () => { disposed = true; clearTimeout(timer); };
  }, [request, active, recordingId, activeProfileId, paused]);

  return <section className="rw-test" aria-label="Workbench Test">
    <h2>Test</h2>
    {problem && <p role="alert">{problem}</p>}
    {actionError && <p role="alert">{actionError}</p>}
    {!snapshot && !problem && <p role="status">Loading retained test data…</p>}
    {snapshot && projectRevision && <>
      <fieldset disabled={busy || !!problem}>
        <legend>Serial capture</legend>
        <button type="button" onClick={() => act(async () => {
          const found = await request('devices', {});
          setDevices(found);
          if (!found.some(device => device.deviceId === deviceId && device.observationId === selectedDevice?.observationId)) setDeviceId('');
        })}>Discover identified devices</button>
        <label>Device <select aria-label="Device" value={deviceId} onChange={event => setDeviceId(event.currentTarget.value)}>
          <option value="">Select connected device</option>
          {devices.map(device => <option key={device.deviceId} value={device.deviceId}>{device.port} · {device.state} · {device.deviceId}</option>)}
        </select></label>
        <label>Baud (8N1) <input type="number" min={1} max={4000000} value={baudRate} onChange={event => setBaudRate(Number(event.currentTarget.value))} /></label>
        <label>Duration (seconds) <input type="number" min={1} max={3600} value={seconds} onChange={event => setSeconds(Number(event.currentTarget.value))} /></label>
        <button type="button" disabled={!selectedDevice || pending(capture) || snapshot.recordings.some(item => item.device === deviceId && item.completion === 'active')} onClick={() => act(async () => {
          if (!selectedDevice) return;
          setCapture(await request('capture', { projectRevision, deviceId, observationId: selectedDevice.observationId, baudRate, durationMs: seconds * 1000 }));
        })}>Start bounded capture</button>
        {capture && <p role="status">Capture operation {capture.status}{capture.error ? ' · ' + capture.error : ''}</p>}
        <label>Recording <select aria-label="Recording" value={recordingId} onChange={event => {
          setRecordingId(event.currentTarget.value); setLive(undefined); setRaw(undefined);
        }}>
          <option value="">Select a live or retained recording</option>
          {[...snapshot.recordings].reverse().map(item => <option key={item.recordingId} value={item.recordingId}>{item.completion} · {item.startedAt} · {item.recordingId}</option>)}
        </select></label>
        {recording && <details><summary>Recording identity and limitations</summary>
          <dl><dt>Device</dt><dd>{recording.device}</dd><dt>Design revision</dt><dd>{recording.projectRevision}</dd>
            <dt>Recorded firmware SHA-256</dt><dd>{recording.artifactSha256 ?? 'Unknown'}</dd></dl>
          <ul>{recording.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </details>}
        {active && <>
          <button type="button" onClick={() => setPaused(!paused)}>{paused ? 'Resume display' : 'Pause display'}</button>
          <button type="button" onClick={() => act(async () => {
            setCapture(await request('stopCapture', { projectRevision, recordingId }));
          })}>Stop capture</button>
          <p role="status">{paused ? 'Display paused. Capture remains active.' : 'Capture active. Live display is provisional.'}</p>
          {liveError && <p role="alert">{liveError}</p>}
          {live?.recordingId === recordingId && <div>
            <p>{live.displayResolution} · {live.omittedBytes} omitted display bytes · {live.issueCount} visible parser or clock markers</p>
            <pre tabIndex={0}>{live.text}</pre><Gaps gaps={live.gaps} />
          </div>}
        </>}
        {usableRecording && <button type="button" onClick={() => act(async () => setRaw(await request('raw', { recordingId })))}>Read raw preview</button>}
        {raw?.recordingId === recordingId && <div>
          <p>Retained raw page. Text decoding may split a UTF-8 character between pages.</p>
          <pre tabIndex={0}>{raw.text || 'No text in this page.'}</pre>
          <details><summary>Exact bytes (base64)</summary><pre tabIndex={0}>{raw.bytesBase64}</pre></details>
          <Gaps gaps={raw.gaps} omitted={raw.omittedGaps} />
          {raw.nextCursor && <button type="button" onClick={() => act(async () => {
            if (raw.nextCursor) setRaw(await request('raw', { recordingId, cursor: raw.nextCursor }));
          })}>Next raw page</button>}
        </div>}
      </fieldset>
      <fieldset disabled={busy || !!problem}>
        <legend>Parsed replay</legend>
        <label>Parser <select aria-label="Parser" value={activeProfileId ?? ''} onChange={event => { setProfileId(event.currentTarget.value); setLive(undefined); }}>
          <option value="">Select saved parser</option>
          {snapshot.profiles.map(item => <option key={item.id} value={item.id}>{item.mode} · {item.id}</option>)}
        </select></label>
        <button type="button" disabled={!usableRecording || !hasProfile || !activeProfileId || pending(derive)} onClick={() => act(async () => {
          if (!activeProfileId) return;
          const admitted = await request('derive', { projectRevision, recordingId, profileId: activeProfileId });
          setDerive(admitted);
          if (admitted.derivationId) setDerivationId(admitted.derivationId);
        })}>Create retained derivation</button>
        {derive && <p role="status">Derivation {derive.status}{derive.error ? ' · ' + derive.error : ''}</p>}
        <label>Retained derivation ID <input value={derivationId} maxLength={36} onChange={event => setDerivationId(event.currentTarget.value)} /></label>
        <button type="button" disabled={!derivationId} onClick={() => act(async () => {
          setReplay(undefined); setRetained(undefined); setChannelId('');
          setRetained({ derivationId, ...await request('inspect', { derivationId }) });
        })}>Open retained derivation</button>
        {retained && <div>
          <p>Recording {retained.recordingId} · {retained.profile.mode}</p>
          {retained.profile.channels.length === 0 && <p>This parser retained raw text without numeric channels. Use the raw preview.</p>}
          <label>Channel <select value={channelId} onChange={event => setChannelId(event.currentTarget.value)}>
            <option value="">Select channel</option>
            {retained.profile.channels.map(item => <option key={item.channelId} value={item.channelId}>{item.label} · {item.unit ?? 'Unknown unit'}</option>)}
          </select></label>
          <label>Start host receive elapsed (ms) <input type="number" min={0} step="any" value={start} onChange={event => setStart(Number(event.currentTarget.value))} /></label>
          <label>End host receive elapsed (ms) <input type="number" min={start} step="any" value={end} onChange={event => setEnd(Number(event.currentTarget.value))} /></label>
          <button type="button" disabled={!channelId || end < start} onClick={() => act(async () => {
            setReplay(undefined);
            setReplay(await request('replay', { derivationId: retained.derivationId, channelId, start, end }));
          })}>Load replay interval</button>
          {replay && <ReplayTable replay={replay} />}
        </div>}
      </fieldset>
      <RoboticsExperimentPanel snapshot={snapshot} selection={replay?.selection} request={request} act={act} busy={busy || !!problem} />
    </>}
  </section>;
}
