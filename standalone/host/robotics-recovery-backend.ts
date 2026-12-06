import { createHash, randomUUID } from 'node:crypto';
import { basename, dirname, extname, join } from 'node:path';
import { realpathSync } from 'node:fs';
import type { RoboticsStatus } from '../common/robotics-protocol';
import {
  isRecoveryRequest, record, revision, sha256, text, timestamp, uuid,
  type RecoveryAcknowledgement, type RecoveryDevice, type RecoveryDiagnosticExport, type RecoveryDiagnosticPreview,
  type RecoveryEntry, type RecoveryFault, type RecoveryHistory, type RecoveryReceipt, type RecoveryReply,
  type RoboticsRecoveryService,
} from '../common/robotics-recovery-protocol';
import { inspectSetup, isLocalPath, readToolchain } from './robotics-setup';

export type RecoveryBinding = { projectId: string; projectRoot: string; dataRoot: string; instance: object };
export type RecoveryMethod = 'recovery.inspect' | 'operation.get' | 'device.discover' |
  'device.reconcile' | 'toolchain.inspect' | 'diagnostics.preview' | 'diagnostics.export';
export interface RecoveryHost {
  status(): Promise<RoboticsStatus>;
  connect(): Promise<RoboticsStatus>;
  binding(): Promise<RecoveryBinding | undefined>;
  requestProject(binding: RecoveryBinding, method: RecoveryMethod, params: Record<string, unknown>, revision?: number): Promise<unknown>;
  contracts: {
    isRecoverySnapshot(value: unknown): boolean;
    isOperationReceipt(value: unknown): boolean;
    isDiagnosticPreview(value: unknown): boolean;
    isDiagnosticExportResult(value: unknown): boolean;
  };
}

type Review = { token: string; expiresAt: number; binding: RecoveryBinding; projectRevision: number };
type DiagnosticReview = Review & { previewId: string; bundleSha256: string; byteLength: number };
type UploadReview = Review & { operationId: string; device: RecoveryDevice };
const reviewWindowMs = 5 * 60_000;

const faults = {
  INVALID_REQUEST: ['Refresh and choose a supported recovery action.', 'refresh-history'],
  UNAUTHORIZED_SCOPE: ['Open the project that owns this work and refresh recovery.', 'refresh-history'],
  NOT_FOUND: ['The selected receipt or evidence was unavailable. Refresh retained history.', 'refresh-history'],
  REVIEW_EXPIRED: ['Review current evidence again before confirming this action.', 'refresh-history'],
  REVISION_CONFLICT: ['Review the changed project, observation or destination before continuing.', 'review-conflict'],
  DEVICE_BUSY: ['Check active work and other applications using the selected port before continuing.', 'inspect-port-ownership'],
  PORT_BUSY: ['Check active work and other applications using the selected port before continuing.', 'inspect-port-ownership'],
  TARGET_AMBIGUOUS: ['Inspect the identity of the original device before acknowledging the interrupted upload.', 'inspect-device'],
  DEVICE_DISCONNECTED: ['Inspect the current connection and identity of the selected device.', 'inspect-device'],
  SERVICE_RESTARTED: ['Inspect retained receipts and evidence after the service restart.', 'review-history'],
  COMPANION_DISCONNECTED: ['Reconnect the companion explicitly, then inspect retained receipts.', 'reconnect-companion'],
  OUTCOME_UNKNOWN: ['Inspect retained receipts and any selected destination before starting a new action.', 'review-history'],
  ARTIFACT_MISMATCH: ['Inspect retained evidence and storage before continuing.', 'inspect-local-storage'],
  ENOSPC: ['Check available local storage. Inspect retained evidence before recording or exporting again.', 'inspect-local-storage'],
  SQLITE_FULL: ['Check available local storage. Inspect retained evidence before recording or exporting again.', 'inspect-local-storage'],
  DIAGNOSTIC_UNAVAILABLE: ['Check local storage and destination permissions before creating a fresh diagnostic preview.', 'inspect-local-storage'],
  RECOVERY_UNAVAILABLE: ['Check local storage and the retained project binding before continuing.', 'inspect-local-storage'],
  TOOL_UNAVAILABLE: ['Check the configured executable or worker and its requirements.', 'inspect-worker-setup'],
  UNSUPPORTED_ENVIRONMENT: ['Check the detected version and the supported toolchain configuration.', 'check-toolchain'],
  CAD_UNAVAILABLE: ['Check the configured CAD runtime and its worker requirements.', 'inspect-worker-setup'],
  DOCUMENT_UNAVAILABLE: ['Check the document worker. Inspect the original document and any retained extraction.', 'inspect-worker-setup'],
  DOCUMENT_INDEX_UNAVAILABLE: ['Check the local document index and its configured runtime.', 'inspect-worker-setup'],
  DOCUMENT_DEPENDENCY_MISSING: ['Check the installed document worker and its dependencies. The original remains available.', 'inspect-worker-setup'],
  DOCUMENT_EXTRACTION_TIMEOUT: ['Inspect the original and the document worker before starting a new extraction.', 'inspect-worker-setup'],
  KICAD_UNAVAILABLE: ['Check the configured KiCad executable and its requirements.', 'inspect-worker-setup'],
  TELEMETRY_UNAVAILABLE: ['Check the telemetry worker. Inspect the retained raw recordings.', 'inspect-worker-setup'],
  TELEMETRY_FAILED: ['Check the telemetry worker and inspect the retained raw recordings.', 'inspect-worker-setup'],
  CAPTURE_FAILED: ['Inspect retained recording segments and gaps, then check local storage and the device connection.', 'review-history'],
  TIMEOUT: ['Inspect the current companion state and retained evidence before taking another action.', 'review-history'],
} as const satisfies Record<string, [string, RecoveryFault['next']]>;
type FaultCode = keyof typeof faults;

class RecoveryError extends Error {
  constructor(readonly code: FaultCode) { super(code); }
}

function fault(code: unknown, fallback: FaultCode = 'RECOVERY_UNAVAILABLE'): RecoveryFault {
  const known = typeof code === 'string' && Object.prototype.hasOwnProperty.call(faults, code) ? code as FaultCode : fallback;
  const [message, next] = faults[known];
  return { code: known, message, next };
}

function errorCode(error: unknown): unknown {
  if (error && typeof error === 'object' && 'code' in error) return error.code;
  if (!(error instanceof Error)) return undefined;
  // The current CompanionClient flattens its IPC error into a code-prefixed Error.
  if (/^Companion (?:IPC )?(?:is )?disconnected\b/.test(error.message)) return 'COMPANION_DISCONNECTED';
  return /^[A-Z][A-Z_]+(?=:)/.exec(error.message)?.[0];
}

function sameBinding(a: RecoveryBinding, b: RecoveryBinding): boolean {
  return a.projectId === b.projectId && a.projectRoot === b.projectRoot && a.dataRoot === b.dataRoot && a.instance === b.instance;
}

type RawEntry = Omit<RecoveryEntry, 'fault'> & { error?: { code: string; message: string } };
type RawReceipt = RawEntry & {
  projectId: string; requestId: string; expectedProjectRevision: number; startedAt?: string; deviceId?: string;
  sourceSnapshotId?: string; artifacts: RecoveryReceipt['artifacts']; result?: Record<string, unknown>;
};
type RawHistory = Omit<RecoveryHistory, 'operations'> & { operations: RawEntry[] };

function entry(value: RawEntry, artifactCount: number): RecoveryEntry {
  const { operationId, kind, status, createdAt, finishedAt, error } = value;
  return {
    operationId, kind, status, createdAt, artifactCount, ...(finishedAt ? { finishedAt } : {}),
    ...(status === 'outcome-unknown' ? { fault: fault('OUTCOME_UNKNOWN') } : error ? { fault: fault(error.code) } : {}),
  };
}

/** Trusted native host entry point. Renderer messages cannot invoke arbitrary companion methods. */
export class RoboticsRecoveryBackend implements RoboticsRecoveryService {
  private diagnosticReview?: DiagnosticReview;
  private uploadReview?: UploadReview;

  constructor(private readonly host: RecoveryHost) {}

  async request(value: unknown): Promise<RecoveryReply> {
    try {
      if (!isRecoveryRequest(value)) throw new RecoveryError('INVALID_REQUEST');
      if (!('projectId' in value)) {
        const status = await (value.action === 'reconnect' ? this.host.connect() : this.host.status());
        const binding = status.state === 'ready' && status.mode === 'standalone-shared' ? await this.host.binding() : undefined;
        return { schemaVersion: 1, kind: 'setup', setup: inspectSetup(status, binding?.projectId ?? null) };
      }
      const binding = await this.binding(value.projectId);
      switch (value.action) {
        case 'check-toolchain': {
          const toolchain = readToolchain(await this.call(binding, 'toolchain.inspect'));
          if (!toolchain) throw new RecoveryError('INVALID_REQUEST');
          return { schemaVersion: 1, kind: 'toolchain', toolchain };
        }
        case 'history':
          return { schemaVersion: 1, kind: 'history', history: await this.history(binding, value.cursor) };
        case 'receipt':
          return { schemaVersion: 1, kind: 'receipt', receipt: await this.receipt(binding, value.operationId) };
        case 'prepare-acknowledgement':
          return await this.prepareAcknowledgement(binding, value.operationId);
        case 'acknowledge':
          return await this.acknowledge(binding, value.token, value.note);
        case 'diagnostics-preview':
          return await this.previewDiagnostics(binding);
        case 'diagnostics-export':
          return await this.exportDiagnostics(binding, value.token, value.destination);
      }
    } catch (error) {
      return { schemaVersion: 1, kind: 'error', error: fault(errorCode(error)) };
    }
  }

  private async binding(projectId: string): Promise<RecoveryBinding> {
    const status = await this.host.status();
    if (status.state !== 'ready') throw new RecoveryError('COMPANION_DISCONNECTED');
    if (status.mode !== 'standalone-shared') throw new RecoveryError('UNAUTHORIZED_SCOPE');
    const binding = await this.host.binding();
    if (!binding || binding.projectId !== projectId) throw new RecoveryError('UNAUTHORIZED_SCOPE');
    return binding;
  }

  private async call(binding: RecoveryBinding, method: RecoveryMethod, params: Record<string, unknown> = {}, expectedRevision?: number) {
    const effect = method === 'device.reconcile' || method === 'diagnostics.export';
    let value: unknown;
    try { value = await this.host.requestProject(binding, method, params, expectedRevision); }
    catch (error) {
      const code = errorCode(error);
      if (effect && (code === 'TIMEOUT' || code === 'COMPANION_DISCONNECTED' ||
          code === 'ERR_IPC_CHANNEL_CLOSED' || code === 'EPIPE' || code === 'INTERNAL_ERROR' ||
          code === undefined)) throw new RecoveryError('OUTCOME_UNKNOWN');
      throw error;
    }
    if (!sameBinding(binding, await this.binding(binding.projectId).catch(() => {
      throw new RecoveryError(effect ? 'OUTCOME_UNKNOWN' : 'REVISION_CONFLICT');
    }))) throw new RecoveryError(effect ? 'OUTCOME_UNKNOWN' : 'REVISION_CONFLICT');
    return value;
  }

  private async history(binding: RecoveryBinding, cursor?: string): Promise<RecoveryHistory> {
    const value = await this.call(binding, 'recovery.inspect', cursor ? { cursor } : {});
    if (!this.host.contracts.isRecoverySnapshot(value)) throw new RecoveryError('INVALID_REQUEST');
    const snapshot = value as RawHistory;
    if (snapshot.projectId !== binding.projectId) throw new RecoveryError('UNAUTHORIZED_SCOPE');
    const { projectId, projectRevision, storage, nextCursor, notice, operations } = snapshot;
    return {
      projectId, projectRevision, nextCursor, notice,
      storage: { quarantined: storage.quarantined, missing: storage.missing, corrupt: storage.corrupt },
      operations: operations.map(item => entry(item, item.artifactCount)),
    };
  }

  private async receipt(binding: RecoveryBinding, operationId: string): Promise<RecoveryReceipt> {
    const value = await this.call(binding, 'operation.get', { operationId });
    if (!this.host.contracts.isOperationReceipt(value)) throw new RecoveryError('INVALID_REQUEST');
    const receipt = value as RawReceipt;
    if (receipt.projectId !== binding.projectId || receipt.operationId !== operationId) throw new RecoveryError('UNAUTHORIZED_SCOPE');
    const { projectId, requestId, expectedProjectRevision, startedAt, deviceId, sourceSnapshotId, result, artifacts } = receipt;
    return {
      ...entry(receipt, artifacts.length), projectId, requestId, expectedProjectRevision, ...(startedAt ? { startedAt } : {}),
      deviceId: deviceId ?? null, sourceSnapshotId: sourceSnapshotId ?? null,
      firmwareArtifactSha256: receipt.kind === 'upload' && sha256(result?.artifactSha256) ? result.artifactSha256 : null,
      artifacts: artifacts.map(({ artifactId, sha256 }) => ({ artifactId, sha256 })),
    };
  }

  private review(binding: RecoveryBinding, projectRevision: number): Review {
    return { token: randomUUID(), expiresAt: Date.now() + reviewWindowMs, binding, projectRevision };
  }

  private expectReview<T extends Review>(review: T | undefined, token: string, binding: RecoveryBinding): T {
    if (!review || review.token !== token || review.expiresAt <= Date.now() || !sameBinding(review.binding, binding)) {
      throw new RecoveryError('REVIEW_EXPIRED');
    }
    return review;
  }

  private async prepareAcknowledgement(binding: RecoveryBinding, operationId: string): Promise<RecoveryReply> {
    this.uploadReview = undefined;
    const receipt = await this.receipt(binding, operationId);
    if (receipt.kind !== 'upload' || receipt.status !== 'outcome-unknown' || !receipt.deviceId) throw new RecoveryError('INVALID_REQUEST');
    const { projectRevision } = await this.history(binding);
    const device = await this.observeUploadDevice(binding, receipt.deviceId, projectRevision);
    this.uploadReview = { ...this.review(binding, projectRevision), operationId, device };
    return { schemaVersion: 1, kind: 'acknowledgement-review', token: this.uploadReview.token, projectRevision, receipt, device };
  }

  private async observeUploadDevice(binding: RecoveryBinding, originalDeviceId: string, projectRevision: number): Promise<RecoveryDevice> {
    const value = await this.call(binding, 'device.discover', {}, projectRevision);
    if (!record(value) || !Array.isArray(value.devices) || value.devices.length > 500) throw new RecoveryError('INVALID_REQUEST');
    const exact = value.devices.filter(item => record(item) && record(item.observation) &&
      item.observation.deviceId === originalDeviceId && item.observation.connected === true);
    const observation: unknown = exact[0]?.observation;
    if (exact.length !== 1 || exact[0].state !== 'outcome-unknown' || !record(observation) || !uuid(observation.deviceId) ||
        observation.identityStatus !== 'identified' || !uuid(observation.observationId) ||
        !timestamp(observation.observedAt) || !text(observation.transportPath, 64) ||
        !/^(?:\\\\\.\\)?COM[1-9][0-9]{0,5}$/i.test(observation.transportPath)) throw new RecoveryError('TARGET_AMBIGUOUS');
    const { deviceId, observationId, observedAt, transportPath } = observation;
    return { deviceId, observationId, observedAt, transportPath };
  }

  private async acknowledge(binding: RecoveryBinding, token: string, note: string): Promise<RecoveryReply> {
    const { operationId, projectRevision, device } = this.expectReview(this.uploadReview, token, binding);
    this.uploadReview = undefined;
    const current = await this.observeUploadDevice(binding, device.deviceId, projectRevision);
    if (current.observationId !== device.observationId || current.transportPath !== device.transportPath) {
      throw new RecoveryError('TARGET_AMBIGUOUS');
    }
    const value = await this.call(binding, 'device.reconcile', {
      operationId, deviceId: device.deviceId, expectedDeviceObservationId: device.observationId,
      processTerminationConfirmed: true, note: note.trim(),
    }, projectRevision);
    if (!record(value) || value.operationId !== operationId || value.deviceId !== device.deviceId ||
        value.observationId !== device.observationId || value.acknowledged !== true || value.firmwareState !== 'unknown') {
      throw new RecoveryError('OUTCOME_UNKNOWN');
    }
    const result: RecoveryAcknowledgement = {
      operationId, deviceId: device.deviceId, observationId: device.observationId, acknowledged: true, firmwareState: 'unknown',
    };
    return { schemaVersion: 1, kind: 'acknowledged', result };
  }

  private async previewDiagnostics(binding: RecoveryBinding): Promise<RecoveryReply> {
    this.diagnosticReview = undefined;
    const value = await this.call(binding, 'diagnostics.preview');
    if (!this.host.contracts.isDiagnosticPreview(value)) throw new RecoveryError('INVALID_REQUEST');
    const preview = value as RecoveryDiagnosticPreview;
    if (preview.projectId !== binding.projectId) throw new RecoveryError('UNAUTHORIZED_SCOPE');
    if (createHash('sha256').update(preview.text).digest('hex') !== preview.bundleSha256) throw new RecoveryError('ARTIFACT_MISMATCH');
    const { previewId, bundleSha256, byteLength } = preview;
    this.diagnosticReview = { ...this.review(binding, preview.projectRevision), previewId, bundleSha256, byteLength };
    return { schemaVersion: 1, kind: 'diagnostics-preview', token: this.diagnosticReview.token, preview };
  }

  private async exportDiagnostics(binding: RecoveryBinding, token: string, destination: string): Promise<RecoveryReply> {
    const review = this.expectReview(this.diagnosticReview, token, binding);
    if (!isLocalPath(destination) || extname(destination).toLowerCase() !== '.json') throw new RecoveryError('UNAUTHORIZED_SCOPE');
    this.diagnosticReview = undefined;
    let selectedPath: string;
    try { selectedPath = join(realpathSync(dirname(destination)), basename(destination)); }
    catch { throw new RecoveryError('DIAGNOSTIC_UNAVAILABLE'); }
    const { previewId, bundleSha256, byteLength, projectRevision } = review;
    const value = await this.call(binding, 'diagnostics.export', { previewId, expectedBundleSha256: bundleSha256, destination }, projectRevision);
    if (!this.host.contracts.isDiagnosticExportResult(value)) throw new RecoveryError('OUTCOME_UNKNOWN');
    const result = value as RecoveryDiagnosticExport;
    if (result.previewId !== previewId || result.bundleSha256 !== bundleSha256 || result.byteLength !== byteLength ||
        result.destination !== selectedPath) throw new RecoveryError('OUTCOME_UNKNOWN');
    return { schemaVersion: 1, kind: 'diagnostics-exported', result };
  }
}
