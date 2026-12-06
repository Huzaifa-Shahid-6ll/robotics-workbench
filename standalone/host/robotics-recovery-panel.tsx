import * as React from '@theia/core/shared/react';
import type {
  RecoveryDiagnosticExport, RecoveryFault, RecoveryHistory, RecoveryReceipt, RecoveryReply, RecoveryRequest,
  RoboticsRecoveryService, SetupSnapshot, SetupTool, ToolchainSnapshot,
} from '../common/robotics-recovery-protocol';
import '../../src/browser/robotics-recovery.css';

type Props = {
  service: RoboticsRecoveryService;
  projectId?: string;
  pickDiagnosticDestination: () => Promise<string | undefined>;
  onReconnect: () => void;
};
type Reply<K extends RecoveryReply['kind']> = Extract<RecoveryReply, { kind: K }>;
type AcknowledgementReview = Reply<'acknowledgement-review'>;
type DiagnosticReview = Reply<'diagnostics-preview'>;
type WithoutVersion<T> = T extends RecoveryRequest ? Omit<T, 'schemaVersion'> : never;
type Request = WithoutVersion<RecoveryRequest>;
type Operation = {
  current: () => boolean;
  request: <K extends RecoveryReply['kind']>(input: Request, kind: K, unknownEffect?: string) => Promise<Reply<K> | undefined>;
};

const tools: Record<SetupTool['id'], string> = {
  companion: 'Companion runtime', 'arduino-cli': 'Arduino CLI', codex: 'Codex', opencode: 'OpenCode',
  'kicad-cli': 'KiCad CLI', 'cad-python': 'CAD Python',
};
const toolStates: Record<SetupTool['state'], string> = {
  available: 'Available', present: 'Executable present', 'not-configured': 'Not configured', missing: 'Missing', failed: 'Check failed',
};
const kinds: Record<RecoveryReceipt['kind'], string> = {
  compile: 'Compile', upload: 'Upload', 'serial-capture': 'Serial capture', 'kicad-export': 'KiCad export',
  'cad-generate': 'CAD generation', 'document-ingest': 'Document ingestion', 'experiment-record': 'Experiment record',
};
const states: Record<RecoveryReceipt['status'], string> = {
  queued: 'Queued', running: 'Running', 'awaiting-input': 'Awaiting input', succeeded: 'Succeeded',
  failed: 'Failed', cancelled: 'Cancelled', 'outcome-unknown': 'Outcome unknown',
};

function SetupDetails({ setup, toolchain }: { setup: SetupSnapshot; toolchain?: ToolchainSnapshot }): React.ReactElement {
  return <>
    <p>Companion {setup.companion}. Codex and OpenCode are optional. Executable presence only confirms a file was found.</p>
    <ul className="rw-recovery-list">
      {setup.tools.map(tool => <li key={tool.id}>
        <details>
          <summary>{tools[tool.id]} · {toolStates[tool.state]}</summary>
          <dl>
            <dt>Executable</dt><dd>{tool.executablePath ?? 'Unavailable'}</dd>
            <dt>Version</dt><dd>{tool.version ?? 'Unverified'}</dd>
            <dt>Observed at</dt><dd>{tool.observedAt ?? 'Unchecked'}</dd>
            {tool.authentication === 'unverified' && <><dt>Authentication</dt><dd>Unverified</dd></>}
          </dl>
        </details>
      </li>)}
    </ul>
    {toolchain && <dl className="rw-recovery-facts">
      <dt>Checked Arduino CLI</dt><dd>{toolchain.executablePath}</dd>
      <dt>Version</dt><dd>{toolchain.version}</dd>
      <dt>Checked at</dt><dd>{toolchain.checkedAt}</dd>
      <dt>Measured capabilities</dt><dd>JSON compile output and exact firmware file upload support</dd>
      <dt>Installed cores</dt><dd>{toolchain.cores.map(core => `${core.id} ${core.version}`).join(', ') || 'None found'}</dd>
      <dt>Supported upload targets</dt><dd>{toolchain.supportedUploadFqbns.join(', ') || 'None observed'}</dd>
    </dl>}
  </>;
}

function ReceiptDetails({ receipt }: { receipt: RecoveryReceipt }): React.ReactElement {
  return <dl className="rw-recovery-facts">
    <dt>Operation</dt><dd>{receipt.operationId}</dd>
    <dt>Type and state</dt><dd>{kinds[receipt.kind]} · {states[receipt.status]}</dd>
    <dt>Project</dt><dd>{receipt.projectId} · Revision {receipt.expectedProjectRevision}</dd>
    <dt>Request</dt><dd>{receipt.requestId}</dd>
    <dt>Created</dt><dd>{receipt.createdAt}</dd>
    <dt>Started</dt><dd>{receipt.startedAt ?? 'Unrecorded'}</dd>
    <dt>Finished</dt><dd>{receipt.finishedAt ?? 'Unrecorded'}</dd>
    <dt>Source snapshot</dt><dd>{receipt.sourceSnapshotId ?? 'Unrecorded'}</dd>
    {(receipt.deviceId || receipt.kind === 'upload') && <><dt>Original device</dt><dd>{receipt.deviceId ?? 'Unrecorded'}</dd></>}
    {receipt.kind === 'upload' && <>
      <dt>Firmware SHA-256</dt><dd>{receipt.firmwareArtifactSha256 ?? 'Unrecorded'}</dd>
    </>}
    <dt>Retained artifacts</dt><dd>{receipt.artifacts.length ? <ul>{receipt.artifacts.map(artifact =>
      <li key={artifact.artifactId}>{artifact.artifactId} · SHA-256 {artifact.sha256}</li>)}</ul> : 'None recorded'}</dd>
    {receipt.fault && <><dt>Recovery guidance</dt><dd>{receipt.fault.message} ({receipt.fault.code})</dd></>}
  </dl>;
}

export function RoboticsRecoveryPanel(props: Props): React.ReactElement {
  // A project switch unmounts the old reviews, drafts and pending picker continuation.
  return <ProjectRecoveryPanel key={props.projectId} {...props} />;
}

function ProjectRecoveryPanel({ service, projectId, pickDiagnosticDestination, onReconnect }: Props): React.ReactElement {
  const scope = React.useRef<{ busy: boolean; ackToken?: string; exportToken?: string } | undefined>(undefined);
  const id = React.useId();
  const receiptHeading = React.useRef<HTMLHeadingElement>(null);
  const reviewHeading = React.useRef<HTMLHeadingElement>(null);
  const diagnosticHeading = React.useRef<HTMLHeadingElement>(null);
  const [setup, setSetup] = React.useState<SetupSnapshot>();
  const [toolchain, setToolchain] = React.useState<ToolchainSnapshot>();
  const [history, setHistory] = React.useState<RecoveryHistory>();
  const [receipt, setReceipt] = React.useState<RecoveryReceipt>();
  const [ackReview, setAckReview] = React.useState<AcknowledgementReview>();
  const [note, setNote] = React.useState('');
  const [terminated, setTerminated] = React.useState(false);
  const [acknowledgedOperations, setAcknowledgedOperations] = React.useState<string[]>([]);
  const [diagnosticReview, setDiagnosticReview] = React.useState<DiagnosticReview>();
  const [exportResult, setExportResult] = React.useState<RecoveryDiagnosticExport>();
  const [busy, setBusy] = React.useState('');
  const [feedback, setFeedback] = React.useState('');
  const [fault, setFault] = React.useState<RecoveryFault>();
  const [uncertain, setUncertain] = React.useState<string>();
  const [requiresRefresh, setRequiresRefresh] = React.useState(false);
  const [historyFresh, setHistoryFresh] = React.useState(false);
  const available = Boolean(projectId && setup?.projectId === projectId && setup.companion === 'ready' && !requiresRefresh);
  const canInspect = available && historyFresh;

  function clearAcknowledgementReview(): void {
    if (scope.current) scope.current.ackToken = undefined;
    setAckReview(undefined);
    setTerminated(false);
  }

  function clearDiagnosticReview(): void {
    if (scope.current) scope.current.exportToken = undefined;
    setDiagnosticReview(undefined);
  }

  function run(label: string, execute: (operation: Operation) => Promise<void>): void {
    const active = scope.current;
    if (!active || active.busy) return;
    active.busy = true;
    const current = (): boolean => scope.current === active;
    setBusy(label);
    setFeedback('');
    setFault(undefined);
    let potentialEffect: string | undefined;

    function fail(error: RecoveryFault): void {
      if (['UNAUTHORIZED_SCOPE', 'COMPANION_DISCONNECTED', 'REVISION_CONFLICT'].includes(error.code)) {
        setRequiresRefresh(true);
        clearAcknowledgementReview();
        clearDiagnosticReview();
      }
      if (error.code === 'OUTCOME_UNKNOWN' && potentialEffect) setUncertain(potentialEffect);
      else setFault(error);
    }

    async function request<K extends RecoveryReply['kind']>(input: Request, kind: K, unknownEffect?: string): Promise<Reply<K> | undefined> {
      if (!current()) return undefined;
      potentialEffect = unknownEffect;
      const reply = await service.request({ ...input, schemaVersion: 1 });
      if (!current()) return undefined;
      if (reply?.schemaVersion === 1 && reply.kind === 'error') {
        fail(reply.error);
        return undefined;
      }
      if (reply?.schemaVersion !== 1 || reply.kind !== kind) throw new Error('Unexpected recovery response');
      return reply as Reply<K>;
    }

    void execute({ current, request }).catch(() => {
      if (!current()) return;
      if (potentialEffect) setUncertain(potentialEffect);
      else setFault({ code: 'RECOVERY_UNAVAILABLE', message: 'The recovery action could not finish. Check setup and retained evidence.', next: 'review-history' });
    }).finally(() => {
      active.busy = false;
      if (current()) setBusy('');
    });
  }

  async function load(action: 'setup' | 'reconnect', { request, current }: Operation): Promise<void> {
    setRequiresRefresh(true);
    setHistoryFresh(false);
    setToolchain(undefined);
    clearAcknowledgementReview();
    clearDiagnosticReview();
    const result = await request({ action }, 'setup');
    if (!result || !current()) return;
    setSetup(result.setup);
    if (result.setup.companion !== 'ready') return;
    if (action === 'reconnect') onReconnect();
    if (!current() || !projectId || result.setup.projectId !== projectId) return;
    setRequiresRefresh(false);
    const retained = await request({ action: 'history', projectId }, 'history');
    if (!retained || !current()) return;
    if (retained.history.projectId !== projectId) throw new Error('Unexpected history scope');
    setHistory(retained.history);
    setReceipt(undefined);
    setNote('');
    setHistoryFresh(true);
    setFeedback('Retained history updated.');
  }

  React.useLayoutEffect(() => {
    scope.current = { busy: false };
    run('Reading setup', operation => load('setup', operation));
    return () => { scope.current = undefined; };
  }, [service]);
  React.useLayoutEffect(() => { if (receipt) receiptHeading.current?.focus(); }, [receipt]);
  React.useLayoutEffect(() => { if (ackReview) reviewHeading.current?.focus(); }, [ackReview]);
  React.useLayoutEffect(() => { if (diagnosticReview) diagnosticHeading.current?.focus(); }, [diagnosticReview]);

  function moreHistory(): void {
    if (!projectId || !canInspect || !history?.nextCursor) return;
    const cursor = history.nextCursor;
    run('Loading older operations', async ({ request, current }) => {
      const result = await request({ action: 'history', projectId, cursor }, 'history');
      if (!result || !current()) return;
      if (result.history.projectId !== projectId) throw new Error('Unexpected history scope');
      if (result.history.projectRevision !== history.projectRevision) {
        setHistoryFresh(false);
        clearAcknowledgementReview();
        clearDiagnosticReview();
        setFeedback('The project revision changed. Refresh setup and history.');
        return;
      }
      const ids = new Set(history.operations.map(item => item.operationId));
      setHistory({ ...result.history, operations: [...history.operations, ...result.history.operations.filter(item => !ids.has(item.operationId))] });
      setFeedback('Older operations loaded.');
    });
  }

  function inspect(operationId: string): void {
    if (!canInspect || !projectId) return;
    run('Reading retained receipt', async ({ request, current }) => {
      clearAcknowledgementReview();
      if (receipt?.operationId !== operationId) setNote('');
      const result = await request({ action: 'receipt', projectId, operationId }, 'receipt');
      if (!result || !current()) return;
      if (result.receipt.projectId !== projectId || result.receipt.operationId !== operationId) throw new Error('Unexpected receipt scope');
      setReceipt(result.receipt);
      setFeedback('Retained receipt opened.');
    });
  }

  function prepareAcknowledgement(): void {
    if (!projectId || !canInspect || !receipt?.deviceId || receipt.kind !== 'upload' || receipt.status !== 'outcome-unknown') return;
    const { operationId, deviceId } = receipt;
    run('Reading current device observation', async ({ request, current }) => {
      clearAcknowledgementReview();
      const result = await request({ action: 'prepare-acknowledgement', projectId, operationId }, 'acknowledgement-review');
      if (!result || !current() || !scope.current) return;
      if (result.receipt.projectId !== projectId || result.receipt.operationId !== operationId || result.receipt.deviceId !== deviceId ||
          result.receipt.kind !== 'upload' || result.receipt.status !== 'outcome-unknown' || result.device.deviceId !== deviceId) {
        throw new Error('Unexpected acknowledgement scope');
      }
      scope.current.ackToken = result.token;
      setReceipt(result.receipt);
      setAckReview(result);
      setFeedback('Current device observation ready for review.');
    });
  }

  function acknowledge(): void {
    if (!projectId || !canInspect || !ackReview || scope.current?.ackToken !== ackReview.token || !terminated || !note.trim()) return;
    const { token, receipt: reviewed, device } = ackReview;
    run('Recording uploader acknowledgment', async ({ request, current }) => {
      clearAcknowledgementReview();
      receiptHeading.current?.focus();
      const unknown = `Acknowledgment outcome unknown for operation ${reviewed.operationId}. Inspect the retained receipt and current device state before another action.`;
      const reply = await request({ action: 'acknowledge', projectId, token, confirmed: true, note: note.trim() }, 'acknowledged', unknown);
      if (!reply || !current()) return;
      if (reply.result.operationId !== reviewed.operationId || reply.result.deviceId !== device.deviceId ||
          reply.result.observationId !== device.observationId || reply.result.acknowledged !== true || reply.result.firmwareState !== 'unknown') {
        throw new Error('Unexpected acknowledgement result');
      }
      setAcknowledgedOperations(previous => [...previous, reviewed.operationId]);
      setNote('');
      setFeedback('Uploader acknowledgment recorded. The upload outcome and firmware state remain unknown.');
    });
  }

  function previewDiagnostics(): void {
    if (!projectId || !available) return;
    run('Preparing redacted diagnostics', async ({ request, current }) => {
      clearDiagnosticReview();
      const reply = await request({ action: 'diagnostics-preview', projectId }, 'diagnostics-preview');
      if (!reply || !current() || !scope.current) return;
      if (reply.preview.projectId !== projectId) throw new Error('Unexpected diagnostic scope');
      scope.current.exportToken = reply.token;
      setDiagnosticReview(reply);
      setFeedback('Redacted diagnostic preview ready.');
    });
  }

  function exportDiagnostics(): void {
    if (!projectId || !available || !diagnosticReview || scope.current?.exportToken !== diagnosticReview.token) return;
    const { token, preview } = diagnosticReview;
    run('Choosing local diagnostic destination', async ({ request, current }) => {
      const destination = await pickDiagnosticDestination();
      if (!current()) return;
      if (!destination) {
        setFeedback('Save cancelled. The diagnostic preview is still open.');
        return;
      }
      clearDiagnosticReview();
      diagnosticHeading.current?.focus();
      setBusy('Exporting reviewed diagnostics');
      const unknown = `Export outcome unknown. Check ${destination} for SHA-256 ${preview.bundleSha256} before another export.`;
      const reply = await request({ action: 'diagnostics-export', projectId, token, confirmed: true, destination }, 'diagnostics-exported', unknown);
      if (!reply || !current()) return;
      if (reply.result.previewId !== preview.previewId || reply.result.bundleSha256 !== preview.bundleSha256 ||
          reply.result.byteLength !== preview.byteLength) throw new Error('Unexpected diagnostic export result');
      setExportResult(reply.result);
      setFeedback('Reviewed diagnostics exported.');
    });
  }

  const disabled = Boolean(busy);
  return <section className="rw-recovery" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`}>Setup and recovery</h2>
    <div className="rw-recovery-feedback">
      <div role="status">{busy || feedback}</div>
      {fault && <p role="alert">{fault.message} ({fault.code})</p>}
      {uncertain && <div className="rw-recovery-uncertain">
        <p role="alert">{uncertain}</p>
        <button type="button" onClick={() => setUncertain(undefined)}>Dismiss outcome notice</button>
      </div>}
    </div>
    <section aria-labelledby={`${id}-setup`}>
      <h3 id={`${id}-setup`}>Local setup</h3>
      <div className="rw-spike-actions">
        <button type="button" aria-disabled={disabled} onClick={() => run('Refreshing setup and history', operation => load('setup', operation))}>Refresh setup and history</button>
        <button type="button" aria-disabled={disabled} onClick={() => run('Reconnecting companion', operation => load('reconnect', operation))}>Reconnect companion</button>
        <button type="button" disabled={!available} aria-disabled={disabled || !available} onClick={() => {
          if (!projectId || !available) return;
          run('Checking Arduino toolchain', async ({ request, current }) => {
            setToolchain(undefined);
            const result = await request({ action: 'check-toolchain', projectId }, 'toolchain');
            if (!result || !current()) return;
            setToolchain(result.toolchain);
            setFeedback('Arduino toolchain check complete.');
          });
        }}>Check Arduino toolchain</button>
      </div>
      {setup && <SetupDetails setup={setup} toolchain={toolchain} />}
    </section>
    <section aria-labelledby={`${id}-history`}>
      <h3 id={`${id}-history`}>Retained operation history</h3>
      {!canInspect && <p>{projectId ? 'Refresh setup and history against the ready companion to review current evidence.' : 'Open a workbench project and connect its companion to inspect retained evidence.'}</p>}
      {history && <>
        <p>Project {history.projectId} · Revision {history.projectRevision}{canInspect ? '' : ' · Last loaded'}</p>
        <p>{history.notice}</p>
        <p>Storage evidence · {history.storage.quarantined} quarantined, {history.storage.missing} missing, {history.storage.corrupt} corrupt.</p>
        {history.operations.length ? <ul className="rw-recovery-list rw-recovery-operations">
          {history.operations.map(item => <li key={item.operationId}>
            <strong>{kinds[item.kind]}</strong> · <span data-unknown={item.status === 'outcome-unknown'}>{states[item.status]}</span>
            <p><time dateTime={item.createdAt}>{item.createdAt}</time> · {item.artifactCount} artifacts · {item.operationId}</p>
            {item.fault && <p>{item.fault.message} ({item.fault.code})</p>}
            <button type="button" disabled={!canInspect} aria-disabled={disabled || !canInspect}
              aria-label={`Inspect ${kinds[item.kind]} receipt ${item.operationId}`} onClick={() => inspect(item.operationId)}>Inspect receipt</button>
          </li>)}
        </ul> : <p>No retained operations.</p>}
        {history.nextCursor && <button type="button" disabled={!canInspect} aria-disabled={disabled || !canInspect} onClick={moreHistory}>Load older operations</button>}
      </>}
      {receipt && <div className="rw-recovery-evidence">
        <h4 ref={receiptHeading} tabIndex={-1}>Retained receipt</h4>
        <ReceiptDetails receipt={receipt} />
        {receipt.kind === 'upload' && receipt.status === 'outcome-unknown' && <>
          <p>The upload outcome and firmware state remain unknown.</p>
          {acknowledgedOperations.includes(receipt.operationId) ? <p>Stopped uploader acknowledged.</p> :
            <button type="button" disabled={!canInspect || !receipt.deviceId} aria-disabled={disabled || !canInspect || !receipt.deviceId}
              onClick={prepareAcknowledgement}>Review current device for acknowledgment</button>}
        </>}
        {ackReview && canInspect && <form className="rw-recovery-evidence" aria-labelledby={`${id}-review`}
          onSubmit={event => { event.preventDefault(); acknowledge(); }}>
          <h4 id={`${id}-review`} ref={reviewHeading} tabIndex={-1}>Review stopped uploader</h4>
          <p>Confirm the uploader has terminated before releasing the device reservation. The original receipt and firmware state remain unknown.</p>
          <dl className="rw-recovery-facts">
            <dt>Device</dt><dd>{ackReview.device.deviceId}</dd>
            <dt>Observed port</dt><dd>{ackReview.device.transportPath}</dd>
            <dt>Observation</dt><dd>{ackReview.device.observationId}</dd>
            <dt>Observed at</dt><dd>{ackReview.device.observedAt}</dd>
            <dt>Reviewed project revision</dt><dd>{ackReview.projectRevision}</dd>
          </dl>
          <fieldset disabled={disabled}>
            <label>How did you confirm the uploader stopped?
              <textarea value={note} required maxLength={2048} onChange={event => setNote(event.currentTarget.value)} />
            </label>
            <label className="rw-recovery-confirm">
              <input type="checkbox" checked={terminated} required onChange={event => setTerminated(event.currentTarget.checked)} />
              I confirmed the uploader process stopped for this operation.
            </label>
            <div className="rw-spike-actions">
              <button type="submit" disabled={!terminated || !note.trim()}>Acknowledge stopped uploader</button>
              <button type="button" onClick={() => { clearAcknowledgementReview(); receiptHeading.current?.focus(); }}>Close review</button>
            </div>
          </fieldset>
        </form>}
      </div>}
    </section>
    <section aria-labelledby={`${id}-diagnostics`}>
      <h3 id={`${id}-diagnostics`} ref={diagnosticHeading} tabIndex={-1}>Local diagnostics</h3>
      <button type="button" disabled={!available} aria-disabled={disabled || !available} onClick={previewDiagnostics}>Preview redacted diagnostics</button>
      {diagnosticReview && available && <div className="rw-recovery-evidence">
        <p>Revision {diagnosticReview.preview.projectRevision} · {diagnosticReview.preview.createdAt} · {diagnosticReview.preview.byteLength} bytes</p>
        <p>SHA-256 {diagnosticReview.preview.bundleSha256}</p>
        <label>Redacted JSON preview<textarea readOnly value={diagnosticReview.preview.text} rows={10} /></label>
        <button type="button" aria-disabled={disabled} onClick={exportDiagnostics}>Choose destination and export reviewed JSON</button>
      </div>}
      {exportResult && <dl className="rw-recovery-facts">
        <dt>Exported to</dt><dd>{exportResult.destination}</dd>
        <dt>SHA-256</dt><dd>{exportResult.bundleSha256}</dd>
        <dt>Bytes written</dt><dd>{exportResult.byteLength}</dd>
      </dl>}
    </section>
  </section>;
}
