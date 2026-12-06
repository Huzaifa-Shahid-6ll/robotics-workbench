import * as React from '@theia/core/shared/react';
import type { Actions, Comparison, Selection, Snapshot } from '../common/robotics-telemetry-protocol';

type Props = {
  snapshot: Snapshot;
  selection?: Selection;
  request: <K extends keyof Actions>(action: K, params: Actions[K][0]) => Promise<Actions[K][1]>;
  act: (action: () => Promise<void>) => void;
  busy: boolean;
};

export function RoboticsExperimentPanel({ snapshot, selection, request, act, busy }: Props): React.ReactElement {
  const [procedureId, setProcedureId] = React.useState('');
  const [setup, setSetup] = React.useState('');
  const [runId, setRunId] = React.useState('');
  const [otherId, setOtherId] = React.useState('');
  const [comparison, setComparison] = React.useState<{ revisionIds: [string, string]; result: Comparison }>();
  const run = snapshot.runs.find(item => item.experimentId === runId);
  const other = snapshot.runs.find(item => item.experimentId === otherId);
  const projectRevision = snapshot.project.projectRevision;
  const runRevision = run ? { projectRevision, experimentId: run.experimentId, expectedRevisionId: run.revisionId } : undefined;
  const current = comparison && run?.revisionId === comparison.revisionIds[0] && other?.revisionId === comparison.revisionIds[1] ? comparison.result : undefined;
  const next = run?.lifecycle === 'draft' ? 'ready' : run?.lifecycle === 'ready' ? 'running' : run?.lifecycle === 'running' ? 'completed' : undefined;
  return <section aria-label="Experiments">
    <h3>Experiments</h3>
    <p>Run lifecycle and recorded judgment are separate. Serial samples alone cannot verify physical behavior.</p>
    <fieldset disabled={busy}>
      <legend>New run from retained recording</legend>
      <label>Procedure <select value={procedureId} onChange={event => setProcedureId(event.currentTarget.value)}>
        <option value="">Select procedure</option>
        {snapshot.procedures.map(item => <option key={item.procedureId} value={item.procedureId}>{item.title} (v{item.version})</option>)}
      </select></label>
      <label>Declared setup <textarea value={setup} maxLength={8192} onChange={event => setSetup(event.currentTarget.value)} /></label>
      <button type="button" disabled={!selection || !procedureId || !setup.trim()} onClick={() => act(async () => {
        if (!selection) return;
        const created = await request('createRun', { projectRevision, procedureId, recordingId: selection.recordingId, setup });
        setRunId(created.experimentId);
        setSetup('');
      })}>Create draft</button>
    </fieldset>
    <fieldset disabled={busy}>
      <legend>Retained runs</legend>
      <label>Run <select value={runId} onChange={event => setRunId(event.currentTarget.value)}>
        <option value="">Select run</option>
        {snapshot.runs.map(item => <option key={item.experimentId} value={item.experimentId}>{item.title} · {item.lifecycle} · {item.experimentId}</option>)}
      </select></label>
      {run && runRevision && <div>
        <dl>
          <dt>Run revision</dt><dd>{run.revisionId}</dd>
          <dt>Design revision</dt><dd>{run.projectRevision}</dd>
          <dt>Acquisition</dt><dd>{run.lifecycle}</dd>
          <dt>Recorded judgment</dt><dd>{run.outcome}</dd>
          <dt>Recordings</dt><dd>{run.recordingIds.join(', ') || 'None attached'}</dd>
        </dl>
        <details><summary>Evidence limitations</summary><ul>{run.limitations.map((item, index) => <li key={index}>{item}</li>)}</ul></details>
        {next && <button type="button" onClick={() => act(async () => {
          await request('transitionRun', { ...runRevision, lifecycle: next });
        })}>{next === 'ready' ? 'Mark ready' : next === 'running' ? 'Start run record' : 'Complete run record'}</button>}
        {next && <button type="button" onClick={() => act(async () => {
          await request('transitionRun', { ...runRevision, lifecycle: 'aborted' });
        })}>Abort run record</button>}
        <button type="button" disabled={!selection || !['ready', 'running'].includes(run.lifecycle)} onClick={() => act(async () => {
          if (selection) await request('attachRun', { ...runRevision, selection });
        })}>Attach loaded replay interval</button>
      </div>}
      <label>Compare with <select value={otherId} onChange={event => setOtherId(event.currentTarget.value)}>
        <option value="">Select second run</option>
        {snapshot.runs.filter(item => item.experimentId !== runId).map(item => <option key={item.experimentId} value={item.experimentId}>{item.title} · {item.lifecycle} · {item.experimentId}</option>)}
      </select></label>
      <button type="button" disabled={!run || !other || runId === otherId} onClick={() => act(async () => {
        if (!run || !other) return;
        setComparison(undefined);
        const revisionIds: [string, string] = [run.revisionId, other.revisionId];
        const result = await request('compare', { experimentIds: [run.experimentId, other.experimentId], revisionIds });
        setComparison({ revisionIds, result });
      })}>Compare selected runs</button>
    </fieldset>
    {current && <section aria-label="Comparison result">
      <p role="status">{current.compatible ? 'Compatible retained intervals. Physical judgment is unevaluated by comparison.' : 'Comparison blocked for these intervals.'}</p>
      {current.warnings.length > 0 && <ul>{current.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>}
      <table>
        <caption>Run configuration</caption>
        <thead><tr><th scope="col">Field</th><th scope="col">Selected run</th><th scope="col">Second run</th></tr></thead>
        <tbody>{current.differences.map(item => <tr key={item.field}><th scope="row">{item.field}</th><td>{item.values[0]}</td><td>{item.values[1]}</td></tr>)}</tbody>
      </table>
      {current.metrics.map(entry => <table key={entry.experimentId}>
        <caption>Host receive interval statistics for {entry.experimentId}</caption>
        <thead><tr><th scope="col">Channel</th><th scope="col">Unit</th><th scope="col">Samples</th><th scope="col">Min</th><th scope="col">Max</th><th scope="col">Mean</th></tr></thead>
        <tbody>{entry.statistics.map(stat => <tr key={stat.channelId}><th scope="row">{stat.channelId}</th><td>{stat.unit}</td><td>{stat.count}</td><td>{stat.min ?? '—'}</td><td>{stat.max ?? '—'}</td><td>{stat.mean ?? '—'}</td></tr>)}</tbody>
      </table>)}
    </section>}
  </section>;
}
