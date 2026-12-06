export const roboticsAgentPath = '/services/robotics-workbench/agent-v1';
export const RoboticsAgentService = Symbol('RoboticsAgentService');
export const agentDraftLimit = 7000;
export const agentProposalLimit = 48 * 1024;
export type AgentProvider = 'codex' | 'opencode';
export type AgentStatus = 'queued' | 'running' | 'awaiting-input' | 'succeeded' | 'failed' | 'cancelled' | 'outcome-unknown';

export type AgentIntent =
  | { action: 'list' }
  | { action: 'inspect'; providerId: AgentProvider }
  | { action: 'start'; taskId: string; turnId: string; providerId: AgentProvider; modelId: string; draft: string; projectRevision: number }
  | { action: 'get' | 'interrupt' | 'reconcile' | 'proposal'; taskId: string }
  | { action: 'deny'; taskId: string; approvalId: string };

export type AgentRequest = AgentIntent & { schemaVersion: 1; sketchUri: string };
export type AgentTaskItem = { taskId: string; providerId: AgentProvider; status: AgentStatus };
export type AgentTaskView = AgentTaskItem & {
  modelId: string;
  problem: string | null;
  providerOutcome: AgentStatus | null;
  sourceSnapshotId: string | null;
  sourceCurrent: boolean;
  projectRevision: number;
  contextPacketId: string;
  targetFqbn: string | null;
  unknowns: string[];
  omitted: number;
  hasProposal: boolean;
  messages: { messageId: string; role: 'user' | 'assistant'; text: string; complete: boolean }[];
  context: { sourceUri: string; basis: string; applicability: string; summary: string; sha256: string | null }[];
  operations: { operationId: string; kind: string; status: AgentStatus; detail: string }[];
  approvals: { approvalId: string; action: string; target: string; expiresAt: string; canDeny: boolean }[];
};
export type AgentReply = { schemaVersion: 1 } & (
  | { kind: 'list'; projectId: string; projectRevision: number; tasks: AgentTaskItem[] }
  | { kind: 'provider'; providerId: AgentProvider; readiness: 'ready' | 'blocked' | 'unknown'; detail: string }
  | { kind: 'task'; task: AgentTaskView }
  | { kind: 'proposal'; uri: string; baseSha256: string; content: string }
  | { kind: 'error'; message: string }
);
export interface RoboticsAgentService { request(value: AgentRequest): Promise<AgentReply> }

export const agentObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
export const agentUuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
export const agentHash = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
export const agentProvider = (value: unknown): value is AgentProvider => value === 'codex' || value === 'opencode';
export const agentStatus = (value: unknown): value is AgentStatus =>
  value === 'queued' || value === 'running' || value === 'awaiting-input' || value === 'succeeded' ||
  value === 'failed' || value === 'cancelled' || value === 'outcome-unknown';
export const activeAgent = (value: unknown): boolean =>
  value === 'queued' || value === 'running' || value === 'awaiting-input';
export const agentRevision = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 1;
export const agentText = (value: unknown, limit: number): value is string =>
  typeof value === 'string' && value.length <= limit && value.trim().length > 0 && !value.includes('\0');

export function isAgentRequest(input: unknown): input is AgentRequest {
  const item = agentObject(input);
  if (item.schemaVersion !== 1 || !agentText(item.sketchUri, 8192)) return false;
  switch (item.action) {
    case 'list': return Object.keys(item).length === 3;
    case 'inspect': return Object.keys(item).length === 4 && agentProvider(item.providerId);
    case 'get':
    case 'interrupt':
    case 'reconcile':
    case 'proposal': return Object.keys(item).length === 4 && agentUuid(item.taskId);
    case 'deny': return Object.keys(item).length === 5 && agentUuid(item.taskId) && agentUuid(item.approvalId);
    case 'start':
      return Object.keys(item).length === 9 && agentUuid(item.taskId) && agentUuid(item.turnId) &&
        agentProvider(item.providerId) && agentText(item.modelId, 256) && agentText(item.draft, agentDraftLimit) &&
        agentRevision(item.projectRevision);
    default: return false;
  }
}

export const agentArray = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
export const agentTaskItem = (value: unknown): value is AgentTaskItem & Record<string, unknown> => {
  const row = agentObject(value);
  return agentUuid(row.taskId) && agentProvider(row.providerId) && agentStatus(row.status);
};

export function readAgentProposal(text: unknown): { baseSha256: string; content: string } | undefined {
  if (!agentText(text, agentProposalLimit)) return;
  try {
    const fenced = /^```json[ \t]*\r?\n([\s\S]+?)\r?\n```$/i.exec(text.trim());
    const row = agentObject(JSON.parse(fenced ? fenced[1] : text));
    if (Object.keys(row).length === 4 && row.schemaVersion === 1 && row.kind === 'source-proposal' &&
        agentHash(row.baseSha256) && agentText(row.content, agentProposalLimit)) {
      return { baseSha256: row.baseSha256, content: row.content };
    }
  } catch {
    // Provider text remains presentation data when it is not a structured proposal.
  }
}

export function isAgentReply(value: unknown): value is AgentReply {
  const row = agentObject(value);
  if (row.schemaVersion !== 1) return false;
  switch (row.kind) {
    case 'error': return agentText(row.message, 2048);
    case 'list': return agentUuid(row.projectId) && agentRevision(row.projectRevision) &&
      Array.isArray(row.tasks) && row.tasks.length <= 50 && row.tasks.every(agentTaskItem);
    case 'provider': return agentProvider(row.providerId) && ['ready', 'blocked', 'unknown'].some(readiness => readiness === row.readiness) &&
      agentText(row.detail, 2048);
    case 'proposal': return agentText(row.uri, 8192) && agentHash(row.baseSha256) && agentText(row.content, agentProposalLimit);
    case 'task': {
      const task = agentObject(row.task);
      return agentTaskItem(task) && agentText(task.modelId, 256) &&
        (task.problem === null || agentText(task.problem, 2048)) &&
        (task.providerOutcome === null || agentStatus(task.providerOutcome)) &&
        (task.sourceSnapshotId === null || agentUuid(task.sourceSnapshotId)) &&
        typeof task.sourceCurrent === 'boolean' && agentRevision(task.projectRevision) && agentUuid(task.contextPacketId) &&
        (task.targetFqbn === null || agentText(task.targetFqbn, 256)) &&
        typeof task.hasProposal === 'boolean' && Number.isSafeInteger(task.omitted) &&
        Array.isArray(task.unknowns) && task.unknowns.length <= 16 && task.unknowns.every(item => agentText(item, 512)) &&
        rows(task.messages, 20, item => typeof item.messageId === 'string' &&
          (item.role === 'user' || item.role === 'assistant') && typeof item.text === 'string' && item.text.length <= 8192 &&
          typeof item.complete === 'boolean') &&
        rows(task.context, 20, item => agentText(item.sourceUri, 4096) && agentText(item.basis, 32) &&
          agentText(item.applicability, 32) && agentText(item.summary, 1024) && (item.sha256 === null || agentHash(item.sha256))) &&
        rows(task.operations, 16, item => agentUuid(item.operationId) && agentText(item.kind, 128) && agentStatus(item.status) &&
          typeof item.detail === 'string' && item.detail.length <= 512) &&
        rows(task.approvals, 16, item => agentUuid(item.approvalId) && agentText(item.action, 128) &&
          agentText(item.target, 2048) && agentText(item.expiresAt, 64) && typeof item.canDeny === 'boolean');
    }
    default: return false;
  }
}

function rows(value: unknown, limit: number, validate: (row: Record<string, unknown>) => boolean): boolean {
  return Array.isArray(value) && value.length <= limit && value.every(item => validate(agentObject(item)));
}
