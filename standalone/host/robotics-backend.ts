import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { ConnectionHandler, JsonRpcConnectionHandler } from '@theia/core';
import { BackendApplicationContribution } from '@theia/core/lib/node/backend-application';
import { interfaces, injectable } from '@theia/core/shared/inversify';
import {
  RoboticsStatus,
  RoboticsStatusService,
  RoboticsAuthorityMode,
  roboticsStatusPath,
} from '../common/robotics-protocol';
import { RoboticsEngineeringService, roboticsEngineeringPath } from '../common/robotics-engineering-protocol';
import { RoboticsEngineeringBackend } from './robotics-engineering-backend';
import { RoboticsRecoveryService, roboticsRecoveryPath } from '../common/robotics-recovery-protocol';
import { RoboticsRecoveryBackend, type RecoveryBinding, type RecoveryMethod } from './robotics-recovery-backend';

type EngineeringContract = 'cad' | 'kicad' | 'sheet' | 'excerpt';
type RecoveryContract = 'snapshot' | 'receipt' | 'diagnosticPreview' | 'diagnosticExport';
const recoveryMethods = new Set<RecoveryMethod>([
  'recovery.inspect', 'operation.get', 'device.discover', 'device.reconcile',
  'toolchain.inspect', 'diagnostics.preview', 'diagnostics.export',
]);

type Companion = {
  start(): Promise<Extract<RoboticsStatus, { state: 'ready' }>>;
  stop(): Promise<void>;
  requestProject(request: {
    schemaVersion: 1;
    projectId: string;
    requestId: string;
    method: string;
    params: Record<string, unknown>;
    expectedProjectRevision?: number;
  }): Promise<unknown>;
};

type BoundManifest = {
  projectId: string;
  projectRevision: number;
  sketches: { path: string; targetId: string }[];
  targets: { targetId: string; fqbn: string; options: Record<string, string> }[];
};

export type HardwareReceipt = {
  operationId: string;
  requestId: string;
  status: 'queued' | 'running' | 'awaiting-input' | 'succeeded' | 'failed' | 'cancelled' | 'outcome-unknown';
  error?: { code: string; message: string };
  result?: Record<string, unknown>;
};

function localPath(path: string | undefined): string {
  if (!path || !/^[a-z]:[\\/]/i.test(path)) throw new Error('Managed mode requires explicitly selected local Windows paths.');
  return path;
}

function optionalEngineeringTool(path: string | undefined): string | undefined {
  return path && /^[a-z]:[\\/]/i.test(path) && !path.slice(2).includes(':') ? path : undefined;
}

@injectable()
export class RoboticsBackend implements BackendApplicationContribution, RoboticsStatusService {
  private readonly enabled = process.env.RWB_SPIKE_ENABLED === '1';
  readonly managedHardware = this.enabled && ['RWB_SPIKE_PROJECT_ROOT', 'RWB_SPIKE_DATA_ROOT', 'RWB_SPIKE_ARDUINO_PATH', 'RWB_SPIKE_ARDUINO_CONFIG'].some(name => !!process.env[name]);
  private current: RoboticsStatus = { state: this.enabled ? 'idle' : 'disabled' };
  private companion?: Companion;
  private connecting?: Promise<RoboticsStatus>;
  private binding?: {
    projectRoot: string; dataRoot: string; projectId: string;
    validate: (value: unknown) => value is BoundManifest;
    isReceipt: (value: unknown) => value is HardwareReceipt;
    engineering: Record<EngineeringContract, (value: unknown) => boolean>;
    recovery: Record<RecoveryContract, (value: unknown) => boolean>;
  };
  private stopped = false;

  async status(): Promise<RoboticsStatus> {
    return this.current;
  }

  connect(): Promise<RoboticsStatus> {
    if (this.connecting) return this.connecting;
    if (!this.enabled || this.stopped || this.current.state === 'ready') return Promise.resolve(this.current);
    this.connecting = this.startCompanion().finally(() => { this.connecting = undefined; });
    return this.connecting;
  }

  private readManifest(projectRoot: string, validate: (value: unknown) => value is BoundManifest): BoundManifest {
    const path = join(projectRoot, 'workbench.json');
    const metadata = lstatSync(path);
    if (!metadata.isFile() || metadata.size > 2 * 1024 * 1024) throw new Error('A managed project needs an ordinary workbench.json.');
    const manifest: unknown = JSON.parse(readFileSync(path, 'utf8'));
    if (!validate(manifest)) throw new Error('The selected workbench.json is invalid.');
    return manifest;
  }

  async projectBinding(): Promise<{ projectRoot: string; dataRoot: string; manifest: BoundManifest }> {
    await this.connect();
    const { projectRoot, dataRoot, projectId, validate } = this.requireActiveBinding();
    const manifest = this.readManifest(projectRoot, validate);
    if (manifest.projectId !== projectId) throw new Error('Managed project identity changed. Reopen it explicitly.');
    return { projectRoot, dataRoot, manifest };
  }

  async requestProject(method: string, params: Record<string, unknown>, expectedProjectRevision?: number, requestId: string = randomUUID()): Promise<unknown> {
    const { manifest } = await this.projectBinding();
    return this.sendProjectRequest(manifest.projectId, method, params, expectedProjectRevision, requestId);
  }

  recoveryBinding(): RecoveryBinding | undefined {
    if (this.current.state !== 'ready' || !this.binding || !this.companion) return undefined;
    const { projectRoot, dataRoot, projectId } = this.requireActiveBinding();
    return { projectRoot, dataRoot, projectId, instance: this.companion };
  }

  requestRecovery(binding: RecoveryBinding, method: RecoveryMethod, params: Record<string, unknown>, expectedProjectRevision?: number, requestId: string = randomUUID()): Promise<unknown> {
    const current = this.recoveryBinding();
    if (!recoveryMethods.has(method) || !current || current.instance !== binding.instance ||
      current.projectId !== binding.projectId || current.projectRoot !== binding.projectRoot || current.dataRoot !== binding.dataRoot) {
      throw new Error('Recovery request is outside the bound Workbench project.');
    }
    return this.sendProjectRequest(current.projectId, method, params, expectedProjectRevision, requestId);
  }

  private requireActiveBinding(): NonNullable<RoboticsBackend['binding']> {
    if (this.current.state !== 'ready' || !this.binding) throw new Error('No managed Workbench project is connected.');
    const { projectRoot, dataRoot } = this.binding;
    if (realpathSync(projectRoot) !== projectRoot) throw new Error('Managed project path changed. Reopen it explicitly.');
    if (realpathSync(dataRoot) !== dataRoot) throw new Error('Managed data path changed. Reopen it explicitly.');
    return this.binding;
  }

  private sendProjectRequest(projectId: string, method: string, params: Record<string, unknown>, expectedProjectRevision: number | undefined, requestId: string): Promise<unknown> {
    if (!this.companion || this.current.state !== 'ready') throw new Error('Companion disconnected. Inspect retained operations before retrying.');
    return this.companion.requestProject({ schemaVersion: 1, requestId, projectId, method, params,
      ...(expectedProjectRevision === undefined ? {} : { expectedProjectRevision }) });
  }

  hardwareReceipt(value: unknown): HardwareReceipt {
    if (!this.binding?.isReceipt(value)) throw new Error('Companion returned an invalid hardware receipt.');
    return value;
  }

  engineeringContract(kind: EngineeringContract, value: unknown): boolean {
    return this.binding?.engineering[kind](value) ?? false;
  }

  recoveryContract(kind: RecoveryContract, value: unknown): boolean {
    return this.binding?.recovery[kind]?.(value) ?? false;
  }

  get cadConfigured(): boolean {
    return Boolean(optionalEngineeringTool(process.env.RWB_SPIKE_CAD_PYTHON_PATH));
  }

  private async startCompanion(): Promise<RoboticsStatus> {
    this.current = { state: 'starting' };
    try {
      const { RWB_SPIKE_CLIENT, RWB_SPIKE_COMPANION, RWB_SPIKE_NODE } = process.env;
      if (!RWB_SPIKE_CLIENT || !RWB_SPIKE_COMPANION || !RWB_SPIKE_NODE ||
          ![RWB_SPIKE_CLIENT, RWB_SPIKE_COMPANION, RWB_SPIKE_NODE].every(isAbsolute)) {
        throw new Error('Missing standalone companion paths.');
      }
      const {
        CompanionClient, isManifest, isOperationReceipt, isCadSnapshot, isKicadSnapshot, isKicadPreview, isDocumentExcerpt,
        isRecoverySnapshot, isDiagnosticPreview, isDiagnosticExportResult,
      } = createRequire(RWB_SPIKE_CLIENT)(RWB_SPIKE_CLIENT);
      const mode: RoboticsAuthorityMode = this.managedHardware ? 'standalone-shared' : 'standalone-observation';
      let project;
      if (this.managedHardware) {
        const projectRoot = localPath(realpathSync(localPath(process.env.RWB_SPIKE_PROJECT_ROOT)));
        const manifest = this.readManifest(projectRoot, isManifest);
        if (this.binding && (this.binding.projectRoot !== projectRoot || this.binding.projectId !== manifest.projectId)) throw new Error('Managed project identity changed. Reopen it explicitly.');
        const codexPath = process.env.RWB_SPIKE_CODEX_PATH;
        const opencodePath = process.env.RWB_SPIKE_OPENCODE_PATH;
        const providerEnvironment = codexPath || opencodePath ? {
          USERPROFILE: localPath(process.env.RWB_SPIKE_PROVIDER_USERPROFILE),
          APPDATA: localPath(process.env.RWB_SPIKE_PROVIDER_APPDATA),
          LOCALAPPDATA: localPath(process.env.RWB_SPIKE_PROVIDER_LOCALAPPDATA),
        } : undefined;
        const configuredKicadHash = process.env.RWB_SPIKE_KICAD_SHA256;
        const kicadSha256 = configuredKicadHash && /^[0-9a-f]{64}$/.test(configuredKicadHash) ? configuredKicadHash : undefined;
        const kicadPath = !configuredKicadHash || kicadSha256 ? optionalEngineeringTool(process.env.RWB_SPIKE_KICAD_PATH) : undefined;
        project = {
          projectRoot,
          dataRoot: localPath(process.env.RWB_SPIKE_DATA_ROOT),
          arduinoPath: localPath(process.env.RWB_SPIKE_ARDUINO_PATH),
          arduinoConfigPath: localPath(process.env.RWB_SPIKE_ARDUINO_CONFIG),
          codexPath: codexPath ? localPath(codexPath) : undefined,
          opencodePath: opencodePath ? localPath(opencodePath) : undefined,
          cadPythonPath: optionalEngineeringTool(process.env.RWB_SPIKE_CAD_PYTHON_PATH),
          kicadPath,
          kicadSha256,
          providerEnvironment,
        };
        // The companion opens managed storage on its first project request.
        mkdirSync(project.dataRoot, { recursive: true });
        project.dataRoot = localPath(realpathSync(project.dataRoot));
        this.binding = {
          projectRoot, dataRoot: project.dataRoot, projectId: manifest.projectId, validate: isManifest, isReceipt: isOperationReceipt,
          engineering: { cad: isCadSnapshot, kicad: isKicadSnapshot, sheet: isKicadPreview, excerpt: isDocumentExcerpt },
          recovery: { snapshot: isRecoverySnapshot, receipt: isOperationReceipt, diagnosticPreview: isDiagnosticPreview, diagnosticExport: isDiagnosticExportResult },
        };
      }
      const companion: Companion = new CompanionClient(
        RWB_SPIKE_COMPANION,
        RWB_SPIKE_NODE,
        (line: string) => console.info('[robotics companion]', line),
        () => {
          if (this.current.state === 'ready') this.current = { state: 'disconnected' };
        },
        project,
        mode
      );
      this.companion = companion;
      const ready = await companion.start();
      if (ready.mode !== mode) throw new Error('Companion did not confirm the selected standalone authority mode.');
      if (this.binding && realpathSync(this.binding.dataRoot) !== this.binding.dataRoot) {
        throw new Error('Managed data path changed during startup. Reopen it explicitly.');
      }
      if (!this.stopped) {
        const binding = this.binding;
        this.current = {
          state: 'ready', pid: ready.pid, runtimeVersion: ready.runtimeVersion, mode: ready.mode,
          ...(binding ? { managedProject: { projectId: binding.projectId, rootUri: pathToFileURL(binding.projectRoot).href } } : {}),
        };
      }
    } catch (error) {
      console.error('[robotics companion]', error);
      await this.companion?.stop().catch(stopError => console.error('[robotics companion]', stopError));
      if (!this.stopped) {
        this.current = {
          state: 'error',
          message: 'Companion could not connect. Check the launcher log and whether another workbench owns this profile.',
        };
      }
    }
    return this.current;
  }

  onStop(): void {
    this.stopped = true;
    this.current = { state: 'disconnected' };
    void this.companion?.stop().catch(error => console.error('[robotics companion]', error));
  }
}

export function bindRoboticsBackend(bind: interfaces.Bind): void {
  bind(RoboticsBackend).toSelf().inSingletonScope();
  bind(BackendApplicationContribution).toService(RoboticsBackend);
  bind(ConnectionHandler).toDynamicValue(({ container }) => {
    const backend = container.get(RoboticsBackend);
    return new JsonRpcConnectionHandler<RoboticsStatusService>(roboticsStatusPath, () =>
      Object.assign(Object.create(null), {
        status: () => backend.status(),
        connect: () => backend.connect(),
      })
    );
  }).inSingletonScope();
  bind(ConnectionHandler).toDynamicValue(({ container }) =>
    new JsonRpcConnectionHandler<RoboticsEngineeringService>(roboticsEngineeringPath, () => {
      const engineering = new RoboticsEngineeringBackend(container.get(RoboticsBackend));
      return Object.assign(Object.create(null), { request: (value: unknown) => engineering.request(value) });
    })
  ).inSingletonScope();
  bind(ConnectionHandler).toDynamicValue(({ container }) =>
    new JsonRpcConnectionHandler<RoboticsRecoveryService>(roboticsRecoveryPath, () => {
      const backend = container.get(RoboticsBackend);
      const recovery = new RoboticsRecoveryBackend({
        status: () => backend.status(),
        connect: () => backend.connect(),
        binding: async () => backend.recoveryBinding(),
        requestProject: (binding, method, params, revision) => backend.requestRecovery(binding, method, params, revision),
        contracts: {
          isRecoverySnapshot: value => backend.recoveryContract('snapshot', value),
          isOperationReceipt: value => backend.recoveryContract('receipt', value),
          isDiagnosticPreview: value => backend.recoveryContract('diagnosticPreview', value),
          isDiagnosticExportResult: value => backend.recoveryContract('diagnosticExport', value),
        },
      });
      return Object.assign(Object.create(null), { request: (value: unknown) => recovery.request(value) });
    })
  ).inSingletonScope();
}
