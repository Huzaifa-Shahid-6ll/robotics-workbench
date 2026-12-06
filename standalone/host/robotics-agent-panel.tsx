import * as React from '@theia/core/shared/react';
import URI from '@theia/core/lib/common/uri';
import {
  activeAgent, agentDraftLimit, agentObject, agentProvider, agentUuid, isAgentReply,
  type AgentIntent, type AgentProvider, type AgentTaskItem, type AgentTaskView, type RoboticsAgentService,
} from '../common/robotics-agent-protocol';
import type { RoboticsDocuments } from './robotics-documents';

type Props = {
  sketchUri: string;
  service: RoboticsAgentService;
  documents: RoboticsDocuments;
  hasDirtySource?: () => boolean;
};
type Composer = { draft: string; modelId: string; providerId: AgentProvider; taskId: string };
const empty: Composer = { draft: '', modelId: '', providerId: 'codex', taskId: '' };
const credentials = /(?:-----BEGIN [^-]*PRIVATE KEY-----|\bBearer\s+[A-Za-z0-9._~+/=-]{8,}|\bsk-(?:proj-)?[A-Za-z0-9_-]{16,}|["']?(?:api[-_]?key|(?:access|refresh)[-_]?token|password|credentials|secret|authorization)["']?\s*[=:]\s*["']?[^\s"']{8,})/i;
const safeMessage = (error: unknown) => error instanceof Error ? error.message : 'Agent unavailable. Refresh retained state.';

function restore(projectId: string): Composer {
  try {
    const saved = agentObject(JSON.parse(sessionStorage.getItem('rwb:agent:' + projectId) ?? 'null'));
    return {
      draft: typeof saved.draft === 'string' && !credentials.test(saved.draft) ? saved.draft.slice(0, agentDraftLimit) : '',
      modelId: typeof saved.modelId === 'string' && !credentials.test(saved.modelId) ? saved.modelId.slice(0, 256) : '',
      providerId: agentProvider(saved.providerId) ? saved.providerId : empty.providerId,
      taskId: agentUuid(saved.taskId) ? saved.taskId : '',
    };
  } catch {
    return empty;
  }
}

export function RoboticsAgentPanel({ sketchUri, service, documents, hasDirtySource }: Props): React.ReactElement {
  const [project, setProject] = React.useState<{ id: string; revision: number }>();
  const [composer, setComposer] = React.useState(empty);
  const [tasks, setTasks] = React.useState<AgentTaskItem[]>([]);
  const [task, setTask] = React.useState<AgentTaskView>();
  const [error, setError] = React.useState('');
  const [readiness, setReadiness] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const acting = React.useRef(false);
  const projectId = React.useRef<string>();
  const composerRef = React.useRef(composer);
  const submitted = React.useRef<{ taskId: string; draft: string }>();

  const request = React.useCallback(async (intent: AgentIntent) => {
    const reply: unknown = await service.request({ ...intent, schemaVersion: 1, sketchUri });
    if (!isAgentReply(reply)) throw new Error('The native agent reply is invalid.');
    if (reply.kind === 'error') throw new Error(reply.message);
    return reply;
  }, [service, sketchUri]);

  const remember = React.useCallback((values: Partial<Composer>) => {
    const next = { ...composerRef.current, ...values };
    composerRef.current = next;
    setComposer(next);
    if (projectId.current) {
      try {
        sessionStorage.setItem('rwb:agent:' + projectId.current, JSON.stringify({
          ...next, draft: credentials.test(next.draft) ? '' : next.draft, modelId: credentials.test(next.modelId) ? '' : next.modelId,
        }));
      } catch {
        // The current in-memory draft stays available when browser storage is disabled.
      }
    }
  }, []);

  const refresh = React.useCallback(async () => {
    const reply = await request({ action: 'list' });
    if (reply.kind !== 'list') throw new Error('The project did not return a task list.');
    if (projectId.current !== reply.projectId) {
      projectId.current = reply.projectId;
      const saved = restore(reply.projectId);
      remember({ ...saved, taskId: saved.taskId || reply.tasks[reply.tasks.length - 1]?.taskId || '' });
      setTask(undefined);
    }
    setProject({ id: reply.projectId, revision: reply.projectRevision });
    setTasks(reply.tasks);
  }, [request, remember]);

  React.useEffect(() => { void refresh().catch(error => setError(safeMessage(error))); }, [refresh]);

  const selectedId = composer.taskId;
  const status = task?.taskId === selectedId ? task.status : undefined;
  React.useEffect(() => {
    if (status !== 'succeeded' || submitted.current?.taskId !== selectedId) return;
    if (composerRef.current.draft === submitted.current.draft) remember({ draft: '' });
    submitted.current = undefined;
  }, [status, selectedId, remember]);

  React.useEffect(() => {
    if (!selectedId || busy) return;
    let closed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const reply = await request({ action: 'get', taskId: selectedId });
        if (reply.kind !== 'task') throw new Error('The native agent task is unavailable.');
        if (closed) return;
        setTask(reply.task);
        setTasks(items => items.map(item => item.taskId === selectedId ? { ...item, status: reply.task.status } : item));
        if (activeAgent(reply.task.status)) timer = setTimeout(() => { void load(); }, 1100);
      } catch (error) {
        if (!closed) setError(safeMessage(error));
      }
    };
    void load();
    return () => {
      closed = true;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [busy, request, selectedId]);

  function act(action: () => Promise<void>): void {
    if (acting.current) return;
    acting.current = true;
    setBusy(true);
    setError('');
    void action().catch(error => setError(safeMessage(error))).finally(() => {
      acting.current = false;
      setBusy(false);
    });
  }

  function showTask(reply: Awaited<ReturnType<typeof request>>): void {
    if (reply.kind !== 'task') throw new Error('The native agent task is unavailable.');
    setTask(reply.task);
    remember({ taskId: reply.task.taskId });
    setTasks(items => [...items.filter(item => item.taskId !== reply.task.taskId), {
      taskId: reply.task.taskId, providerId: reply.task.providerId, status: reply.task.status,
    }].slice(-50));
  }

  const send = () => act(async () => {
    if (!project) throw new Error('Open a managed project before submitting.');
    if (hasDirtySource?.()) throw new Error('Save or reconcile the open sketch buffers before preparing context.');
    const { draft, modelId, providerId } = composerRef.current;
    if (credentials.test(draft) || credentials.test(modelId)) throw new Error('Use the provider’s supported sign-in flow. Keep credentials out of the draft.');
    const taskId = crypto.randomUUID();
    const reply = await request({
      action: 'start', taskId, turnId: crypto.randomUUID(), providerId,
      modelId: modelId.trim(), draft, projectRevision: project.revision,
    });
    submitted.current = { taskId, draft };
    showTask(reply);
  });

  const stage = () => act(async () => {
    const reply = await request({ action: 'proposal', taskId: selectedId });
    if (reply.kind !== 'proposal') throw new Error('The current task did not supply a source proposal.');
    if (!documents.review) await documents.start();
    const review = documents.review;
    const matches = review?.uri.path.toString().toLowerCase() === new URI(reply.uri).path.toString().toLowerCase();
    if (!review || !matches || review.effect !== 'baseline') throw new Error(documents.message || 'Open the original source tab and finish any other review first.');
    const digest = await crypto.subtle.digest('SHA-256', Uint8Array.from(review.base.bytes));
    const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    if (sha256 !== reply.baseSha256 || documents.review !== review || review.model.dirty) {
      throw new Error('Editor or saved source changed. The proposed text remains in the retained task.');
    }
    await documents.stage(reply.content);
    if (documents.review.effect !== 'proposed') throw new Error(documents.message || 'The native review rejected the proposal.');
  });

  const selected = task?.taskId === selectedId ? task : undefined;
  const runningTask = tasks.some(item => activeAgent(item.status));
  return <section className="rw-agent" aria-label="Robotics Agent" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
    <h3>Agent</h3>
    <p>Uses the selected provider account and model, read-only source access, and the saved sketch snapshot. Review proposed source changes in the native editor.</p>
    <div className="rw-spike-actions">
      <button type="button" disabled={busy} onClick={() => act(refresh)}>Refresh retained tasks</button>
      <button type="button" disabled={busy || !project} onClick={() => act(async () => {
        const reply = await request({ action: 'inspect', providerId: composer.providerId });
        if (reply.kind === 'provider') setReadiness(reply.providerId + ' · ' + reply.readiness + ' · ' + reply.detail);
      })}>Check provider</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {readiness && <p role="status">{readiness}</p>}
    {project && <>
      <p>Managed project revision {project.revision}</p>
      <label>Retained tasks <select value={selectedId} disabled={busy} onChange={event => {
        setError('');
        setTask(undefined);
        remember({ taskId: event.currentTarget.value });
      }}>
        <option value="">No task selected</option>
        {tasks.map(item => <option value={item.taskId} key={item.taskId}>
          {item.providerId} · {item.status} · {item.taskId.slice(0, 8)}
        </option>)}
      </select></label>
      <form onSubmit={event => { event.preventDefault(); send(); }}>
        <label>Provider <select value={composer.providerId} disabled={busy} onChange={event => {
          const providerId = event.currentTarget.value;
          if (agentProvider(providerId)) { remember({ providerId, modelId: '' }); setReadiness(''); }
        }}><option value="codex">Codex</option><option value="opencode">OpenCode</option></select></label>
        <label>Model <input required maxLength={256} disabled={busy} value={composer.modelId}
          onChange={event => remember({ modelId: event.currentTarget.value })} /></label>
        <label>Task draft <textarea required rows={4} maxLength={agentDraftLimit} value={composer.draft}
          onChange={event => remember({ draft: event.currentTarget.value })} /></label>
        <button type="submit" disabled={busy || !composer.draft.trim() || !composer.modelId.trim() || runningTask}>Send task</button>
        {runningTask && <p>Wait for the running task or select it to stop it.</p>}
      </form>
    </>}
    {selected && <>
      <p role="status">Task {selected.status} · {selected.providerId} · {selected.modelId}
        {selected.providerOutcome && ' · Provider ' + selected.providerOutcome}</p>
      {selected.problem && <p>{selected.problem}</p>}
      <div className="rw-spike-actions">
        {activeAgent(selected.status) && <button type="button" disabled={busy} onClick={() => act(async () =>
          showTask(await request({ action: 'interrupt', taskId: selectedId })))}>Stop agent</button>}
        {selected.status === 'outcome-unknown' && <button type="button" disabled={busy} onClick={() => act(async () =>
          showTask(await request({ action: 'reconcile', taskId: selectedId })))}>Reconcile retained task</button>}
        {selected.hasProposal && <button type="button" disabled={busy || documents.busy} onClick={stage}>Stage proposal in native review</button>}
      </div>
      <div aria-label="Task transcript">
        {selected.messages.map(message => <p key={message.messageId} style={{ whiteSpace: 'pre-wrap' }}>
          <strong>{message.role === 'user' ? 'User' : 'Agent'}{!message.complete ? ' · streaming' : ''}</strong>{'\n'}{message.text}
        </p>)}
      </div>
      <details>
        <summary>Context and operation evidence</summary>
        <p>Context {selected.contextPacketId} · revision {selected.projectRevision}</p>
        <p>Board {selected.targetFqbn ?? 'unknown'} · saved source {selected.sourceSnapshotId ?? 'unavailable'}
          {selected.sourceSnapshotId ? selected.sourceCurrent ? ' · current' : ' · historical or unconfirmed' : ''}</p>
        {selected.unknowns.map((unknown, index) => <p key={index}>{unknown}</p>)}
        {selected.omitted > 0 && <p>{selected.omitted} context items were omitted by the retained packet.</p>}
        {selected.context.map((item, index) => <details key={index}>
          <summary>{item.basis} · {item.applicability} · {item.summary}</summary>
          <p>{item.sourceUri}{item.sha256 && ' · SHA-256 ' + item.sha256}</p>
        </details>)}
        {selected.operations.length ? <ul>{selected.operations.map(operation => <li key={operation.operationId}>
          {operation.kind} · {operation.status} · {operation.operationId}{operation.detail && ' · ' + operation.detail}
        </li>)}</ul> : <p>No Workbench operation receipt is linked to this task.</p>}
      </details>
      {selected.approvals.map(approval => <div key={approval.approvalId}>
        <p>{approval.action} · {approval.target} · expires {approval.expiresAt}</p>
        {approval.canDeny && <button type="button" disabled={busy || selected.status !== 'awaiting-input'} onClick={() => act(async () =>
          showTask(await request({ action: 'deny', taskId: selectedId, approvalId: approval.approvalId })))}>Deny request</button>}
      </div>)}
    </>}
  </section>;
}
