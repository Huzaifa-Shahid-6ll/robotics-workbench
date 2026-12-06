export const roboticsEngineeringPath = '/services/robotics-workbench/engineering-v1';
export const RoboticsEngineeringService = Symbol('RoboticsEngineeringService');

export type Citation = {
  documentId: string;
  artifactSha256: string;
  extractorVersion: string;
  page: number;
  region?: [number, number, number, number];
  textRange?: [number, number];
};
export type Passage = Citation & { text: string; applicability: string; printedPageLabel?: string };
export type DocumentVersion = {
  artifactSha256: string; extractorVersion: string; pageCount: number; attachedAt: string;
  status: 'extracted' | 'no-text-layer' | 'extraction-failed';
  mediaType: 'application/pdf' | 'text/plain';
};
export type Attachment = {
  documentId: string; title: string; path: string; currentSha256: string | null; versions: DocumentVersion[];
};
export type DocumentPage = {
  citation: Passage; pageCount: number; text: string; image: { dataUrl: string } | null; sourceCurrent: boolean; limitations: string[];
};
export type Operation = { operationId: string; status: string; detail?: string };
export type CadAsset = {
  assetId: string; label: string; scriptRelativePath: string; parameterRelativePath: string; lockPath: string;
  evidence: { path: string; sha256: string }[]; fingerprint: string | null; stale: boolean;
  issues: string[]; latest: Operation | null;
  lastGood: null | {
    operationId: string; revision: number; snapshotId: string; fingerprint: string; toolVersion: string; finishedAt: string;
    production: boolean; boundsMm: [number, number, number]; volumeMm3: number; provenanceId: string;
    outputs: { step: string; stl: string };
    parameters: { name: string; value: number | null; unit: string; basis: string }[];
  };
};
export type Schematic = {
  generationId: string; operationId: string; revision: number; sourceHash: string; dependencyHash: string;
  toolVersion: string; date: string; stale: boolean; verdict: 'pass' | 'fail'; diagnostics: string[];
  sourcePath: string | null; fileName: string; sheets: { sheetId: string; name: string }[];
};
export type Engineering = {
  cad: { configured: boolean; assets: CadAsset[]; issue?: string };
  kicad: { available: boolean; reason: string; gui: boolean; generations: Schematic[];
    source: { path: string; sha256: string | null; diverged: boolean } | null };
};
export type Handoff =
  | { kind: 'generateCad'; assetId: string; fingerprint: string }
  | { kind: 'viewCad'; assetId: string; operationId: string }
  | { kind: 'saveCad'; assetId: string; operationId: string; format: 'step' | 'stl'; destination: string }
  | { kind: 'publishKicad'; generationId: string; sourceHash: string; destination: string; launch: boolean }
  | { kind: 'saveOriginal'; documentId: string; artifactSha256: string; mediaType: DocumentVersion['mediaType']; destination: string };
export type Intent =
  | { action: 'documents' }
  | { action: 'page'; citation: Citation }
  | { action: 'search'; query: string; includeHistory: boolean }
  | { action: 'ingest'; documentId: string; artifactSha256: string; revision: number; requestId: string }
  | { action: 'engineering'; sourcePath?: string }
  | { action: 'generateSchematic'; manifestHash: string; revision: number; requestId: string }
  | { action: 'validateSchematic'; sourcePath: string; sourceHash: string; revision: number; requestId: string }
  | { action: 'sheet'; generationId: string; sheetId: string; sourceHash: string; revision: number }
  | { action: 'prepare'; handoff: Handoff; revision: number }
  | { action: 'confirm'; token: string; requestId: string }
  | { action: 'operation'; requestId: string };
export type Result =
  | { kind: 'documents'; attachments: Attachment[] }
  | { kind: 'page'; page: DocumentPage }
  | { kind: 'search'; passages: Passage[]; omitted: number }
  | { kind: 'engineering'; engineering: Engineering; manifestHash: string | null }
  | { kind: 'sheet'; generationId: string; image: string; stale: boolean }
  | { kind: 'operation'; operation: Operation }
  | { kind: 'confirmation'; token: string; summary: string }
  | { kind: 'handoff'; message: string; instructions?: string[]; sourcePath?: string; sourceHash?: string }
  | { kind: 'error'; message: string };
export type EngineeringReply = { schemaVersion: 1; revision: number } & Result;
export interface RoboticsEngineeringService {
  request(input: { schemaVersion: 1; sketchUri: string; intent: Intent }): Promise<EngineeringReply>;
}

export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
export const uuid = (value: unknown): value is string => typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export const sha = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
export const bounded = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max && !value.includes('\0');
export const label = (value: unknown, max: number): value is string => bounded(value, max) && value.trim().length > 0;
export const integer = (value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
export const rows = <T>(value: unknown, limit: number, check: (item: unknown) => item is T): value is T[] =>
  Array.isArray(value) && value.length <= limit && value.every(check);
export const textRows = (value: unknown, limit: number, length: number): value is string[] =>
  rows(value, limit, (item): item is string => bounded(item, length));
const exact = (item: Record<string, unknown>, keys: string[]) =>
  Object.keys(item).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(item, key));
const oneOf = <T extends string>(value: unknown, options: readonly T[]): value is T => options.some(item => item === value);
const safeName = (value: unknown): value is string => label(value, 160) &&
  /^[a-z0-9_-](?:[a-z0-9_. -]*[a-z0-9_-])?$/i.test(value) &&
  !/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(value);
export const sourcePath = (value: unknown): value is string => label(value, 512) &&
  value.split('/').every(safeName) && value.toLowerCase().endsWith('.kicad_sch');
export const destinationName = (value: unknown, suffix: string): value is string =>
  safeName(value) && value.startsWith('engineering-') && value.length > 'engineering-'.length + suffix.length &&
  /^[a-z0-9_-]+$/.test(value.slice(0, suffix ? -suffix.length : undefined)) && value.endsWith(suffix);
export const documentMedia = (value: unknown): value is DocumentVersion['mediaType'] =>
  oneOf(value, ['application/pdf', 'text/plain']);
export const documentSuffix = (media: DocumentVersion['mediaType']) => media === 'application/pdf' ? '.pdf' : '.txt';

export function isCitation(value: unknown): value is Citation {
  const item = record(value);
  const range = item.textRange;
  const region = item.region;
  return uuid(item.documentId) && sha(item.artifactSha256) && label(item.extractorVersion, 128) && integer(item.page, 1, 2000) &&
    (range === undefined || (region === undefined && Array.isArray(range) && range.length === 2 &&
      integer(range[0], 0, 262144) && integer(range[1], range[0], Math.min(262144, range[0] + 4096)))) &&
    (region === undefined || (Array.isArray(region) && region.length === 4 &&
      region.every(value => typeof value === 'number' && value >= 0 && value <= 1) &&
      region[0] <= region[2] && region[1] <= region[3]));
}

export function citationOf(value: Citation): Citation {
  const { documentId, artifactSha256, extractorVersion, page, textRange, region } = value;
  return { documentId, artifactSha256, extractorVersion, page, ...(textRange ? { textRange } : {}), ...(region ? { region } : {}) };
}

function isHandoff(value: unknown): value is Handoff {
  const item = record(value);
  switch (item.kind) {
    case 'generateCad': return exact(item, ['kind', 'assetId', 'fingerprint']) && uuid(item.assetId) && sha(item.fingerprint);
    case 'viewCad': return exact(item, ['kind', 'assetId', 'operationId']) && uuid(item.assetId) && uuid(item.operationId);
    case 'saveCad': return exact(item, ['kind', 'assetId', 'operationId', 'format', 'destination']) &&
      uuid(item.assetId) && uuid(item.operationId) && oneOf(item.format, ['step', 'stl']) && destinationName(item.destination, '.' + item.format);
    case 'publishKicad': return exact(item, ['kind', 'generationId', 'sourceHash', 'destination', 'launch']) &&
      uuid(item.generationId) && sha(item.sourceHash) && destinationName(item.destination, '') && typeof item.launch === 'boolean';
    case 'saveOriginal': return exact(item, ['kind', 'documentId', 'artifactSha256', 'mediaType', 'destination']) && uuid(item.documentId) &&
      sha(item.artifactSha256) && documentMedia(item.mediaType) && destinationName(item.destination, documentSuffix(item.mediaType));
    default: return false;
  }
}

export function isEngineeringRequest(value: unknown): value is Parameters<RoboticsEngineeringService['request']>[0] {
  const input = record(value), item = record(input.intent);
  if (!exact(input, ['schemaVersion', 'sketchUri', 'intent']) || input.schemaVersion !== 1 || !label(input.sketchUri, 8192)) return false;
  switch (item.action) {
    case 'documents': return exact(item, ['action']);
    case 'engineering': return exact(item, item.sourcePath === undefined ? ['action'] : ['action', 'sourcePath']) &&
      (item.sourcePath === undefined || sourcePath(item.sourcePath));
    case 'page': return exact(item, ['action', 'citation']) && isCitation(item.citation) &&
      exact(record(item.citation), Object.keys(citationOf(item.citation)));
    case 'search': return exact(item, ['action', 'query', 'includeHistory']) && label(item.query, 1024) && typeof item.includeHistory === 'boolean';
    case 'ingest': return exact(item, ['action', 'documentId', 'artifactSha256', 'revision', 'requestId']) &&
      uuid(item.documentId) && sha(item.artifactSha256) && integer(item.revision, 1) && uuid(item.requestId);
    case 'generateSchematic': return exact(item, ['action', 'manifestHash', 'revision', 'requestId']) &&
      sha(item.manifestHash) && integer(item.revision, 1) && uuid(item.requestId);
    case 'validateSchematic': return exact(item, ['action', 'sourcePath', 'sourceHash', 'revision', 'requestId']) &&
      sourcePath(item.sourcePath) && sha(item.sourceHash) && integer(item.revision, 1) && uuid(item.requestId);
    case 'sheet': return exact(item, ['action', 'generationId', 'sheetId', 'sourceHash', 'revision']) &&
      uuid(item.generationId) && uuid(item.sheetId) && sha(item.sourceHash) && integer(item.revision, 1);
    case 'operation': return exact(item, ['action', 'requestId']) && uuid(item.requestId);
    case 'prepare': return exact(item, ['action', 'handoff', 'revision']) && isHandoff(item.handoff) && integer(item.revision, 1);
    case 'confirm': return exact(item, ['action', 'token', 'requestId']) && uuid(item.token) && uuid(item.requestId);
    default: return false;
  }
}

export function isPassage(value: unknown): value is Passage {
  if (!isCitation(value)) return false;
  const item = record(value);
  return bounded(item.text, 16384) && oneOf(item.applicability, ['confirmed', 'candidate', 'unresolved']) &&
    (item.printedPageLabel === undefined || bounded(item.printedPageLabel, 256));
}
function isVersion(value: unknown): value is DocumentVersion {
  const item = record(value);
  return sha(item.artifactSha256) && label(item.extractorVersion, 128) && label(item.attachedAt, 40) &&
    integer(item.pageCount, 0, 2000) && documentMedia(item.mediaType) &&
    oneOf(item.status, ['extracted', 'no-text-layer', 'extraction-failed']);
}
export function isAttachment(value: unknown): value is Attachment {
  const item = record(value);
  return uuid(item.documentId) && label(item.title, 512) && label(item.path, 512) &&
    (item.currentSha256 === null || sha(item.currentSha256)) && rows(item.versions, 50, isVersion);
}
export const imageUrl = (value: unknown, media: 'png' | 'svg'): value is string => label(value, 1450000) &&
  (media === 'png' ? /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/ : /^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+=*$/).test(value);
export function isDocumentPage(value: unknown): value is DocumentPage {
  const item = record(value);
  return isPassage(item.citation) && integer(item.pageCount, item.citation.page, 2000) && bounded(item.text, 16000) &&
    (item.image === null || imageUrl(record(item.image).dataUrl, 'png')) &&
    typeof item.sourceCurrent === 'boolean' && textRows(item.limitations, 32, 2048);
}
function isOperation(value: unknown): value is Operation {
  const item = record(value);
  return uuid(item.operationId) && oneOf(item.status, ['queued', 'running', 'awaiting-input', 'succeeded', 'failed', 'cancelled', 'outcome-unknown']) &&
    (item.detail === undefined || bounded(item.detail, 2048));
}
export const operationActive = (operation: Operation) => oneOf(operation.status, ['queued', 'running', 'awaiting-input']);
function isCadAsset(value: unknown): value is CadAsset {
  const item = record(value), last = record(item.lastGood);
  return uuid(item.assetId) && label(item.label, 128) && label(item.scriptRelativePath, 512) &&
    label(item.parameterRelativePath, 512) && label(item.lockPath, 512) &&
    list(item.evidence, 64, evidence => label(evidence.path, 512) && sha(evidence.sha256)) &&
    (item.fingerprint === null || sha(item.fingerprint)) && typeof item.stale === 'boolean' &&
    textRows(item.issues, 128, 2048) && (item.latest === null || isOperation(item.latest)) &&
    (item.lastGood === null || uuid(last.operationId) && integer(last.revision, 1) && uuid(last.snapshotId) && sha(last.fingerprint) &&
      label(last.toolVersion, 128) && label(last.finishedAt, 40) && typeof last.production === 'boolean' &&
      Array.isArray(last.boundsMm) && last.boundsMm.length === 3 && last.boundsMm.every(positive) && positive(last.volumeMm3) &&
      uuid(last.provenanceId) && sha(record(last.outputs).step) && sha(record(last.outputs).stl) &&
      list(last.parameters, 64, p => label(p.name, 64) && (p.value === null || typeof p.value === 'number' && Number.isFinite(p.value)) &&
        oneOf(p.unit, ['mm', 'deg', 'unitless']) && label(p.basis, 32)));
}
const positive = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0;
function list(value: unknown, max: number, check: (item: Record<string, unknown>) => boolean): boolean {
  return Array.isArray(value) && value.length <= max && value.every(item => check(record(item)));
}
function isSchematic(value: unknown): value is Schematic {
  const item = record(value);
  return uuid(item.generationId) && uuid(item.operationId) && integer(item.revision, 1) && sha(item.sourceHash) &&
    sha(item.dependencyHash) && label(item.toolVersion, 128) && label(item.date, 40) && typeof item.stale === 'boolean' &&
    oneOf(item.verdict, ['pass', 'fail']) && textRows(item.diagnostics, 20, 2048) &&
    (item.sourcePath === null || label(item.sourcePath, 4096)) && label(item.fileName, 260) &&
    list(item.sheets, 16, sheet => uuid(sheet.sheetId) && label(sheet.name, 256));
}
export function isEngineeringReply(value: unknown): value is EngineeringReply {
  const item = record(value);
  if (item.schemaVersion !== 1 || !integer(item.revision, item.kind === 'error' ? 0 : 1)) return false;
  switch (item.kind) {
    case 'documents': return rows(item.attachments, 100, isAttachment);
    case 'page': return isDocumentPage(item.page);
    case 'search': return rows(item.passages, 20, isPassage) && integer(item.omitted, 0);
    case 'engineering': {
      const engineering = record(item.engineering), cad = record(engineering.cad), kicad = record(engineering.kicad), source = record(kicad.source);
      return (item.manifestHash === null || sha(item.manifestHash)) && typeof cad.configured === 'boolean' &&
        (cad.issue === undefined || label(cad.issue, 2048)) && rows(cad.assets, 32, isCadAsset) &&
        typeof kicad.available === 'boolean' && label(kicad.reason, 2048) && typeof kicad.gui === 'boolean' &&
        rows(kicad.generations, 20, isSchematic) && (kicad.source === null ||
          sourcePath(source.path) && (source.sha256 === null || sha(source.sha256)) && typeof source.diverged === 'boolean');
    }
    case 'sheet': return uuid(item.generationId) && imageUrl(item.image, 'svg') && typeof item.stale === 'boolean';
    case 'operation': return isOperation(item.operation);
    case 'confirmation': return uuid(item.token) && label(item.summary, 2048);
    case 'handoff': return label(item.message, 2048) &&
      (item.instructions === undefined || textRows(item.instructions, 8, 2048)) &&
      (item.sourcePath === undefined ? item.sourceHash === undefined : sourcePath(item.sourcePath) && sha(item.sourceHash));
    case 'error': return label(item.message, 2048);
    default: return false;
  }
}
