import { randomUUID } from 'node:crypto';
import { Duplex } from 'node:stream';
import { MonitorRequest, MonitorResponse } from './cli-protocol/cc/arduino/cli/commands/v1/monitor_pb';
import type { MonitorPortConfiguration } from './cli-protocol/cc/arduino/cli/commands/v1/common_pb';
import type { RoboticsBackend } from './robotics-backend';

type Reply = { sessionId?: string; state?: string; bytes?: string; omittedBytes?: number; sent?: boolean; closed?: boolean };
const fixedSettings: Readonly<Record<string, string>> = { bits: '8', parity: 'none', stop_bits: '1', dtr: 'on', rts: 'on' };

/** Presents companion-owned serial bytes through the native monitor/plotter stream interface. */
export class RoboticsSerialStream extends Duplex {
  private sessionId?: string;
  private sessionReady = false;
  private port?: string;
  private timer?: NodeJS.Timeout;
  private polling = false;
  private state?: string;
  private baudRate?: number;

  constructor(private readonly backend: RoboticsBackend, private readonly onState: (state: string) => void) {
    super({ objectMode: true });
  }

  override _read(): void { this.schedule(); }

  override _write(request: MonitorRequest, _encoding: BufferEncoding, callback: (error?: Error | null) => void): void {
    void this.apply(request).then(() => callback(), error => callback(error as Error));
  }

  override _final(callback: (error?: Error | null) => void): void {
    void this.closeSession().then(() => { this.push(null); callback(); }, error => callback(error as Error));
  }

  override _destroy(error: Error | null, callback: (error?: Error | null) => void): void {
    void this.closeSession().then(() => callback(error), closeError => callback(error ?? closeError as Error));
  }

  private request(action: string, fields: Record<string, unknown>): Promise<Reply> {
    return this.backend.requestProject('standalone.serial', { action, ...fields }) as Promise<Reply>;
  }

  private async apply(request: MonitorRequest): Promise<void> {
    if (request.getClose()) { await this.closeSession(); this.push(null); return; }
    const open = request.getOpenRequest();
    if (open) {
      const port = open.getPort();
      if (!port || port.getProtocol() !== 'serial') throw new Error('Managed monitor requires a selected local USB serial port.');
      this.port = port.getAddress().replace(/^\\\\\.\\/, '').toUpperCase();
      await this.openSession(this.configurationBaud(open.getPortConfiguration()));
      this.push(new MonitorResponse().setSuccess(true));
      this.schedule();
      return;
    }
    const updated = request.getUpdatedConfiguration();
    if (updated) {
      const baudRate = this.configurationBaud(updated);
      if (baudRate === this.baudRate) return;
      if (!this.port) throw new Error('Select the current serial port again before changing baud after a disconnect.');
      await this.closeSession();
      await this.openSession(baudRate);
      this.schedule();
      return;
    }
    throw new Error('Unsupported managed serial control message.');
  }

  async sendUser(message: string): Promise<void> {
    if (!this.sessionId || !this.sessionReady || typeof message !== 'string' || !message.length || Buffer.byteLength(message) > 65536) throw new Error('Connect the current managed monitor and send between 1 and 65536 bytes.');
    if (this.state === 'disconnected' || this.state === 'reconnecting') throw new Error('DEVICE_BUSY: The managed monitor is waiting for the selected device.');
    const reply = await this.request('send', { sessionId: this.sessionId, bytes: Buffer.from(message).toString('base64') });
    if (reply.sent !== true) throw new Error('Serial write has no confirmed completion.');
  }

  private configurationBaud(config?: MonitorPortConfiguration): number {
    const settings = config?.getSettingsList() ?? [];
    const baud = settings.find(setting => setting.getSettingId() === 'baudrate')?.getValue();
    const baudRate = baud === undefined ? this.baudRate : Number(baud);
    if (baudRate === undefined || !Number.isSafeInteger(baudRate) || baudRate < 1 || baudRate > 4000000 || settings.some(setting => {
      const id = setting.getSettingId();
      return id !== 'baudrate' && (!Object.prototype.hasOwnProperty.call(fixedSettings, id) || fixedSettings[id] !== setting.getValue());
    })) throw new Error('Managed serial supports 8N1 with DTR and RTS on, at an explicit baud rate.');
    return baudRate;
  }

  private async openSession(baudRate: number): Promise<void> {
    if (!this.port) throw new Error('Managed serial requires a selected port.');
    const sessionId = this.sessionId = randomUUID();
    try {
      const reply = await this.request('open', { sessionId, port: this.port, baudRate });
      if (reply.sessionId !== sessionId || this.sessionId !== sessionId) throw new Error('Serial session identity changed while opening.');
      this.baudRate = baudRate;
      this.sessionReady = true;
    } catch (error) {
      await this.closeSession().catch(() => undefined);
      throw error;
    }
  }

  private async closeSession(): Promise<void> {
    const sessionId = this.sessionId;
    this.sessionId = undefined;
    this.sessionReady = false;
    clearTimeout(this.timer);
    this.timer = undefined;
    if (!sessionId) return;
    if ((await this.request('close', { sessionId })).closed !== true) throw new Error('Managed serial closure was not observed.');
  }

  private schedule(): void {
    if (this.timer || this.polling || this.destroyed || !this.sessionId || !this.sessionReady) return;
    const sessionId = this.sessionId;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.polling = true;
      let demand = true;
      void this.request('read', { sessionId }).then(reply => {
        if (this.sessionId !== sessionId || this.destroyed) return;
        if (typeof reply.state !== 'string' || typeof reply.bytes !== 'string' || typeof reply.omittedBytes !== 'number') throw new Error('Invalid managed serial status.');
        // The companion retains the device binding. The initial COM address may now belong to another device.
        if (reply.state === 'disconnected') this.port = undefined;
        if (reply.state !== this.state) { this.state = reply.state; this.onState(reply.state); }
        if (reply.omittedBytes) this.push(new MonitorResponse().setError(`Managed serial display omitted ${reply.omittedBytes} bytes. Retained capture is separate.`));
        if (reply.bytes) demand = this.push(new MonitorResponse().setRxData(Buffer.from(reply.bytes, 'base64')));
        if (['blocked', 'outcome-unknown', 'available'].includes(reply.state)) this.end();
      }).catch(error => { if (this.sessionId === sessionId) this.destroy(error as Error); }).finally(() => {
        this.polling = false;
        if (demand) this.schedule();
      });
    }, 60);
  }
}
