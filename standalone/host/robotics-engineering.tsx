import * as React from '@theia/core/shared/react';
import {
  isEngineeringReply, operationActive, sourcePath,
  type Engineering, type EngineeringReply, type Handoff, type Intent, type Operation, type RoboticsEngineeringService,
} from '../common/robotics-engineering-protocol';
import { RoboticsDatasheets } from './robotics-datasheets';
import '../../src/browser/robotics-engineering.css';

export type WorkspaceActions = {
  run(intent: Intent): Promise<EngineeringReply | undefined>;
  busy: boolean;
  revision: number;
  refreshKey: number;
};

export function RoboticsEngineeringWorkspace({ activity, service, sketchUri, hasDirtyCad }: {
  activity: 'Documents' | 'Artifacts';
  service: RoboticsEngineeringService;
  sketchUri: string;
  hasDirtyCad: (paths: string[]) => boolean;
}): React.ReactElement {
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState('');
  const [error, setError] = React.useState('');
  const [revision, setRevision] = React.useState(0);
  const [refreshKey, setRefreshKey] = React.useState(0);
  const [confirmation, setConfirmation] = React.useState<Extract<EngineeringReply, { kind: 'confirmation' }>>();
  const [handoff, setHandoff] = React.useState<Extract<EngineeringReply, { kind: 'handoff' }>>();
  const [operation, setOperation] = React.useState<{ requestId: string; receipt?: Operation }>();
  const inFlight = React.useRef(false);
  const mounted = React.useRef(true);
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  React.useEffect(() => { setConfirmation(undefined); }, [activity]);

  const run = React.useCallback(async (intent: Intent): Promise<EngineeringReply | undefined> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setConfirmation(undefined);
    try {
      const reply = await service.request({ schemaVersion: 1, sketchUri, intent });
      if (!mounted.current) return;
      if (!isEngineeringReply(reply)) throw new Error('The engineering service returned an invalid response.');
      setRevision(reply.revision);
      if (reply.kind === 'error') {
        if ('requestId' in intent && intent.action !== 'operation' && reply.message.includes('Admission outcome unknown')) {
          setOperation({ requestId: intent.requestId });
        }
        throw new Error(reply.message);
      }
      if (reply.kind === 'confirmation') setConfirmation(reply);
      if (reply.kind === 'handoff') {
        setHandoff(reply);
        setNotice(reply.message);
      }
      if (reply.kind === 'operation' && 'requestId' in intent) {
        setOperation({ requestId: intent.requestId, receipt: reply.operation });
        setNotice(`Operation ${reply.operation.operationId} · ${reply.operation.status}${reply.operation.detail ? ' · ' + reply.operation.detail : ''}`);
        if (!operationActive(reply.operation)) setRefreshKey(key => key + 1);
      }
      return reply;
    } catch (failure) {
      if (mounted.current) setError(failure instanceof Error ? failure.message : 'Engineering operation failed. Refresh retained evidence.');
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [service, sketchUri]);

  return <>
    {activity === 'Documents' ? <RoboticsDatasheets actions={{ run, busy, revision, refreshKey }} /> :
      <RoboticsArtifacts actions={{ run, busy, revision, refreshKey }} handoff={handoff} hasDirtyCad={hasDirtyCad} />}
    {busy && <p role="status">Reading or submitting engineering evidence…</p>}
    {confirmation && <section className="rw-engineering" aria-label="Confirm engineering handoff">
      <p>{confirmation.summary}</p>
      <div className="rw-spike-actions">
        <button type="button" onClick={() => { void run({ action: 'confirm', token: confirmation.token, requestId: crypto.randomUUID() }); }}>Confirm</button>
        <button type="button" onClick={() => setConfirmation(undefined)}>Cancel</button>
      </div>
    </section>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {operation && (!operation.receipt || operationActive(operation.receipt)) &&
      <button type="button" disabled={busy} onClick={() => { void run({ action: 'operation', requestId: operation.requestId }); }}>Check operation</button>}
    {handoff?.instructions && <details open>
      <summary>CAD viewer instructions and script</summary>
      {handoff.instructions.map((instruction, index) => <pre key={index}>{instruction}</pre>)}
    </details>}
  </>;
}

function RoboticsArtifacts({ actions, handoff, hasDirtyCad }: {
  actions: WorkspaceActions;
  handoff?: Extract<EngineeringReply, { kind: 'handoff' }>;
  hasDirtyCad: (paths: string[]) => boolean;
}): React.ReactElement {
  const { run, busy, revision, refreshKey } = actions;
  const [snapshot, setSnapshot] = React.useState<Extract<EngineeringReply, { kind: 'engineering' }>>();
  const [assetId, setAssetId] = React.useState('');
  const [generationId, setGenerationId] = React.useState('');
  const [cadDestination, setCadDestination] = React.useState('');
  const [format, setFormat] = React.useState<'step' | 'stl'>('step');
  const [directory, setDirectory] = React.useState('');
  const [source, setSource] = React.useState('');
  const [sheet, setSheet] = React.useState<Extract<EngineeringReply, { kind: 'sheet' }>>();
  const [checkedSource, setCheckedSource] = React.useState<string>();
  const [snapshotAvailable, setSnapshotAvailable] = React.useState(false);
  const cad = snapshot?.engineering.cad;
  const kicad = snapshot?.engineering.kicad;
  const asset = cad?.assets.find(item => item.assetId === assetId) ?? cad?.assets[0];
  const generation = kicad?.generations.find(item => item.generationId === generationId) ?? kicad?.generations[0];
  const dirty = !!asset && hasDirtyCad([asset.scriptRelativePath, asset.parameterRelativePath, asset.lockPath, ...asset.evidence.map(item => item.path)]);
  const savedSource = snapshotAvailable && kicad?.source?.path === source ? kicad?.source : null;
  const sourceDiverged = savedSource?.diverged ||
    (savedSource?.path === handoff?.sourcePath && !!handoff?.sourceHash && handoff.sourceHash !== savedSource?.sha256);
  const ready = snapshotAvailable && snapshot?.revision === revision;
  const canPublish = ready && !!generation && !!directory && !generation.stale;
  const lastGood = asset?.lastGood;
  const cadStale = asset?.stale || dirty || !ready;

  const refresh = React.useCallback((path?: string) => {
    void run({ action: 'engineering', ...(path ? { sourcePath: path } : {}) }).then(reply => {
      setSnapshotAvailable(reply?.kind === 'engineering');
      if (reply?.kind === 'engineering') {
        setSnapshot(previous => retainUnavailable(previous, reply));
      }
    });
  }, [run]);
  React.useEffect(() => { refresh(checkedSource); }, [refresh, refreshKey, checkedSource]);
  React.useEffect(() => {
    if (handoff?.sourcePath) {
      setSource(handoff.sourcePath);
      setCheckedSource(handoff.sourcePath);
    }
  }, [handoff]);
  React.useEffect(() => {
    if (!checkedSource || busy) return;
    const onFocus = () => refresh(checkedSource);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [busy, checkedSource, refresh]);

  function prepare(handoff: Handoff): void { void run({ action: 'prepare', handoff, revision }); }

  return <section className="rw-engineering" aria-label="Engineering artifacts">
    <button type="button" disabled={busy} onClick={() => refresh(checkedSource)}>Refresh saved inputs and receipts</button>
    <section aria-label="Scripted CAD">
      <h3>Scripted CAD</h3>
      {cad?.issue && <p role="status">{cad.issue}</p>}
      {cad && !cad.configured && <p>To generate, reopen with RWB_SPIKE_CAD_PYTHON_PATH set to the isolated CAD Python interpreter.</p>}
      {cad && !cad.assets.length && <p>Declare CAD assets in <code>mechanical/assets.json</code>.</p>}
      {asset && <>
        <label className="rw-engineering-field">CAD asset
          <select disabled={busy} value={asset.assetId} onChange={event => setAssetId(event.currentTarget.value)}>
            {cad!.assets.map(item => <option key={item.assetId} value={item.assetId}>{item.label}</option>)}
          </select>
        </label>
        <p>Saved script <code>{asset.scriptRelativePath}</code><br />Parameters <code>{asset.parameterRelativePath}</code><br />
          Environment lock <code>{asset.lockPath}</code></p>
        {dirty && <p>Save the open CAD input edits before generating.</p>}
        {asset.issues.map((issue, index) => <p key={index}>{issue}</p>)}
        {asset.latest && <p>Latest recorded operation {asset.latest.operationId} · {asset.latest.status}{asset.latest.detail && ` · ${asset.latest.detail}`}</p>}
        <button type="button" disabled={busy || !ready || dirty || !asset.fingerprint || !cad?.configured}
          onClick={() => prepare({ kind: 'generateCad', assetId: asset.assetId, fingerprint: asset.fingerprint! })}>Review production generation</button>
        {lastGood ? <details open>
          <summary>{cadStale ? 'Stale · retained last-good geometry' : 'Current validated geometry'}</summary>
          <p>Bounds {lastGood.boundsMm.join(' × ')} mm · Volume {lastGood.volumeMm3} mm³</p>
          <p>Revision {lastGood.revision} · CadQuery {lastGood.toolVersion} · {lastGood.finishedAt}</p>
          <p>Operation {lastGood.operationId}<br />Source snapshot {lastGood.snapshotId}<br />
            Input fingerprint <code>{lastGood.fingerprint}</code><br />Provenance artifact {lastGood.provenanceId}</p>
          <details>
            <summary>Parameters and output hashes</summary>
            <ul>
              {lastGood.parameters.map(parameter => <li key={parameter.name}>{parameter.name} · {parameter.value ?? 'Unknown'} {parameter.unit} · {parameter.basis}</li>)}
              <li>STEP SHA-256 <code>{lastGood.outputs.step}</code></li>
              <li>STL SHA-256 <code>{lastGood.outputs.stl}</code></li>
            </ul>
          </details>
          <button type="button" disabled={busy || !revision} onClick={() =>
            prepare({ kind: 'viewCad', assetId: asset.assetId, operationId: lastGood.operationId })}>Review viewer handoff</button>
          <details>
            <summary>Save validated native geometry</summary>
            <label className="rw-engineering-field">Format
              <select value={format} onChange={event => setFormat(event.currentTarget.value === 'stl' ? 'stl' : 'step')}>
                <option value="step">STEP</option><option value="stl">STL (mm)</option>
              </select>
            </label>
            <label className="rw-engineering-field">{`New file name (engineering-….${format})`}
              <input maxLength={160} value={cadDestination} onChange={event => setCadDestination(event.currentTarget.value)} />
            </label>
            <button type="button" disabled={busy || cadStale || !lastGood.production || !cadDestination}
              onClick={() => prepare({ kind: 'saveCad', assetId: asset.assetId, operationId: lastGood.operationId, format, destination: cadDestination })}>
              Review CAD export
            </button>
          </details>
        </details> : <p>No validated geometry has been retained.</p>}
      </>}
    </section>
    <section aria-label="KiCad schematics">
      <h3>KiCad schematics</h3>
      {kicad && <p>{kicad.reason}</p>}
      {kicad && !kicad.available && <p>Set RWB_SPIKE_KICAD_PATH to the supported KiCad CLI and reopen to generate or validate.</p>}
      <div className="rw-spike-actions">
        <button type="button" disabled={busy || !ready || !snapshot?.manifestHash || !kicad?.available} onClick={() => { void run({
          action: 'generateSchematic', manifestHash: snapshot!.manifestHash!, revision, requestId: crypto.randomUUID(),
        }); }}>Generate from saved pin mapping</button>
      </div>
      <label className="rw-engineering-field">Saved project schematic path
        <input placeholder="engineering-example/design.kicad_sch" maxLength={512} value={source}
          onChange={event => setSource(event.currentTarget.value)} />
      </label>
      <button type="button" disabled={busy || !sourcePath(source)} onClick={() => {
        if (checkedSource === source) refresh(source); else setCheckedSource(source);
      }}>Check saved schematic</button>
      {savedSource && <p>{sourceDiverged ? 'Diverged from retained evidence' : savedSource.sha256 ? 'Saved native bytes observed' : 'Saved file unavailable'}
        {savedSource.sha256 && <> · <code>{savedSource.sha256}</code></>}</p>}
      <button type="button" disabled={busy || !ready || !savedSource?.sha256 || !kicad?.available} onClick={() => { void run({
        action: 'validateSchematic', revision, sourcePath: savedSource!.path, sourceHash: savedSource!.sha256!, requestId: crypto.randomUUID(),
      }); }}>Validate saved schematic</button>
      {generation && <>
        <label className="rw-engineering-field">Retained schematic
          <select value={generation.generationId} onChange={event => setGenerationId(event.currentTarget.value)}>
            {kicad!.generations.map(item => <option key={item.generationId} value={item.generationId}>{item.date} · {item.fileName}</option>)}
          </select>
        </label>
        <p>{generation.stale || !ready || generation.sourcePath === savedSource?.path && sourceDiverged ? 'Stale' : 'Current receipt'} · ERC {generation.verdict} · Revision {generation.revision} · KiCad {generation.toolVersion}</p>
        <p>Source SHA-256 <code>{generation.sourceHash}</code><br />Dependency SHA-256 <code>{generation.dependencyHash}</code></p>
        {generation.diagnostics.length > 0 && <details><summary>Retained ERC diagnostics</summary>
          <ul>{generation.diagnostics.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </details>}
        {generation.sheets.map(item => <button key={item.sheetId} type="button" disabled={busy}
          onClick={() => { void run({ action: 'sheet', generationId: generation.generationId, sheetId: item.sheetId,
            sourceHash: generation.sourceHash, revision: generation.revision }).then(reply => { if (reply?.kind === 'sheet') setSheet(reply); }); }}>
          Show sheet {item.name}
        </button>)}
        {sheet?.generationId === generation.generationId && <div className="rw-engineering-preview">
          <img src={sheet.image} alt={sheet.stale || generation.stale || !ready ? 'Stale retained schematic preview' : 'Retained schematic preview'} />
        </div>}
        <label className="rw-engineering-field">New export directory (engineering-…)
          <input maxLength={160} value={directory} onChange={event => setDirectory(event.currentTarget.value)} />
        </label>
        <div className="rw-spike-actions">
          <button type="button" disabled={busy || !canPublish} onClick={() => prepare({
            kind: 'publishKicad', generationId: generation.generationId, sourceHash: generation.sourceHash, destination: directory, launch: false,
          })}>Review KiCad export</button>
          <button type="button" disabled={busy || !canPublish || !kicad?.gui} onClick={() => prepare({
            kind: 'publishKicad', generationId: generation.generationId, sourceHash: generation.sourceHash, destination: directory, launch: true,
          })}>Review export and open in KiCad</button>
        </div>
        {!kicad?.gui && <p>To open the independent copy from Workbench, configure RWB_SPIKE_KICAD_GUI_PATH with the local eeschema.exe.</p>}
      </>}
    </section>
  </section>;
}

function retainUnavailable(
  previous: Extract<EngineeringReply, { kind: 'engineering' }> | undefined,
  next: Extract<EngineeringReply, { kind: 'engineering' }>,
): Extract<EngineeringReply, { kind: 'engineering' }> {
  if (!previous) return next;
  const { cad, kicad } = next.engineering;
  const retained: Engineering = {
    cad: cad.issue ? { ...cad, assets: previous.engineering.cad.assets.map(asset => ({ ...asset, stale: true })) } : cad,
    kicad: next.manifestHash === null ? { ...kicad, generations: previous.engineering.kicad.generations.map(item => ({ ...item, stale: true })) } : kicad,
  };
  return { ...next, engineering: retained };
}
