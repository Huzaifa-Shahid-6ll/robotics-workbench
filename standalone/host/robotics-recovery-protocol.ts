export const roboticsRecoveryPath = '/services/robotics-workbench/recovery-v1';
export const RoboticsRecoveryService = Symbol('RoboticsRecoveryService');

export type SetupTool = {
  id: 'companion' | 'arduino-cli' | 'codex' | 'opencode' | 'kicad-cli' | 'cad-python';
  executablePath: string | null;
  state: 'available' | 'present' | 'not-configured' | 'missing' | 'failed';
  observedAt: string | null;
  version: string | null;
  authentication: 'unverified' | 'not-applicable';
};
export type SetupSnapshot = {
  projectId: string | null;
  companion: 'idle' | 'starting' | 'ready' | 'disconnected' | 'disabled' | 'error';
  tools: SetupTool[];
};
export type ToolchainSnapshot = {
  executablePath: string; version: string; checkedAt: string;
  cores: { id: string; version: string }[];
  compileJson: true; exactFileUpload: true; supportedUploadFqbns: string[];
};
export type RecoveryAction = 'review-history' | 'refresh-history' | 'reconnect-companion' |
  'inspect-port-ownership' | 'inspect-local-storage' | 'check-toolchain' |
  'inspect-worker-setup' | 'inspect-device' | 'review-conflict';
export type RecoveryFault = { code: string; message: string; next: RecoveryAction };
export type RecoveryStatus = 'queued' | 'running' | 'awaiting-input' | 'succeeded' | 'failed' | 'cancelled' | 'outcome-unknown';
export type RecoveryKind = 'compile' | 'upload' | 'serial-capture' | 'kicad-export' | 'cad-generate' | 'document-ingest' | 'experiment-record';
export type RecoveryEntry = {
  operationId: string; kind: RecoveryKind; status: RecoveryStatus; createdAt: string; finishedAt?: string;
  artifactCount: number; fault?: RecoveryFault;
};
export type RecoveryHistory = {
  projectId: string; projectRevision: number; operations: RecoveryEntry[];
  storage: { quarantined: number; missing: number; corrupt: number };
  nextCursor: string | null; notice: string;
};
export type RecoveryReceipt = RecoveryEntry & {
  projectId: string; expectedProjectRevision: number; requestId: string; startedAt?: string;
  deviceId: string | null; sourceSnapshotId: string | null; firmwareArtifactSha256: string | null;
  artifacts: { artifactId: string; sha256: string }[];
};
export type RecoveryDiagnosticPreview = {
  schemaVersion: 1; previewId: string; projectId: string; projectRevision: number;
  createdAt: string; bundleSha256: string; byteLength: number; text: string;
};
export type RecoveryDiagnosticExport = {
  previewId: string; bundleSha256: string; byteLength: number; destination: string;
};
export type RecoveryDevice = { deviceId: string; observationId: string; transportPath: string; observedAt: string };
export type RecoveryAcknowledgement = {
  operationId: string; deviceId: string; observationId: string; acknowledged: true; firmwareState: 'unknown';
};

type Scoped = { projectId: string } & (
  | { action: 'history'; cursor?: string }
  | { action: 'receipt' | 'prepare-acknowledgement'; operationId: string }
  | { action: 'check-toolchain' | 'diagnostics-preview' }
  | { action: 'acknowledge'; token: string; confirmed: true; note: string }
  | { action: 'diagnostics-export'; token: string; confirmed: true; destination: string }
);
export type RecoveryRequest = { schemaVersion: 1 } & (Scoped | { action: 'setup' | 'reconnect' });
type RecoveryResult =
  | { kind: 'setup'; setup: SetupSnapshot }
  | { kind: 'toolchain'; toolchain: ToolchainSnapshot }
  | { kind: 'history'; history: RecoveryHistory }
  | { kind: 'receipt'; receipt: RecoveryReceipt }
  | { kind: 'acknowledgement-review'; token: string; projectRevision: number; receipt: RecoveryReceipt; device: RecoveryDevice }
  | { kind: 'acknowledged'; result: RecoveryAcknowledgement }
  | { kind: 'diagnostics-preview'; token: string; preview: RecoveryDiagnosticPreview }
  | { kind: 'diagnostics-exported'; result: RecoveryDiagnosticExport }
  | { kind: 'error'; error: RecoveryFault };
export type RecoveryReply = { schemaVersion: 1 } & RecoveryResult;
export interface RoboticsRecoveryService {
  request(value: unknown): Promise<RecoveryReply>;
}

export const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
export const uuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
export const sha256 = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
export const text = (value: unknown, length: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= length;
export const timestamp = (value: unknown): value is string => text(value, 64) && Number.isFinite(Date.parse(value));
export const revision = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const keys = (value: object, allowed: readonly string[]) => Object.keys(value).every(key => allowed.includes(key));

export function isRecoveryRequest(value: unknown): value is RecoveryRequest {
  if (!record(value) || value.schemaVersion !== 1) return false;
  const header = ['schemaVersion', 'action'];
  if (value.action === 'setup' || value.action === 'reconnect') return keys(value, header);
  if (!uuid(value.projectId)) return false;
  const scoped = [...header, 'projectId'];
  switch (value.action) {
    case 'history':
      return keys(value, [...scoped, 'cursor']) &&
        (value.cursor === undefined || text(value.cursor, 512) && /^[a-z0-9_-]+$/i.test(value.cursor));
    case 'receipt':
    case 'prepare-acknowledgement':
      return keys(value, [...scoped, 'operationId']) && uuid(value.operationId);
    case 'check-toolchain':
    case 'diagnostics-preview':
      return keys(value, scoped);
    case 'acknowledge':
      return keys(value, [...scoped, 'token', 'confirmed', 'note']) && uuid(value.token) &&
        value.confirmed === true && text(value.note, 2048) && value.note.trim().length > 0;
    case 'diagnostics-export':
      return keys(value, [...scoped, 'token', 'confirmed', 'destination']) && uuid(value.token) &&
        value.confirmed === true && text(value.destination, 32768);
    default:
      return false;
  }
}
