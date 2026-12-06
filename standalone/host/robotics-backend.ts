import { randomUUID } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { createRequire } from 'node:module';
import { ConnectionHandler, JsonRpcConnectionHandler } from '@theia/core';
import { BackendApplicationContribution } from '@theia/core/lib/node/backend-application';
import { interfaces, injectable } from '@theia/core/shared/inversify';
import {
  RoboticsStatus,
  RoboticsStatusService,
  RoboticsAuthorityMode,
  roboticsStatusPath,
} from '../common/robotics-protocol';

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

@injectable()
export class RoboticsBackend implements BackendApplicationContribution, RoboticsStatusService {
  private readonly enabled = process.env.RWB_SPIKE_ENABLED === '1';
  readonly managedHardware = this.enabled && ['RWB_SPIKE_PROJECT_ROOT', 'RWB_SPIKE_DATA_ROOT', 'RWB_SPIKE_ARDUINO_PATH', 'RWB_SPIKE_ARDUINO_CONFIG'].some(name => !!process.env[name]);
  private current: RoboticsStatus = { state: this.enabled ? 'idle' : 'disabled' };
  private companion?: Companion;
  private connecting?: Promise<RoboticsStatus>;
  private binding?: { projectRoot: string; projectId: string; validate: (value: unknown) => value is BoundManifest; isReceipt: (value: unknown) => value is HardwareReceipt };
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

  async projectBinding(): Promise<{ projectRoot: string; manifest: BoundManifest }> {
    if ((await this.connect()).state !== 'ready' || !this.binding) throw new Error('No managed Workbench project is connected.');
    const { projectRoot, projectId, validate } = this.binding;
    if (realpathSync(projectRoot) !== projectRoot) throw new Error('Managed project path changed. Reopen it explicitly.');
    const manifest = this.readManifest(projectRoot, validate);
    if (manifest.projectId !== projectId) throw new Error('Managed project identity changed. Reopen it explicitly.');
    return { projectRoot, manifest };
  }

  async requestProject(method: string, params: Record<string, unknown>, expectedProjectRevision?: number, requestId = randomUUID()): Promise<unknown> {
    const { manifest } = await this.projectBinding();
    if (!this.companion || this.current.state !== 'ready') throw new Error('Companion disconnected. Inspect retained operations before retrying.');
    return this.companion.requestProject({ schemaVersion: 1, requestId, projectId: manifest.projectId, method, params,
      ...(expectedProjectRevision === undefined ? {} : { expectedProjectRevision }) });
  }

  hardwareReceipt(value: unknown): HardwareReceipt {
    if (!this.binding?.isReceipt(value)) throw new Error('Companion returned an invalid hardware receipt.');
    return value;
  }

  private async startCompanion(): Promise<RoboticsStatus> {
    this.current = { state: 'starting' };
    try {
      const { RWB_SPIKE_CLIENT, RWB_SPIKE_COMPANION, RWB_SPIKE_NODE } = process.env;
      if (!RWB_SPIKE_CLIENT || !RWB_SPIKE_COMPANION || !RWB_SPIKE_NODE ||
          ![RWB_SPIKE_CLIENT, RWB_SPIKE_COMPANION, RWB_SPIKE_NODE].every(isAbsolute)) {
        throw new Error('Missing standalone companion paths.');
      }
      const { CompanionClient, isManifest, isOperationReceipt } = createRequire(RWB_SPIKE_CLIENT)(RWB_SPIKE_CLIENT);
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
        project = {
          projectRoot,
          dataRoot: localPath(process.env.RWB_SPIKE_DATA_ROOT),
          arduinoPath: localPath(process.env.RWB_SPIKE_ARDUINO_PATH),
          arduinoConfigPath: localPath(process.env.RWB_SPIKE_ARDUINO_CONFIG),
          codexPath: codexPath ? localPath(codexPath) : undefined,
          opencodePath: opencodePath ? localPath(opencodePath) : undefined,
          providerEnvironment,
        };
        this.binding = { projectRoot, projectId: manifest.projectId, validate: isManifest, isReceipt: isOperationReceipt };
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
      if (!this.stopped) this.current = { state: 'ready', pid: ready.pid, runtimeVersion: ready.runtimeVersion, mode: ready.mode };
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
}
