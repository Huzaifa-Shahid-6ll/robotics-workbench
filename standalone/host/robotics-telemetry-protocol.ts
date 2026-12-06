export const RoboticsTelemetryService = Symbol('RoboticsTelemetryService');
export const roboticsTelemetryPath = '/services/robotics-telemetry-v1';

export type Project = { projectId: string; projectRevision: number; name: string };
export type Device = { deviceId: string; observationId: string; port: string; state: string };
export type Recording = { recordingId: string; projectRevision: number; startedAt: string; completion: 'active' | 'complete' | 'partial' | 'unavailable'; device: string; artifactSha256: string | null; limitations: string[] };
export type Profile = { id: string; mode: string; configurationSha256: string; channels: { channelId: string; label: string; unit: string | null }[] };
export type Run = { experimentId: string; revisionId: string; projectRevision: number; title: string; lifecycle: string; outcome: string; recordingIds: string[]; limitations: string[] };
export type Snapshot = { project: Project; recordings: Recording[]; profiles: Profile[]; procedures: { procedureId: string; version: number; title: string }[]; runs: Run[] };
export type Selection = {
  schemaVersion: 1; recordingId: string; derivationId: string; configurationSha256: string; parserVersion: 'telemetry-v1';
  projectRevision: number; channelIds: [string]; timeBasis: 'host-receive'; start: number; end: number;
};
export type Span = { connectionSessionId: string; sequence: number; lastSequence?: number; byteStart: number; byteEnd: number };
export type Gap = { cause: string; connectionSessionId: string; startHostReceiveMs: number; endHostReceiveMs: number | null; lostBytes: number | null };
export type Statistics = { channelId: string; unit: string | null; count: number; min: number | null; max: number | null; mean: number | null };
export type Replay = {
  selection: Selection; rawSha256: string; derivationSha256: string; segmentSha256s: string[];
  statistics: Statistics[]; totalSamples: number; displayResolution: string;
  samples: { value: number; hostReceiveMs: number; unit: string | null; raw: Span[] }[];
  gaps: Gap[]; issues: { code: string; message: string; hostReceiveMs: number }[];
};
export type RawPage = { recordingId: string; text: string; bytesBase64: string; nextCursor: string | null; gaps: Gap[]; omittedGaps: number };
export type Live = { recordingId: string; text: string; omittedBytes: number; gaps: Gap[]; issueCount: number; displayResolution: string };
export type Receipt = { operationId: string; status: string; error?: string; derivationId?: string };
export type Comparison = {
  compatible: boolean; warnings: string[]; differences: { field: string; values: [string, string] }[];
  metrics: { experimentId: string; statistics: Statistics[] }[];
};
type Revision = { projectRevision: number };
type RunRevision = Revision & { experimentId: string; expectedRevisionId: string };
export type Actions = {
  snapshot: [Record<string, never>, Snapshot];
  devices: [Record<string, never>, Device[]];
  capture: [Revision & { deviceId: string; observationId: string; baudRate: number; durationMs: number }, Receipt];
  stopCapture: [Revision & { recordingId: string }, Receipt];
  operation: [{ operationId: string }, Receipt];
  live: [{ recordingId: string; profileId: string }, Live];
  raw: [{ recordingId: string; cursor?: string }, RawPage];
  derive: [Revision & { recordingId: string; profileId: string }, Receipt];
  inspect: [{ derivationId: string }, { profile: Profile; recordingId: string; projectRevision: number }];
  replay: [{ derivationId: string; channelId: string; start: number; end: number }, Replay];
  createRun: [Revision & { procedureId: string; recordingId: string; setup: string }, { experimentId: string }];
  transitionRun: [RunRevision & { lifecycle: 'ready' | 'running' | 'completed' | 'aborted' }, { experimentId: string }];
  attachRun: [RunRevision & { selection: Selection }, { experimentId: string }];
  compare: [{ experimentIds: [string, string]; revisionIds: [string, string] }, Comparison];
};
export type Action = keyof Actions;
export type Intent = {
  [K in Action]: { schemaVersion: 1; action: K; sketchUri: string; projectId?: string; params: Actions[K][0] };
}[Action];
export type Reply<K extends Action = Action> = { schemaVersion: 1; action: K; result: Actions[K][1] } | { schemaVersion: 1; error: string };
export interface RoboticsTelemetryService { request(value: unknown): Promise<unknown> }

export const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
export const text = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
export const id = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
export const integer = (value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
export const elapsed = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
const channel = (value: unknown) => text(value, 128) && !!value.trim();
const hash = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const exact = (value: object, keys: string[]) => Object.keys(value).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(value, key));
const interval = (s: Record<string, unknown>) => elapsed(s.start) && elapsed(s.end) && s.start <= s.end;

function selection(value: unknown): value is Selection {
  const s = object(value);
  return exact(s, ['schemaVersion', 'recordingId', 'derivationId', 'configurationSha256', 'parserVersion', 'projectRevision', 'channelIds', 'timeBasis', 'start', 'end'])
    && s.schemaVersion === 1 && id(s.recordingId) && id(s.derivationId) && hash(s.configurationSha256) && s.parserVersion === 'telemetry-v1'
    && integer(s.projectRevision, 1) && Array.isArray(s.channelIds) && s.channelIds.length === 1 && channel(s.channelIds[0])
    && s.timeBasis === 'host-receive' && interval(s);
}

export function isTelemetryIntent(value: unknown): value is Intent {
  const envelope = object(value);
  const { action, schemaVersion, sketchUri, projectId } = envelope;
  const p = object(envelope.params);
  if (!exact(envelope, ['schemaVersion', 'action', 'sketchUri', 'params', ...(projectId === undefined ? [] : ['projectId'])]) ||
      schemaVersion !== 1 || !text(sketchUri, 4096) || !sketchUri || p !== envelope.params ||
      (projectId === undefined ? action !== 'snapshot' : !id(projectId))) return false;
  const latest = integer(p.projectRevision, 1);
  const runRevision = latest && id(p.experimentId) && id(p.expectedRevisionId);
  switch (action) {
    case 'snapshot': case 'devices': return exact(p, []);
    case 'capture': return exact(p, ['projectRevision', 'deviceId', 'observationId', 'baudRate', 'durationMs']) && latest && id(p.deviceId) && id(p.observationId) && integer(p.baudRate, 1, 4000000) && integer(p.durationMs, 1000, 3600000);
    case 'stopCapture': return exact(p, ['projectRevision', 'recordingId']) && latest && id(p.recordingId);
    case 'operation': return exact(p, ['operationId']) && id(p.operationId);
    case 'live': return exact(p, ['recordingId', 'profileId']) && id(p.recordingId) && id(p.profileId);
    case 'raw': return exact(p, ['recordingId', ...(p.cursor === undefined ? [] : ['cursor'])]) && id(p.recordingId) &&
      (p.cursor === undefined || text(p.cursor, 1024) && /^[a-z0-9_-]+$/i.test(p.cursor));
    case 'derive': return exact(p, ['projectRevision', 'recordingId', 'profileId']) && latest && id(p.recordingId) && id(p.profileId);
    case 'inspect': return exact(p, ['derivationId']) && id(p.derivationId);
    case 'replay': return exact(p, ['derivationId', 'channelId', 'start', 'end']) && id(p.derivationId) && channel(p.channelId) && interval(p);
    case 'createRun': return exact(p, ['projectRevision', 'procedureId', 'recordingId', 'setup']) && latest && id(p.procedureId) && id(p.recordingId) && text(p.setup, 8192) && !!p.setup.trim();
    case 'transitionRun': return exact(p, ['projectRevision', 'experimentId', 'expectedRevisionId', 'lifecycle']) && runRevision &&
      typeof p.lifecycle === 'string' && ['ready', 'running', 'completed', 'aborted'].includes(p.lifecycle);
    case 'attachRun': return exact(p, ['projectRevision', 'experimentId', 'expectedRevisionId', 'selection']) && runRevision && selection(p.selection);
    case 'compare': return exact(p, ['experimentIds', 'revisionIds']) &&
      Array.isArray(p.experimentIds) && p.experimentIds.length === 2 && p.experimentIds.every(id) && p.experimentIds[0] !== p.experimentIds[1] &&
      Array.isArray(p.revisionIds) && p.revisionIds.length === 2 && p.revisionIds.every(id);
    default: return false;
  }
}

export async function telemetryRequest<K extends Action>(service: RoboticsTelemetryService, sketchUri: string, action: K, params: Actions[K][0], projectId?: string): Promise<Actions[K][1]> {
  const intent = { schemaVersion: 1, sketchUri, action, params, ...(projectId ? { projectId } : {}) };
  if (!isTelemetryIntent(intent)) throw new Error('Check the selected IDs, interval, and capture settings.');
  const reply = object(await service.request(intent));
  if (reply.schemaVersion !== 1) throw new Error('Invalid telemetry reply.');
  if (text(reply.error, 2048) && reply.error) throw new Error(reply.error);
  if (reply.action !== action || reply.result === null || typeof reply.result !== 'object') throw new Error('Telemetry reply does not match the request.');
  return reply.result as Actions[K][1];
}
