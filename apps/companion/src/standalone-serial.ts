import { createHash, randomUUID } from 'node:crypto';
import { WorkbenchError, type ProjectRequest } from '@robotics-workbench/contracts';
import { canonicalTransportPath, type DeviceCoordinator, type DeviceSnapshot } from '@robotics-workbench/devices';
import type { ProjectService } from './project-service';

type Subscription = Awaited<ReturnType<DeviceCoordinator['monitor']>>;
type Session = { subscription: Subscription; deviceId: string; buffer: { chunks: Buffer[]; size: number; omitted: number }; disconnectPending?: boolean; closing?: Promise<void> };
const previewLimit = 32768;
const recoveryIntervalMs = 1000;

/** The native display subscribes to the same byte owner as retained capture. */
export class StandaloneSerial {
  private readonly sessions = new Map<string, Session>();
  private readonly opening = new Map<string, { cancelled: boolean; finished: Promise<void>; closeError?: unknown }>();
  private refreshing = false;
  private nextRefreshAt = 0;

  constructor(private readonly project: ProjectService, private readonly devices: DeviceCoordinator, private readonly discover: () => Promise<DeviceSnapshot[]>) {}

  noteDisconnect(deviceId: string): void {
    for (const session of this.sessions.values()) if (session.deviceId === deviceId) session.disconnectPending = true;
  }

  async handle({ params, requestId, projectId }: ProjectRequest): Promise<unknown> {
    const sessionId = String(params.sessionId);
    if (params.action === 'open') {
      if (this.sessions.size + this.opening.size >= 16 || this.sessions.has(sessionId) || this.opening.has(sessionId)) throw new WorkbenchError('DEVICE_BUSY', 'Close an existing serial monitor before opening another.');
      let finish!: () => void;
      const pending: { cancelled: boolean; finished: Promise<void>; closeError?: unknown } = { cancelled: false, finished: new Promise<void>(resolve => { finish = resolve; }) };
      this.opening.set(sessionId, pending);
      try {
        const port = canonicalTransportPath(String(params.port));
        const matching = (await this.discover()).filter(item => item.observation.connected && item.observation.identityStatus === 'identified' && canonicalTransportPath(item.observation.transportPath) === port);
        if (matching.length !== 1) throw new WorkbenchError('TARGET_AMBIGUOUS', 'Select a uniquely identified local serial device before monitoring.');
        if (pending.cancelled) throw new WorkbenchError('CANCELLED', 'The native monitor was closed before serial open.');
        const { deviceId, observationId } = matching[0].observation;
        const buffer = { chunks: [] as Buffer[], size: 0, omitted: 0 };
        const subscription = await this.devices.monitor({ deviceId, expectedDeviceObservationId: observationId, baudRate: Number(params.baudRate), recoverOnDisconnect: true }, bytes => {
          const accepted = Math.min(bytes.byteLength, previewLimit - buffer.size);
          if (accepted) buffer.chunks.push(Buffer.from(bytes.subarray(0, accepted)));
          buffer.size += accepted;
          buffer.omitted = Math.min(Number.MAX_SAFE_INTEGER, buffer.omitted + bytes.byteLength - accepted);
        });
        const session: Session = { buffer, subscription, deviceId };
        this.sessions.set(sessionId, session);
        if (pending.cancelled) {
          try { await this.closeSession(sessionId, session); }
          catch (error) { pending.closeError = error; throw error; }
          throw new WorkbenchError('CANCELLED', 'The native monitor closed while the serial port opened.');
        }
        return { sessionId };
      } finally { this.opening.delete(sessionId); finish(); }
    }
    const session = this.sessions.get(sessionId);
    if (params.action === 'close') {
      const pending = this.opening.get(sessionId);
      if (pending) pending.cancelled = true;
      if (session) await this.closeSession(sessionId, session);
      await pending?.finished;
      if (pending?.closeError) throw pending.closeError;
      return { closed: true };
    }
    if (!session || session.closing) throw new WorkbenchError('NOT_FOUND', 'The native monitor session is closing or closed. Reconnect explicitly.');
    if (params.action === 'send') {
      const bytes = Buffer.from(String(params.bytes), 'base64');
      const identity = { kind: 'serial-write', requestId, sessionId, deviceId: session.deviceId, byteLength: bytes.byteLength, sha256: createHash('sha256').update(bytes).digest('hex') };
      const store = this.project.store;
      try {
        store.getRecord('observations', requestId, projectId);
        throw new WorkbenchError('OUTCOME_UNKNOWN', 'The original serial write already has an intent receipt. It will not be replayed.');
      } catch (error) { if (!(error instanceof WorkbenchError) || error.code !== 'NOT_FOUND') throw error; }
      store.putRecord('observations', requestId, projectId, { ...identity, status: 'started', observedAt: new Date().toISOString() });
      try {
        if (session.disconnectPending) throw new WorkbenchError('DEVICE_BUSY', 'The monitor has not observed the disconnect yet.');
        await session.subscription.send(bytes);
      }
      catch (error) {
        const status = error instanceof WorkbenchError && error.code !== 'OUTCOME_UNKNOWN' ? 'failed' : 'outcome-unknown';
        store.putRecord('observations', randomUUID(), projectId, { ...identity, status, observedAt: new Date().toISOString() });
        throw error;
      }
      const receiptId = randomUUID();
      try { store.putRecord('observations', receiptId, projectId, { ...identity, status: 'sent', basis: 'serial-driver-reported', observedAt: new Date().toISOString() }); }
      catch { throw new WorkbenchError('OUTCOME_UNKNOWN', 'Serial driver completed the write but the receipt could not be finalized. No bytes will be replayed.'); }
      return { sent: true, receiptId };
    }
    const { state } = this.devices.status(session.deviceId)[0];
    if (state === 'disconnected') this.refreshDisconnectedMonitors();
    // Every subscriber sees the gap, even when another view prompted a fast recovery.
    if (session.disconnectPending && state !== 'blocked' && state !== 'outcome-unknown') {
      session.disconnectPending = false;
      return { state: 'disconnected', bytes: '', omittedBytes: 0 };
    }
    const { buffer } = session;
    const output = { state, bytes: Buffer.concat(buffer.chunks, buffer.size).toString('base64'), omittedBytes: buffer.omitted };
    buffer.chunks.length = 0; buffer.size = 0; buffer.omitted = 0;
    return output;
  }

  private refreshDisconnectedMonitors(): void {
    if (this.refreshing || Date.now() < this.nextRefreshAt) return;
    const deviceIds = new Set([...this.sessions.values()]
      .filter(session => !session.closing && this.devices.status(session.deviceId)[0].state === 'disconnected')
      .map(session => session.deviceId));
    this.refreshing = true;
    const refresh = async () => {
      // Discovery can outlast a poll. Keep serving disconnected state and reject sends during the gap.
      await this.discover();
      await Promise.all([...deviceIds].map(deviceId => this.devices.recoverMonitor(deviceId)));
    };
    void refresh().catch(() => { /* An unavailable discovery leaves the monitor disconnected. */ }).finally(() => {
      this.nextRefreshAt = Date.now() + recoveryIntervalMs;
      this.refreshing = false;
    });
  }

  private async closeSession(sessionId: string, session: Session): Promise<void> {
    session.closing ??= session.subscription.close();
    await session.closing;
    this.sessions.delete(sessionId);
  }
}
