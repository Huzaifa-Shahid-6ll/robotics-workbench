import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, realpath } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const directory = resolve('artifacts/standalone/telemetry-fixtures');
await mkdir(directory, { recursive: true });
const bundle = await mkdtemp(join(directory, 'software-'));
const options = { bundle: true, platform: 'node', format: 'cjs', target: 'node24' };
await build({ ...options, entryPoints: ['apps/companion/src/telemetry-worker.ts'], outfile: join(bundle, 'telemetry-worker.cjs') });
await build({
  ...options,
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      export { seedTelemetry } from './apps/companion/test/seed-telemetry';
      export { ProjectService } from './apps/companion/src/project-service';
      export { HardwareService } from './apps/companion/src/hardware-service';
      export { TelemetryService } from './apps/companion/src/telemetry-service';
      export { isOperationReceipt } from './packages/contracts/src/index';
      export { RoboticsTelemetryBackend } from './standalone/host/robotics-telemetry-backend';
      export { isTelemetryIntent } from './standalone/host/robotics-telemetry-protocol';
    `,
  },
  plugins: [{ name: 'standalone-fixture', setup(api) {
    api.onResolve({ filter: /robotics-telemetry-protocol$/ }, () => ({ path: resolve('standalone/host/robotics-telemetry-protocol.ts') }));
    api.onResolve({ filter: /^@theia\/core$/ }, () => ({ path: 'theia', namespace: 'fixture' }));
    api.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const ConnectionHandler = Symbol(); export class JsonRpcConnectionHandler {}' }));
  } }],
  outfile: join(bundle, 'services.cjs'),
});
const { seedTelemetry, ProjectService, HardwareService, TelemetryService, isOperationReceipt, RoboticsTelemetryBackend, isTelemetryIntent } =
  require(join(bundle, 'services.cjs'));

async function fixture(t) {
  const root = await realpath(await mkdtemp(join(bundle, 'project-')));
  const data = await realpath(await mkdtemp(join(bundle, 'data-')));
  const ids = seedTelemetry(root, data);
  const calls = [];
  let opens = 0;
  let lostCaptureAck = false;
  let receive;
  let disconnect;
  const arduino = { discover: async () => [{ address: 'COM11', protocol: 'serial', label: 'Synthetic port',
    properties: { serialNumber: 'synthetic-port', vid: '1234', pid: '5678' }, matchingBoards: [] }] };
  const transport = { async open() {
    opens++;
    return {
      onData: listener => { receive = listener; return () => { receive = undefined; }; },
      onDisconnect: listener => { disconnect = listener; return () => { disconnect = undefined; }; },
      close: async () => {},
    };
  } };
  const start = () => {
    const project = new ProjectService(root, data);
    const hardware = new HardwareService(project, '', undefined, { arduino, transport, arduinoConfigPath: 'synthetic' });
    return { project, hardware, telemetry: new TelemetryService(project, hardware) };
  };
  let state = start();
  t.after(() => state.project.shutdown());
  const dispatch = {
    projectBinding: async () => ({ projectRoot: root, manifest: state.project.files.inspectManifest().manifest }),
    hardwareReceipt: value => {
      assert.ok(isOperationReceipt(value));
      return value;
    },
    async requestProject(method, params = {}, revision, requestId = randomUUID()) {
      calls.push(method);
      const request = { schemaVersion: 1, projectId: ids.projectId, requestId, method, params,
        ...(revision === undefined ? {} : { expectedProjectRevision: revision }) };
      const reply = method === 'operation.get' ? state.project.handle(request) : state.telemetry.supports(method) ?
        await state.telemetry.handle(request) : await state.hardware.handle(request);
      if (reply.error) throw new Error(reply.error.code + ': ' + reply.error.message);
      if (method === 'serial.capture' && lostCaptureAck) {
        lostCaptureAck = false;
        throw new Error('Injected lost capture acknowledgement');
      }
      return reply.result;
    },
  };
  const bridge = () => new RoboticsTelemetryBackend(dispatch);
  const view = () => {
    const backend = bridge();
    return async (action, params = {}, fields = {}) => {
      const reply = await backend.request({ schemaVersion: 1, action, params, sketchUri: pathToFileURL(join(root, 'TelemetryProbe')).href,
        projectId: ids.projectId, ...fields });
      if (reply.error) throw new Error(reply.error);
      assert.equal(reply.action, action);
      return reply.result;
    };
  };
  return {
    ids, root, calls, view, bridge, dispatch, opens: () => opens,
    wait: operationId => state.project.jobs.wait(operationId),
    bytes: input => receive(input), drop: () => disconnect(new Error('Injected disconnect')),
    loseAcknowledgement: () => { lostCaptureAck = true; },
    restart: async () => { await state.project.shutdown(); state = start(); },
  };
}

async function derive(f, request, recordingId) {
  const result = await request('derive', { projectRevision: 1, recordingId, profileId: f.ids.profileId });
  const operation = await f.wait(result.operationId);
  assert.equal(operation.status, 'succeeded', JSON.stringify(operation.error));
  const receipt = await request('operation', { operationId: result.operationId });
  assert.equal(receipt.derivationId, operation.result.derivationId);
  return receipt.derivationId;
}

test('capture shares the managed native handle and retains an explicit disconnect across service restart', async t => {
  const f = await fixture(t);
  let request = f.view();
  const [device] = await request('devices');
  const sessionId = randomUUID();
  await f.dispatch.requestProject('standalone.serial', { action: 'open', sessionId, port: device.port, baudRate: 9600 });
  const capture = { projectRevision: 1, deviceId: device.deviceId, observationId: device.observationId, baudRate: 9600, durationMs: 30000 };
  await assert.rejects(request('capture', { ...capture, observationId: randomUUID() }), /observation changed/);
  f.loseAcknowledgement();
  const result = await request('capture', capture);
  const active = (await request('snapshot')).recordings.find(recording => recording.completion === 'active');
  assert.ok(active);
  assert.equal(f.opens(), 1);
  assert.equal(f.calls.filter(method => method === 'serial.capture').length, 1);
  const first = Buffer.from('range:10 power:1\n');
  const second = Buffer.concat([Buffer.from('range:20 power:2\n'), Buffer.from([0xff, 0x0a])]);
  f.bytes(first);
  assert.match((await request('live', { recordingId: active.recordingId, profileId: f.ids.profileId })).text, /range:10/);
  request = f.view();
  f.bytes(second);
  assert.match((await request('live', { recordingId: active.recordingId, profileId: f.ids.profileId })).text, /range:20/);
  const native = await f.dispatch.requestProject('standalone.serial', { action: 'read', sessionId });
  assert.deepEqual(Buffer.from(native.bytes, 'base64'), Buffer.concat([first, second]));
  f.drop();
  assert.equal((await f.wait(result.operationId)).status, 'failed');
  const raw = await request('raw', { recordingId: active.recordingId });
  assert.deepEqual(Buffer.from(raw.bytesBase64, 'base64'), Buffer.concat([first, second]));
  assert.ok(raw.gaps.some(gap => gap.cause === 'disconnect' && gap.lostBytes === null));
  const derivationId = await derive(f, request, raw.recordingId);
  const args = { derivationId, channelId: 'range', start: 0, end: 30000 };
  const replay = await request('replay', args);
  assert.deepEqual(replay.samples.map(sample => sample.value), [10, 20]);
  assert.ok(replay.samples.every(sample => sample.raw.length));
  assert.ok(replay.issues.some(issue => issue.code === 'invalid-utf8'));
  assert.ok(replay.gaps.some(gap => gap.cause === 'disconnect'));
  await f.restart();
  request = f.view();
  assert.equal((await request('snapshot')).recordings.find(item => item.recordingId === raw.recordingId)?.completion, 'partial');
  assert.deepEqual(await request('raw', { recordingId: raw.recordingId }), raw);
  assert.deepEqual(await request('replay', args), replay);
  assert.equal(f.opens(), 1);
});

test('retained fixture replay is stable and incompatible run units prevent comparison metrics', async t => {
  const f = await fixture(t);
  const request = f.view();
  const raw = await request('raw', { recordingId: f.ids.recordingId });
  const derivationId = await derive(f, request, raw.recordingId);
  const range = await request('replay', { derivationId, channelId: 'range', start: 0, end: 10000 });
  const power = await request('replay', { derivationId, channelId: 'power', start: 0, end: 10000 });
  assert.equal(range.statistics[0].mean, 18);
  assert.equal(power.statistics[0].mean, 3);
  assert.equal(range.rawSha256, power.rawSha256);
  assert.deepEqual(await request('raw', { recordingId: raw.recordingId }), raw);
  const runs = [];
  for (const replay of [range, power]) {
    const { experimentId } = await request('createRun', { projectRevision: 1, recordingId: raw.recordingId,
      procedureId: f.ids.procedureId, setup: 'Generated software fixture with no physical device or instrument.' });
    const current = async () => (await request('snapshot')).runs.find(run => run.experimentId === experimentId);
    const base = async () => ({ projectRevision: 1, experimentId, expectedRevisionId: (await current()).revisionId });
    await request('transitionRun', { ...await base(), lifecycle: 'ready' });
    await request('transitionRun', { ...await base(), lifecycle: 'running' });
    await request('attachRun', { ...await base(), selection: replay.selection });
    await request('transitionRun', { ...await base(), lifecycle: 'completed' });
    assert.equal((await current()).outcome, 'not-evaluated');
    runs.push(experimentId);
  }
  const listed = (await request('snapshot')).runs;
  const revisionIds = runs.map(id => listed.find(run => run.experimentId === id).revisionId);
  await assert.rejects(request('compare', { experimentIds: runs, revisionIds: [randomUUID(), revisionIds[1]] }), /revisions changed/);
  const comparison = await request('compare', { experimentIds: runs, revisionIds });
  assert.equal(comparison.compatible, false);
  assert.ok(comparison.warnings.some(warning => /Channel meanings or known units differ/.test(warning)));
  assert.ok(comparison.differences.some(item => item.field === 'Firmware'));
  assert.deepEqual(comparison.metrics, []);
  assert.equal(f.opens(), 0);
  assert.equal(f.calls.some(method => method === 'experiment.judge' || method === 'standalone.serial'), false);
});

test('Test refuses arbitrary effect dispatch, wrong scope and stale revisions', async t => {
  const f = await fixture(t);
  const request = f.view();
  const scope = { schemaVersion: 1, projectId: f.ids.projectId, sketchUri: pathToFileURL(f.root).href };
  assert.equal(isTelemetryIntent({ ...scope, action: 'firmware.upload', params: {} }), false);
  assert.equal(isTelemetryIntent({ ...scope, action: 'compare', params: { experimentIds: [randomUUID()] } }), false);
  await assert.rejects(request('snapshot', {}, { projectId: randomUUID() }), /project changed/);
  await assert.rejects(request('snapshot', {}, { sketchUri: scope.sketchUri }), /outside the managed/);
  await assert.rejects(request('derive', { projectRevision: 2, recordingId: f.ids.recordingId, profileId: f.ids.profileId }), /revision changed/);
  assert.deepEqual(f.calls, []);
});

const browserChannel = process.env.RWB_TELEMETRY_BROWSER_CHANNEL;
test('the actual React panel pauses and unmounts independently of retained capture', { skip: !browserChannel }, async t => {
  const f = await fixture(t);
  const browser = await chromium.launch({ channel: browserChannel, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  page.setDefaultTimeout(12000);
  const issues = [];
  page.on('pageerror', error => issues.push(error.message));
  await page.setContent('<div id="test" class="rw-spike"></div>');
  await page.addStyleTag({ path: 'standalone/host/robotics-widget.css' });
  await page.addStyleTag({ path: 'standalone/host/robotics-telemetry.css' });
  const backend = f.bridge();
  await page.exposeFunction('fixtureDispatch', input => backend.request(input));
  const source = await build({
    bundle: true, write: false, platform: 'browser', format: 'iife', jsx: 'automatic',
    alias: { '@theia/core/shared/react': 'react' },
    stdin: { loader: 'tsx', resolveDir: process.cwd(), contents: `
      import { createRoot } from 'react-dom/client';
      import { RoboticsTelemetryPanel } from './standalone/host/robotics-telemetry-panel';
      let root;
      window.mountFixture = () => {
        root = createRoot(document.getElementById('test'));
        root.render(<RoboticsTelemetryPanel sketchUri={${JSON.stringify(pathToFileURL(join(f.root, 'TelemetryProbe')).href)}}
          service={{ request: value => window.fixtureDispatch(value) }} />);
      };
      window.closeFixture = () => root.unmount();
    ` },
    plugins: [{ name: 'staged-path', setup(api) {
      api.onResolve({ filter: /robotics-telemetry-protocol$/ }, () => ({ path: resolve('standalone/host/robotics-telemetry-protocol.ts') }));
    } }],
  });
  await page.addScriptTag({ content: source.outputFiles[0].text });
  await page.evaluate(() => window.mountFixture());
  await page.getByRole('button', { name: 'Discover identified devices' }).click();
  await page.getByRole('option', { name: /COM11/ }).waitFor({ state: 'attached' });
  await page.getByLabel('Device', { exact: true }).selectOption({ index: 1 });
  await page.getByLabel('Duration (seconds)').fill('120');
  await page.getByRole('button', { name: 'Start bounded capture' }).click();
  await page.getByRole('option', { name: /^active / }).waitFor({ state: 'attached' });
  await page.getByLabel('Recording', { exact: true }).selectOption({ index: 1 });
  await page.getByLabel('Parser', { exact: true }).selectOption(f.ids.profileId);
  const before = Buffer.from('range:23 power:1\n');
  const after = Buffer.from('range:24 power:2\n');
  f.bytes(before);
  await page.getByText('range:23 power:1', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Pause display' }).click();
  await page.getByText('Display paused. Capture remains active.').waitFor();
  f.bytes(after);
  await page.evaluate(() => window.closeFixture());
  const closedCalls = f.calls.length;
  await new Promise(resolve => setTimeout(resolve, 1500));
  assert.equal(f.calls.length, closedCalls);
  assert.equal(f.opens(), 1);
  await page.evaluate(() => window.mountFixture());
  await page.getByRole('option', { name: /^active / }).waitFor({ state: 'attached' });
  await page.getByLabel('Recording', { exact: true }).selectOption({ index: 1 });
  const recordingId = await page.getByLabel('Recording', { exact: true }).inputValue();
  await page.getByLabel('Parser', { exact: true }).selectOption(f.ids.profileId);
  await page.getByText(/range:23 power:1\s+range:24 power:2/).waitFor();
  await page.getByRole('button', { name: 'Stop capture', exact: true }).click();
  await page.getByRole('option', { name: /^partial / }).waitFor({ state: 'attached' });
  const raw = await f.view()('raw', { recordingId });
  assert.deepEqual(Buffer.from(raw.bytesBase64, 'base64'), Buffer.concat([before, after]));
  assert.deepEqual(issues, []);
});
