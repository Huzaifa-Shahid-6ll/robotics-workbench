export const roboticsWiringPath = '/services/robotics-workbench/wiring-v1';
export const RoboticsWiringService = Symbol('RoboticsWiringService');

export type Stamp = { projectId: string; projectRevision: number; manifestSha256: string };
export type Definition = { definitionId: string; definitionVersion: string };
export type Subject = { kind: 'component' | 'net'; id: string };
export type Endpoint = { componentId: string; pinId: string };
export type Pin = { pinId: string; label: string; aliases: string[]; modes: string[]; electricalType: string };
export type Part = { componentId: string; label: string; definition: Definition | null; role: string | null; notes: string | null };
export type Net = { netId: string; label?: string; members: Endpoint[] };
export type Rule = { ruleId: string; severity: 'error' | 'warning' | 'info'; outcome: 'pass' | 'fail' | 'not-checked' | 'not-applicable'; affectedIds: string[]; explanation: string; sourceFacts: string[] };
export type Observation = { observationId: string; subjectIds: string[]; projectRevision: number; basis: 'reported' | 'measured'; result: 'passed' | 'failed' | 'inconclusive'; procedure: string; note: string; observedAt: string; applicability: 'current' | 'stale' };
export type WiringSnapshot = {
  stamp: Stamp; name: string; manifestUri: string;
  parts: Part[]; nets: Net[]; pins: Record<string, Pin[]>;
  catalog: (Definition & { label: string; detail: string })[];
  rules: Rule[]; observations: Observation[]; canUndo: boolean;
};
export type PartDetail = {
  model: string; classification: string;
  facts: { label: string; value: number | null; unit: string; classification: string; conditions: string; applicability: string; sourceId: string; reviewStatus: string; unknownReason: string | null }[];
  sources: { sourceId: string; uri: string; location: string; reviewStatus: string }[];
};
export type WiringReview = { previewId: string; changes: string[]; rules: Rule[]; invalidatesObservations: boolean };

export type WiringEdit =
  | { kind: 'add-part'; label: string; definition: Definition | null }
  | { kind: 'rename-part'; componentId: string; label: string }
  | { kind: 'remove-part'; componentId: string; removeBindings: boolean }
  | { kind: 'set-definition'; componentId: string; definition: Definition | null }
  | { kind: 'set-net'; netId: string | null; label: string; members: Endpoint[] }
  | { kind: 'remove-net'; netId: string }
  | { kind: 'undo' };
export type WiringAction =
  | { action: 'snapshot' }
  | { action: 'inspect'; stamp: Stamp; componentId: string }
  | { action: 'review'; stamp: Stamp; edit: WiringEdit }
  | { action: 'commit' | 'discard'; stamp: Stamp; previewId: string };
export type WiringRequest = { schemaVersion: 1; sketchUri: string } & WiringAction;
export type WiringReply = { schemaVersion: 1 } & (
  | { kind: 'snapshot'; snapshot: WiringSnapshot }
  | { kind: 'detail'; componentId: string; stamp: Stamp; detail: PartDetail | null }
  | { kind: 'review'; stamp: Stamp; review: WiringReview }
  | { kind: 'committed'; stamp: Stamp }
  | { kind: 'discarded' }
  | { kind: 'error'; message: string }
);
export interface RoboticsWiringService { request(value: WiringRequest): Promise<WiringReply> }

export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)) ? value as Record<string, unknown> : {};
}
export const uuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
export const hash = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export const revision = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
export const text = (value: unknown, length: number, empty = false): value is string =>
  typeof value === 'string' && value.length <= length && !value.includes('\0') && (empty || !!value.trim());
export const rows = <T>(value: unknown, max: number, test: (item: unknown) => item is T): value is T[] =>
  Array.isArray(value) && value.length <= max && value.every(test);
const keys = (item: Record<string, unknown>, ...names: string[]) =>
  Object.keys(item).length === names.length && names.every(name => Object.prototype.hasOwnProperty.call(item, name));
const choice = (value: unknown, ...options: string[]): boolean => typeof value === 'string' && options.includes(value);
const strings = (value: unknown, max: number, length: number) => rows(value, max, (entry): entry is string => text(entry, length));
function bounded(value: unknown, limit: number): boolean {
  let remaining = limit;
  function visit(item: unknown, depth: number): boolean {
    if (depth > 18 || (remaining -= 8) < 0) return false;
    if (typeof item === 'string') return (remaining -= item.length * 3) >= 0;
    if (item === null || typeof item === 'boolean' || typeof item === 'number' && Number.isFinite(item)) return true;
    if (Array.isArray(item)) return item.every(entry => visit(entry, depth + 1));
    if (!item || typeof item !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(item))) return false;
    return Object.keys(item).every(key => visit(key, depth + 1) && visit((item as Record<string, unknown>)[key], depth + 1));
  }
  return visit(value, 0);
}
function stamp(value: unknown): value is Stamp {
  const row = record(value);
  return keys(row, 'projectId', 'projectRevision', 'manifestSha256') && uuid(row.projectId) &&
    revision(row.projectRevision) && hash(row.manifestSha256);
}
export function sameStamp(left: Stamp, right: Stamp): boolean {
  return left.projectId === right.projectId && left.projectRevision === right.projectRevision && left.manifestSha256 === right.manifestSha256;
}
export function definition(value: unknown): value is Definition {
  const row = record(value);
  return keys(row, 'definitionId', 'definitionVersion') && text(row.definitionId, 256) && text(row.definitionVersion, 64);
}
export function endpoint(value: unknown): value is Endpoint {
  const row = record(value);
  return keys(row, 'componentId', 'pinId') && uuid(row.componentId) && text(row.pinId, 128) && !/[\x00-\x1f]/.test(row.pinId);
}
function edit(value: unknown): value is WiringEdit {
  const row = record(value);
  switch (row.kind) {
    case 'add-part': return keys(row, 'kind', 'label', 'definition') && text(row.label, 256) && (row.definition === null || definition(row.definition));
    case 'rename-part': return keys(row, 'kind', 'componentId', 'label') && uuid(row.componentId) && text(row.label, 256);
    case 'set-definition': return keys(row, 'kind', 'componentId', 'definition') && uuid(row.componentId) && (row.definition === null || definition(row.definition));
    case 'remove-part': return keys(row, 'kind', 'componentId', 'removeBindings') && uuid(row.componentId) && typeof row.removeBindings === 'boolean';
    case 'set-net': return keys(row, 'kind', 'netId', 'label', 'members') && (row.netId === null || uuid(row.netId)) &&
      text(row.label, 256, true) && rows(row.members, 1000, endpoint) && row.members.length >= 2;
    case 'remove-net': return keys(row, 'kind', 'netId') && uuid(row.netId);
    case 'undo': return keys(row, 'kind');
    default: return false;
  }
}
export function isWiringRequest(value: unknown): value is WiringRequest {
  if (!bounded(value, 192 * 1024)) return false;
  const row = record(value);
  if (row.schemaVersion !== 1 || !text(row.sketchUri, 8192)) return false;
  const required = ['schemaVersion', 'sketchUri', 'action'];
  switch (row.action) {
    case 'snapshot': return keys(row, ...required);
    case 'inspect': return keys(row, ...required, 'stamp', 'componentId') && stamp(row.stamp) && uuid(row.componentId);
    case 'review': return keys(row, ...required, 'stamp', 'edit') && stamp(row.stamp) && edit(row.edit);
    case 'commit':
    case 'discard': return keys(row, ...required, 'stamp', 'previewId') && stamp(row.stamp) && uuid(row.previewId);
    default: return false;
  }
}
const pin = (value: unknown): value is Pin => {
  const row = record(value);
  return text(row.pinId, 128) && text(row.label, 256) && strings(row.aliases, 128, 128) &&
    strings(row.modes, 32, 128) && text(row.electricalType, 128);
};
export const net = (value: unknown): value is Net => {
  const row = record(value);
  return uuid(row.netId) && (row.label === undefined || text(row.label, 256, true)) && rows(row.members, 1000, endpoint);
};
export const rule = (value: unknown): value is Rule => {
  const row = record(value);
  return text(row.ruleId, 256) && choice(row.severity, 'error', 'warning', 'info') &&
    choice(row.outcome, 'pass', 'fail', 'not-checked', 'not-applicable') && strings(row.affectedIds, 1000, 512) &&
    text(row.explanation, 4096) && strings(row.sourceFacts, 100, 4096);
};
const observation = (value: unknown): value is Observation => {
  const row = record(value);
  return uuid(row.observationId) && rows(row.subjectIds, 1000, uuid) && revision(row.projectRevision) &&
    choice(row.basis, 'reported', 'measured') && choice(row.result, 'passed', 'failed', 'inconclusive') &&
    choice(row.applicability, 'current', 'stale') && text(row.procedure, 2048) && text(row.note, 4096, true) &&
    text(row.observedAt, 64) && Number.isFinite(Date.parse(row.observedAt));
};
function part(value: unknown): value is Part {
  const row = record(value);
  return uuid(row.componentId) && text(row.label, 256) && (definition(row.definition) || row.definition === null) &&
    (row.role === null || text(row.role, 256)) && (row.notes === null || text(row.notes, 4096));
}
function catalog(value: unknown): value is WiringSnapshot['catalog'][number] {
  const row = record(value);
  return definition({ definitionId: row.definitionId, definitionVersion: row.definitionVersion }) &&
    text(row.label, 1024) && text(row.detail, 4096, true);
}
function fact(value: unknown): value is PartDetail['facts'][number] {
  const row = record(value);
  return text(row.label, 512) && (row.value === null || typeof row.value === 'number' && Number.isFinite(row.value)) &&
    text(row.unit, 32) && text(row.classification, 32) && text(row.conditions, 2048) && text(row.applicability, 2048) &&
    text(row.sourceId, 256) && text(row.reviewStatus, 32) && (row.unknownReason === null || text(row.unknownReason, 2048));
}
function source(value: unknown): value is PartDetail['sources'][number] {
  const row = record(value);
  return text(row.sourceId, 256) && text(row.uri, 4096) && text(row.location, 1024) && text(row.reviewStatus, 32);
}
function detail(value: unknown): boolean {
  const row = record(value);
  return value === null || text(row.model, 1024) && text(row.classification, 32) && rows(row.facts, 868, fact) && rows(row.sources, 32, source);
}
export function isWiringReply(value: unknown): value is WiringReply {
  if (!bounded(value, 2 * 1024 * 1024)) return false;
  const row = record(value);
  if (row.schemaVersion !== 1) return false;
  switch (row.kind) {
    case 'error': return text(row.message, 2048);
    case 'discarded': return true;
    case 'committed': return stamp(row.stamp);
    case 'detail': return stamp(row.stamp) && uuid(row.componentId) && detail(row.detail);
    case 'review': {
      const review = record(row.review);
      return stamp(row.stamp) && uuid(review.previewId) && strings(review.changes, 1000, 4096) &&
        rows(review.rules, 1000, rule) && typeof review.invalidatesObservations === 'boolean';
    }
    case 'snapshot': {
      const snap = record(row.snapshot);
      const pins = Object.entries(record(snap.pins));
      return stamp(snap.stamp) && text(snap.name, 1024) && text(snap.manifestUri, 8192) &&
        rows(snap.parts, 1000, part) && rows(snap.nets, 1000, net) && rows(snap.catalog, 100, catalog) &&
        rows(snap.rules, 1000, rule) && rows(snap.observations, 100, observation) && snap.observations.every(item =>
          (item.projectRevision === (snap.stamp as Stamp).projectRevision) === (item.applicability === 'current')) && typeof snap.canUndo === 'boolean' &&
        pins.length === snap.parts.length && pins.every(([id, group]) => uuid(id) && rows(group, 256, pin)) &&
        snap.parts.every(item => Object.prototype.hasOwnProperty.call(snap.pins, item.componentId));
    }
    default: return false;
  }
}
