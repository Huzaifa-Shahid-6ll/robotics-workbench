export const roboticsStatusPath = '/services/robotics-workbench/status-v1';
export const RoboticsStatusService = Symbol('RoboticsStatusService');
export type RoboticsAuthorityMode = 'standalone-observation' | 'standalone-shared';
type ManagedProject = { projectId: string; rootUri: string };

export type RoboticsStatus =
  | { state: 'idle' | 'starting' | 'disconnected' | 'disabled' }
  | { state: 'ready'; pid: number; runtimeVersion: string; mode: RoboticsAuthorityMode; managedProject?: ManagedProject }
  | { state: 'error'; message: string };

export interface RoboticsStatusService {
  status(): Promise<RoboticsStatus>;
  connect(): Promise<RoboticsStatus>;
}

export function isRoboticsStatus(value: unknown): value is RoboticsStatus {
  if (!value || typeof value !== 'object' || !('state' in value)) return false;
  switch (value.state) {
    case 'idle':
    case 'starting':
    case 'disconnected':
    case 'disabled':
      return true;
    case 'error':
      return 'message' in value && typeof value.message === 'string';
    case 'ready':
      return 'pid' in value && typeof value.pid === 'number' &&
        Number.isSafeInteger(value.pid) && value.pid > 0 &&
        'runtimeVersion' in value && typeof value.runtimeVersion === 'string' &&
        'mode' in value && (value.mode === 'standalone-observation' || value.mode === 'standalone-shared') &&
        (!('managedProject' in value) || (value.mode === 'standalone-shared' && isManagedProject(value.managedProject)));
    default:
      return false;
  }
}

function isManagedProject(value: unknown): value is ManagedProject {
  return Boolean(value && typeof value === 'object' &&
    'projectId' in value && typeof value.projectId === 'string' &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value.projectId) &&
    'rootUri' in value && typeof value.rootUri === 'string' &&
    /^file:\/\/\/[a-z]:\//i.test(value.rootUri));
}
