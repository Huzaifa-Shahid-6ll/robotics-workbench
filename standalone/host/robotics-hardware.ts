import { randomUUID } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import type { CancellationToken } from '@theia/core/lib/common/cancellation';
import { FileUri } from '@theia/core/lib/common/file-uri';
import { inject, injectable } from '@theia/core/shared/inversify';
import { OutputMessage, ResponseService } from '../common/protocol/response-service';
import { CompileSummary, CoreError, CoreService, RoboticsUploadConfirmation, UploadResponse } from '../common/protocol/core-service';
import { UserAbortApplicationError } from '../common/protocol/progressible';
import { RoboticsBackend } from './robotics-backend';

type Build = {
  projectRevision: number;
  targetId: string;
  buildId: string;
  artifact: { artifactId: string; sha256: string };
};

type NativeUpload = Omit<RoboticsUploadConfirmation, 'token'>;
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const sha256 = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};

@injectable()
export class RoboticsHardware {
  @inject(RoboticsBackend) readonly backend: RoboticsBackend;
  @inject(ResponseService) private readonly output: ResponseService;

  private current?: Build;
  private compileAttempt?: string;
  private confirmation?: { selection: RoboticsUploadConfirmation; expiresAt: number };

  private async target(options: CoreService.Options.SketchBased & CoreService.Options.Base) {
    const { projectRoot, manifest } = await this.backend.projectBinding();
    const path = relative(projectRoot, realpathSync(FileUri.fsPath(options.sketch.uri))).replace(/\\/g, '/') || '.';
    const sketch = manifest.sketches.find(item => item.path.toLowerCase() === path.toLowerCase());
    const target = manifest.targets.find(item => item.targetId === sketch?.targetId);
    const [vendor, architecture, board, configuration = '', ...extra] = (options.fqbn ?? '').split(':');
    const sorted = (value: string[]) => value.filter(Boolean).sort().join(',');
    if (!target || extra.length || target.fqbn !== [vendor, architecture, board].join(':') || sorted(configuration.split(',')) !== sorted(Object.entries(target.options).map(([key, value]) => `${key}=${value}`))) {
      throw new Error('Selected native sketch and board options must match the managed project manifest.');
    }
    return { projectRoot, revision: manifest.projectRevision, target };
  }

  private async operation(method: 'build.compile' | 'firmware.upload', params: Record<string, unknown>, revision: number, cancellation?: CancellationToken) {
    if (cancellation?.isCancellationRequested) throw UserAbortApplicationError();
    const requestId = randomUUID();
    let admitted: unknown;
    try { admitted = await this.backend.requestProject(method, params, revision, requestId); }
    catch (error) {
      // A lost acknowledgement is queried by the same ID, never submitted again.
      try { admitted = await this.backend.requestProject('operation.get', { requestId }); }
      catch { throw new Error(`${String(error)} (request ${requestId}). Inspect retained operations before retrying.`); }
    }
    let receipt = this.backend.hardwareReceipt(admitted);
    const operationId = receipt.operationId;
    const deadline = Date.now() + 360000;
    let cancelled = false;
    while (['queued', 'running', 'awaiting-input'].includes(receipt.status)) {
      if (cancellation?.isCancellationRequested && !cancelled) {
        cancelled = true;
        await this.backend.requestProject('operation.cancel', { operationId });
      }
      if (Date.now() > deadline) throw new Error(`Operation ${operationId} has no terminal receipt yet. Inspect its state before retrying.`);
      await delay(200);
      receipt = this.backend.hardwareReceipt(await this.backend.requestProject('operation.get', { operationId }));
    }
    if (receipt.status === 'cancelled') throw UserAbortApplicationError();
    return receipt;
  }

  async compile(options: CoreService.Options.Compile, cancellation?: CancellationToken): Promise<CompileSummary> {
    this.current = undefined;
    this.confirmation = undefined;
    const attempt = this.compileAttempt = randomUUID();
    if (Object.keys(options.sourceOverride).length) throw new Error('Save or reconcile the dirty sketch buffers before managed Verify.');
    if (options.optimizeForDebug) throw new Error('Debug builds are available in the unbound Arduino profile.');
    const { projectRoot, revision, target } = await this.target(options);
    const prepared = object(await this.backend.requestProject('project.prepareBuild', { targetId: target.targetId, documentHashes: [] }, revision));
    if (!uuid(prepared.sourceSnapshotId)) throw new Error('Companion did not return an immutable source snapshot.');
    const receipt = await this.operation('build.compile', { targetId: target.targetId, sourceSnapshotId: prepared.sourceSnapshotId, hostOptions: { warnings: options.compilerWarnings?.toLowerCase() ?? 'default', verbose: options.verbose, exportBinaries: options.exportBinaries === true } }, revision, cancellation);
    if (receipt.status !== 'succeeded') {
      const message = receipt.error?.message ?? `Compile operation ended as ${receipt.status}.`;
      const page = object(await this.backend.requestProject('build.diagnostics', { operationId: receipt.operationId, limit: 50 }).catch(() => undefined));
      const errors: CoreError.ErrorLocation[] = [];
      for (const value of Array.isArray(page.items) ? page.items : []) {
        const diagnostic = object(value);
        if (typeof diagnostic.message !== 'string') continue;
        this.output.appendToOutput({ chunk: `${diagnostic.message}\n`, severity: OutputMessage.Severity.Error });
        if (typeof diagnostic.path !== 'string' || typeof diagnostic.line !== 'number' || typeof diagnostic.column !== 'number') continue;
        const position = { line: Math.max(0, diagnostic.line - 1), character: Math.max(0, diagnostic.column - 1) };
        errors.push({ message: diagnostic.message, location: { uri: FileUri.create(join(projectRoot, diagnostic.path)).toString(), range: { start: position, end: position } }, rangesInOutput: [] });
      }
      this.output.appendToOutput({ chunk: `${message}\n`, severity: OutputMessage.Severity.Error });
      throw CoreError.VerifyFailed(message, errors);
    }
    const result = object(receipt.result);
    const summary = object(result.nativeSummary);
    if (!uuid(result.buildId) || typeof summary.buildPath !== 'string' || !isAbsolute(summary.buildPath) || !Array.isArray(summary.executableSectionsSize)) throw new Error('The completed build has no usable native summary.');
    if (options.exportBinaries) {
      const exported = object(result.exported);
      if (typeof exported.directory !== 'string' || !isAbsolute(exported.directory) || !Array.isArray(exported.files) || !exported.files.length) throw new Error('The completed build has no attributable binary export.');
      this.output.appendToOutput({ chunk: `Compiled binaries exported to ${exported.directory}.\n` });
    }
    const artifact = object(result.uploadArtifact);
    if (this.compileAttempt === attempt && uuid(artifact.artifactId) && sha256(artifact.sha256)) {
      this.current = { projectRevision: revision, targetId: target.targetId, buildId: result.buildId, artifact: { artifactId: artifact.artifactId, sha256: artifact.sha256 } };
    }
    this.output.appendToOutput({ chunk: `Managed compile ${receipt.operationId} succeeded. Build ${result.buildId}${artifact.sha256 ? `, artifact SHA-256 ${artifact.sha256}` : ''}.\n` });
    return { buildPath: summary.buildPath, buildOutputUri: FileUri.create(summary.buildPath).toString(), executableSectionsSize: summary.executableSectionsSize, usedLibraries: [], buildProperties: [] };
  }

  private async resolveUpload(options: CoreService.Options.Upload): Promise<NativeUpload> {
    if (options.roboticsDirtySources) throw new Error('Save or reconcile the dirty sketch buffers before managed Upload.');
    if (options.usingProgrammer || options.programmer || options.userFields.length || options.port?.protocol !== 'serial') throw new Error('Managed upload supports the validated local USB serial recipe only.');
    const { revision, target } = await this.target(options);
    const build = this.current;
    if (!build || build.projectRevision !== revision || build.targetId !== target.targetId) throw new Error('Run a successful managed Verify for the selected project and board before Upload.');
    const port = options.port.address.replace(/^\\\\\.\\/, '').toUpperCase();
    const discovery = object(await this.backend.requestProject('device.discover', {}));
    const devices = Array.isArray(discovery.devices) ? discovery.devices.map(object) : [];
    const matching = devices.map(device => object(device.observation)).filter(observation => observation.connected === true && observation.identityStatus === 'identified' && typeof observation.transportPath === 'string' && observation.transportPath.replace(/^\\\\\.\\/, '').toUpperCase() === port);
    const observed = matching[0];
    if (matching.length !== 1 || !uuid(observed.deviceId) || !uuid(observed.observationId)) throw new Error('Selected native port does not resolve to one identified Workbench device. Refresh and identify the target.');
    return { buildId: build.buildId, artifactSha256: build.artifact.sha256, fqbn: target.fqbn, port, deviceId: observed.deviceId, observationId: observed.observationId };
  }

  async prepareUpload(options: CoreService.Options.Upload): Promise<RoboticsUploadConfirmation> {
    const selection = { ...await this.resolveUpload(options), token: randomUUID() };
    this.confirmation = { selection, expiresAt: Date.now() + 300000 };
    return selection;
  }

  async upload(options: CoreService.Options.Upload, cancellation?: CancellationToken): Promise<UploadResponse> {
    const confirmed = options.roboticsConfirmation;
    const pending = this.confirmation;
    if (!confirmed || !pending || pending.expiresAt < Date.now() || Object.entries(pending.selection).some(([key, value]) => confirmed[key as keyof RoboticsUploadConfirmation] !== value)) throw new Error('Exact-artifact confirmation is missing or expired. Reopen Upload to confirm the current selection.');
    this.confirmation = undefined;
    const selected = await this.resolveUpload(options);
    const build = this.current;
    if (!build || build.buildId !== selected.buildId || Object.entries(selected).some(([key, value]) => confirmed[key as keyof NativeUpload] !== value)) throw new Error('Build or target changed after confirmation. Reopen Upload to confirm the current selection.');
    const receipt = await this.operation('firmware.upload', { buildId: selected.buildId, artifactId: build.artifact.artifactId, artifactSha256: selected.artifactSha256, deviceId: selected.deviceId, expectedDeviceObservationId: selected.observationId, fqbn: selected.fqbn, resumeMonitoring: true, hostOptions: { verify: options.verify, verbose: options.verbose } }, build.projectRevision, cancellation);
    if (receipt.status !== 'succeeded') {
      const message = `${receipt.error?.message ?? `Upload ended as ${receipt.status}.`} Operation ${receipt.operationId}.`;
      this.output.appendToOutput({ chunk: `${message}\n`, severity: OutputMessage.Severity.Error });
      throw CoreError.UploadFailed(message, []);
    }
    if (receipt.result?.buildId !== selected.buildId || receipt.result?.artifactSha256 !== selected.artifactSha256 || receipt.result?.deviceId !== selected.deviceId || receipt.result?.verification !== 'uploader-reported-only') throw new Error(`Upload ${receipt.operationId} did not return attributable terminal evidence.`);
    this.output.appendToOutput({ chunk: `Uploader reported success for ${selected.port}, SHA-256 ${selected.artifactSha256}. Operation ${receipt.operationId}.\n` });
    return { portAfterUpload: { protocol: 'serial', address: selected.port } };
  }
}
