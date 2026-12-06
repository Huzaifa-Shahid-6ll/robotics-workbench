import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../../', import.meta.url));
const checkout = resolve(process.env.RWB_ARDUINO_PARITY_CHECKOUT ?? 'G:/rwb-arduino-2310');
const upstream = join(checkout, 'arduino-ide-extension/src/node');
const protocol = 'cli-protocol/cc/arduino/cli/commands/v1';
const require = createRequire(import.meta.url);

test('pinned native monitor and plotter messages accept fixed defaults, change baud, send once and close', async t => {
  const fixture = mkdtempSync(join(tmpdir(), 'rwb-native-serial-'));
  const output = join(fixture, 'robotics-serial.cjs');
  t.after(() => { rmSync(output, { force: true }); rmdirSync(fixture); });
  await build({
    entryPoints: [join(root, 'standalone/host/robotics-serial.ts')],
    outfile: output,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    plugins: [{ name: 'pinned-monitor-messages', setup(builder) {
      builder.onResolve({ filter: /^\.\/cli-protocol\// }, ({ path }) => ({ path: join(upstream, `${path}.js`), external: true }));
    } }],
  });
  const { RoboticsSerialStream } = require(output);
  const { MonitorPortConfiguration, MonitorPortSetting } = require(join(upstream, protocol, 'common_pb.js'));
  const { MonitorPortOpenRequest, MonitorRequest } = require(join(upstream, protocol, 'monitor_pb.js'));
  const { Port } = require(join(upstream, protocol, 'port_pb.js'));
  assert.equal(dirname(output), fixture);

  const requests = [];
  let failSend = true;
  let activeSession;
  const backend = { async requestProject(method, params) {
    assert.equal(method, 'standalone.serial');
    requests.push(params);
    switch (params.action) {
      case 'open':
        await delay(160);
        activeSession = params.sessionId;
        return { sessionId: params.sessionId };
      case 'close': activeSession = undefined; return { closed: true };
      case 'send':
        if (failSend) throw Error('DEVICE_BUSY: synthetic upload lease');
        return { sent: true };
      default:
        if (activeSession !== params.sessionId) throw Error('NOT_FOUND: companion monitor has not finished opening');
        return { state: 'monitoring', bytes: '', omittedBytes: 0 };
    }
  } };
  const stream = new RoboticsSerialStream(backend, () => {});
  t.after(() => stream.destroy());
  const write = request => new Promise((accept, reject) => stream.write(request, error => error ? reject(error) : accept()));
  const configure = settings => {
    const configuration = new MonitorPortConfiguration();
    for (const [id, value] of Object.entries(settings)) configuration.addSettings(new MonitorPortSetting().setSettingId(id).setValue(value));
    return configuration;
  };
  const open = new MonitorPortOpenRequest()
    .setPort(new Port().setAddress('COM4').setProtocol('serial'))
    .setPortConfiguration(configure({ baudrate: '9600', bits: '8', parity: 'none', stop_bits: '1', dtr: 'on', rts: 'on' }));
  const observed = once(stream, 'data');
  const openRequest = write(new MonitorRequest().setOpenRequest(open));
  await assert.rejects(stream.sendUser('too early'), /Connect the current managed monitor/);
  const [[response]] = await Promise.all([observed, openRequest]);
  assert.equal(response.getSuccess(), true);
  assert.equal(requests.some(item => item.action === 'read'), false, 'Readable demand may arrive before open, but no poll can reach a pending companion session.');
  assert.deepEqual({ ...requests[0], sessionId: undefined }, { action: 'open', sessionId: undefined, port: 'COM4', baudRate: 9600 });

  await assert.rejects(stream.sendUser('probe\r\n'), /DEVICE_BUSY/);
  assert.equal(stream.destroyed, false);
  failSend = false;
  await stream.sendUser('probe\r\n');
  const sends = requests.filter(item => item.action === 'send');
  assert.equal(sends.length, 2, 'One refused action and one explicit retry. No automatic replay.');
  assert.equal(Buffer.from(sends[1].bytes, 'base64').toString(), 'probe\r\n');
  await write(new MonitorRequest().setUpdatedConfiguration(configure({ baudrate: '115200' })));
  assert.deepEqual(requests.filter(item => item.action === 'open').map(item => item.baudRate), [9600, 115200]);
  stream.resume();
  const ended = once(stream, 'end');
  await write(new MonitorRequest().setClose(true));
  await ended;
  assert.equal(requests.filter(item => item.action === 'close').length, 2);
});
