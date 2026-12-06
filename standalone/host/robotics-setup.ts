import { statSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import type { RoboticsStatus } from '../common/robotics-protocol';
import { record, text, timestamp, type SetupSnapshot, type SetupTool, type ToolchainSnapshot } from '../common/robotics-recovery-protocol';

const pathVariables = {
  companion: 'RWB_SPIKE_NODE',
  'arduino-cli': 'RWB_SPIKE_ARDUINO_PATH',
  codex: 'RWB_SPIKE_CODEX_PATH',
  opencode: 'RWB_SPIKE_OPENCODE_PATH',
  'kicad-cli': 'RWB_SPIKE_KICAD_PATH',
  'cad-python': 'RWB_SPIKE_CAD_PYTHON_PATH',
} as const;

export function isLocalPath(value: unknown): value is string {
  return text(value, 32768) && isAbsolute(value) && !/^[\\/]{2}|[\u0000-\u001f\u007f]/.test(value) &&
    (process.platform !== 'win32' || /^[a-z]:[\\/]/i.test(value) && !value.slice(2).includes(':'));
}

function inspectPath(path: string): SetupTool['state'] {
  try { return statSync(path).isFile() ? 'present' : 'failed'; }
  catch (error) { return (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'missing' : 'failed'; }
}

export function inspectSetup(status: RoboticsStatus, projectId: string | null, env = process.env): SetupSnapshot {
  const observedAt = new Date().toISOString();
  const ids = Object.keys(pathVariables) as SetupTool['id'][];
  const tools = ids.map((id): SetupTool => {
    const configured = env[pathVariables[id]];
    const executablePath = isLocalPath(configured) ? configured : null;
    const state = executablePath ? inspectPath(executablePath) : configured ? 'failed' : 'not-configured';
    const authentication = id === 'codex' || id === 'opencode' ? 'unverified' : 'not-applicable';
    if (id === 'companion' && status.state === 'ready') {
      return { id, executablePath, state: 'available', version: status.runtimeVersion, observedAt, authentication };
    }
    return { id, executablePath, state, version: null, observedAt: configured ? observedAt : null, authentication };
  });
  return { projectId, companion: status.state, tools };
}

export function readToolchain(value: unknown): ToolchainSnapshot | null {
  if (!record(value) || value.schemaVersion !== 1 || !isLocalPath(value.executablePath) ||
      !text(value.version, 128) || !timestamp(value.checkedAt) ||
      !Array.isArray(value.cores) || value.cores.length > 1000 || !record(value.capabilities)) return null;
  const { compileJson, exactFileUpload, supportedUploadFqbns } = value.capabilities;
  const cores: ToolchainSnapshot['cores'] = [];
  for (const core of value.cores) {
    if (!record(core) || !text(core.id, 256) || !text(core.version, 128)) return null;
    cores.push({ id: core.id, version: core.version });
  }
  if (compileJson !== true || exactFileUpload !== true || !Array.isArray(supportedUploadFqbns) ||
      supportedUploadFqbns.length > 500 || !supportedUploadFqbns.every(fqbn => text(fqbn, 256))) return null;
  return { executablePath: value.executablePath, version: value.version, checkedAt: value.checkedAt, cores,
    compileJson, exactFileUpload, supportedUploadFqbns };
}
