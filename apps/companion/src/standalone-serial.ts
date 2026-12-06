import { createHash, randomUUID } from 'node:crypto';
import { WorkbenchError, type ProjectRequest } from '@robotics-workbench/contracts';
import { canonicalTransportPath, type DeviceCoordinator, type DeviceSnapshot } from '@robotics-workbench/devices';
import type { ProjectService } from './project-service';

type Subscription = Awaited<ReturnType<DeviceCoordinator['monitor']>>;
type Session = { subscription: Subscription; deviceId: string; buffer: { chunks: Buffer[]; size: number; omitted: number }; closing?: Promise<void> };
const previewLimit = 32768;

/** The native display subscribes to the same byte owner as retained capture. */
export class StandaloneSerial {
  private readonly sessions = new Map<string, Session>();
  private readonly opening = new Map<string, { cancelled: boolean; finished: Promise<void>; closeError?: unknown }>();

  constructor(private readonly project: ProjectService, private readonly devices: DeviceCoordinator, private readonly discover: () => Promise<DeviceSnapshot[]>) {}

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
        const subscription = await this.devices.monitor({ deviceId, expectedDeviceObservationId: observationId, baudRate: Number(params.baudRate) }, bytes => {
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
      try { await session.subscription.send(bytes); }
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
    const { buffer } = session;
    const output = { state, bytes: Buffer.concat(buffer.chunks, buffer.size).toString('base64'), omittedBytes: buffer.omitted };
    buffer.chunks.length = 0; buffer.size = 0; buffer.omitted = 0;
    return output;
  }

  private async closeSession(sessionId: string, session: Session): Promise<void> {
    session.closing ??= session.subscription.close();
    await session.closing;
    this.sessions.delete(sessionId);
  }
}
