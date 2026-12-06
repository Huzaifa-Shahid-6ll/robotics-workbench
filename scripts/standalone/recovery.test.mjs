import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileFunction } from 'node:vm';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../../', import.meta.url));
const filename = fileURLToPath(import.meta.url);
const { outputFiles } = await build({
  absWorkingDir: root, bundle: true, platform: 'node', format: 'cjs', write: false,
  stdin: { resolveDir: root, loader: 'ts', contents: [
    "export * from './standalone/host/robotics-recovery-backend';",
    "export * from './standalone/host/robotics-recovery-protocol';",
    "export * from './standalone/host/robotics-setup';",
    "export { isRecoverySnapshot, isOperationReceipt, isDiagnosticPreview, isDiagnosticExportResult } from './packages/contracts/src/index';",
    "export { ProjectService } from './apps/companion/src/project-service';",
    "export { RecoveryService } from './apps/companion/src/recovery-service';",
    "export { DiagnosticsService } from './apps/companion/src/diagnostics-service';",
    "export { HardwareService } from './apps/companion/src/hardware-service';",
    "export { FakeSerialTransport } from './packages/test-fixtures/devices/fake-serial';",
  ].join('\n') },
  plugins: [{
    name: 'standalone-and-local-workspace',
    setup(builder) {
      builder.onResolve({ filter: /^\.\.\/common\/robotics-recovery-protocol$/ }, () =>
        ({ path: join(root, 'standalone/host/robotics-recovery-protocol.ts') }));
      builder.onResolve({ filter: /^@robotics-workbench\/[a-z]+$/ }, ({ path }) => {
        const name = path.split('/')[1];
        const pkg = ['packages', 'packages/adapters', 'apps'].map(base => join(root, base, name, 'src/index.ts')).find(existsSync);
        return pkg ? { path: pkg } : undefined;
      });
    },
  }],
});
const module = { exports: {} };
compileFunction(outputFiles[0].text, ['module', 'exports', 'require', '__dirname', '__filename'], { filename })(
  module, module.exports, createRequire(import.meta.url), dirname(filename), filename,
);
const api = module.exports;
const contracts = { isRecoverySnapshot: api.isRecoverySnapshot, isOperationReceipt: api.isOperationReceipt,
  isDiagnosticPreview: api.isDiagnosticPreview, isDiagnosticExportResult: api.isDiagnosticExportResult };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const now = '2026-12-06T07:00:00.000Z';
const ready = { state: 'ready', pid: 1, runtimeVersion: '24.18.0', mode: 'standalone-shared' };

// The real SQLite services use an isolated temporary project, a synthetic Arduino inventory and no serial connection.
async function fixture(t) {
  const temporary = realpathSync(tmpdir()), directory = realpathSync(mkdtempSync(join(temporary, 'rwb-s13-')));
  const projectRoot = join(directory, 'Project Ω'), dataRoot = join(directory, 'Data'), manifestPath = join(projectRoot, 'workbench.json');
  mkdirSync(join(projectRoot, 'RangeSensor'), { recursive: true });
  const manifest = { ...JSON.parse(readFileSync(join(root, 'examples/workbench.valid.json'), 'utf8')), projectId: randomUUID() };
  writeFileSync(manifestPath, JSON.stringify(manifest));
  writeFileSync(join(projectRoot, 'RangeSensor', 'RangeSensor.ino'), '// PRIVATE_SOURCE_CANARY\nvoid setup() {}\nvoid loop() {}\n');
  let project, hardware, transport, instance, connected = ready, connects = 0, discoveries = 0, port = 'COM41';
  let failure;
  const calls = [];
  function start() {
    instance = {};
    project = new api.ProjectService(projectRoot, dataRoot);
    transport = new api.FakeSerialTransport();
    hardware = new api.HardwareService(project, process.execPath, undefined, {
      transport,
      arduino: {
        async inspect() {
          return { schemaVersion: 1, executablePath: process.execPath, version: '1.5.1', checkedAt: now,
            cores: [{ id: 'arduino:avr', version: '1.8.8' }],
            libraries: [{ label: 'PRIVATE_LIBRARIES_CANARY' }],
            capabilities: { compileJson: true, exactFileUpload: true, supportedUploadFqbns: ['arduino:avr:uno'] } };
        },
        async discover() {
          discoveries++;
          return port ? [{ address: port, protocol: 'serial', label: 'Fixture', matchingBoards: [],
            properties: { serialNumber: 'synthetic-device', vid: '2341', pid: '0043' } }] : [];
        },
        async compile() { assert.fail('Recovery must not compile.'); },
        async upload() { assert.fail('Recovery must not upload.'); },
      },
    });
  }
  start();
  t.after(async () => {
    try { await project.shutdown(); }
    finally { assert.equal(dirname(realpathSync(directory)), temporary); rmSync(directory, { recursive: true, force: true }); }
  });
  const binding = () => ({ projectId: project.projectId, projectRoot, dataRoot, instance });
  const host = {
    status: async () => connected,
    async connect() { connects++; connected = ready; return connected; },
    binding: async () => binding(),
    contracts,
    async requestProject(expected, method, params, expectedProjectRevision) {
      assert.deepEqual(expected, binding());
      calls.push({ method, params, expectedProjectRevision });
      const request = { schemaVersion: 1, projectId: project.projectId, requestId: randomUUID(), method, params,
        ...(expectedProjectRevision === undefined ? {} : { expectedProjectRevision }) };
      if (failure?.method === method && !failure.afterResult) throw failure.error;
      let response;
      switch (method) {
        case 'recovery.inspect': response = new api.RecoveryService(project).handle(request); break;
        case 'operation.get': response = project.handle(request); break;
        case 'diagnostics.preview':
        case 'diagnostics.export': response = new api.DiagnosticsService(project, { appVersion: '0.1.0' }).handle(request); break;
        case 'toolchain.inspect':
        case 'device.discover':
        case 'device.reconcile': response = await hardware.handle(request); break;
        default: assert.fail('Unexpected recovery route: ' + method);
      }
      if (response.error) throw new Error(response.error.code + ': ' + response.error.message);
      if (failure?.method === method && failure.afterResult) throw failure.error;
      return response.result;
    },
  };
  const recovery = new api.RoboticsRecoveryBackend(host);
  const call = (action, params = {}) => recovery.request({ schemaVersion: 1, action,
    ...(['setup', 'reconnect'].includes(action) ? {} : { projectId: manifest.projectId }), ...params });
  function seedOperation(kind, deviceId) {
    const operationId = randomUUID();
    project.store.createOperation({ schemaVersion: 1, operationId, requestId: randomUUID(), projectId: project.projectId,
      kind, status: 'queued', expectedProjectRevision: 1, createdAt: now, tool: { name: 'synthetic', version: '1.0' }, artifacts: [],
      ...(kind === 'upload' ? { deviceId, sourceSnapshotId: randomUUID() } : {}) }, { synthetic: true });
    project.store.transitionOperation(project.projectId, operationId, 'running');
    return operationId;
  }
  return { directory, projectRoot, manifestPath, manifest, host, call, calls, seedOperation,
    get project() { return project; }, get transport() { return transport; },
    get discoveries() { return discoveries; }, get connects() { return connects; },
    async observe() { return (await hardware.discover())[0].observation; },
    async restart() { await project.shutdown(); start(); },
    disconnect() { connected = { state: 'disconnected' }; },
    moveDevice(newPort) { port = newPort; },
    fail(method, code, afterResult = false) { failure = { method, afterResult, error: new Error(code + ': PRIVATE_FAILURE_CANARY') }; },
  };
}

test('setup separates configured paths, installed files, verified Arduino capabilities and unverified provider auth', async t => {
  const f = await fixture(t);
  const setup = api.inspectSetup(ready, f.project.projectId, {
    RWB_SPIKE_NODE: process.execPath,
    RWB_SPIKE_CODEX_PATH: process.execPath,
    RWB_SPIKE_OPENCODE_PATH: join(f.directory, 'missing.exe'),
    RWB_SPIKE_KICAD_PATH: 'invalid path',
  });
  const tool = id => setup.tools.find(row => row.id === id);
  assert.equal(tool('companion').version, '24.18.0');
  assert.equal(tool('codex').executablePath, process.execPath);
  assert.equal(tool('codex').state, 'present');
  assert.equal(tool('codex').version, null);
  assert.equal(tool('codex').authentication, 'unverified');
  assert.equal(tool('opencode').state, 'missing');
  assert.equal(tool('kicad-cli').state, 'failed');
  assert.equal(tool('cad-python').state, 'not-configured');
  assert.equal((await f.call('setup')).setup.projectId, f.project.projectId);
  assert.deepEqual(f.calls, []);
  const result = await f.call('check-toolchain');
  assert.equal(result.kind, 'toolchain', JSON.stringify(result));
  assert.deepEqual(result.toolchain.cores, [{ id: 'arduino:avr', version: '1.8.8' }]);
  assert.deepEqual(result.toolchain.supportedUploadFqbns, ['arduino:avr:uno']);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_LIBRARIES_CANARY/);
  assert.equal(f.discoveries, 0);
  assert.equal(f.connects, 0);
});

test('restart and manifest conflict retain exact unknown receipt and never reopen serial or replay actions', async t => {
  const f = await fixture(t);
  const device = await f.observe();
  const operationId = f.seedOperation('upload', device.deviceId);
  await f.restart();
  const retained = f.project.store.getOperation(f.project.projectId, operationId);
  assert.equal(retained.status, 'outcome-unknown');
  writeFileSync(f.manifestPath, '{corrupt fixture');
  f.disconnect();
  assert.equal((await f.call('setup')).setup.companion, 'disconnected');
  assert.equal((await f.call('history')).error.next, 'reconnect-companion');
  assert.equal(f.connects, 0);
  assert.equal((await f.call('reconnect')).setup.projectId, f.project.projectId);
  const history = (await f.call('history')).history;
  assert.match(history.notice, /manifest needs repair or reconciliation/);
  assert.equal(history.operations[0].operationId, operationId);
  assert.equal(history.operations[0].status, 'outcome-unknown');
  const detail = (await f.call('receipt', { operationId })).receipt;
  assert.equal(detail.deviceId, device.deviceId);
  assert.equal(detail.sourceSnapshotId, retained.sourceSnapshotId);
  assert.equal(detail.firmwareArtifactSha256, null);
  assert.equal(f.discoveries, 1);
  assert.equal(f.transport.connections.length, 0);
  assert.deepEqual(f.project.store.listOperations(f.project.projectId), [retained]);
  assert.deepEqual(f.calls.map(item => item.method), ['recovery.inspect', 'operation.get']);
});

test('acknowledgement requires exact fresh target and one confirmation and leaves firmware and receipt unknown', async t => {
  const f = await fixture(t), original = await f.observe();
  const operationId = f.seedOperation('upload', original.deviceId);
  await f.restart();
  const receipt = f.project.store.getOperation(f.project.projectId, operationId);
  const prepare = () => f.call('prepare-acknowledgement', { operationId });
  const confirm = (token, confirmed = true) => f.call('acknowledge', { token, confirmed, note: 'Synthetic operator observation.' });
  const first = await prepare();
  assert.equal(first.kind, 'acknowledgement-review', JSON.stringify(first));
  assert.equal(first.device.deviceId, original.deviceId);
  assert.equal(first.receipt.status, 'outcome-unknown');
  assert.equal((await confirm(first.token, false)).error.code, 'INVALID_REQUEST');
  f.moveDevice(null);
  assert.equal((await confirm(first.token)).error.code, 'TARGET_AMBIGUOUS');
  assert.equal((await confirm(first.token)).error.code, 'REVIEW_EXPIRED');
  assert.equal(f.calls.some(item => item.method === 'device.reconcile'), false);
  f.moveDevice('COM71');
  const review = await prepare();
  assert.equal(review.device.transportPath, 'COM71');
  assert.notEqual(review.device.observationId, first.device.observationId);
  const results = await Promise.all([confirm(review.token), confirm(review.token)]);
  assert.deepEqual(results.map(result => result.kind).sort(), ['acknowledged', 'error']);
  assert.deepEqual(results.find(result => result.kind === 'acknowledged').result, {
    operationId, deviceId: original.deviceId, observationId: review.device.observationId, acknowledged: true, firmwareState: 'unknown',
  });
  const effects = f.calls.filter(item => item.method === 'device.reconcile');
  assert.equal(effects.length, 1);
  assert.equal(effects[0].expectedProjectRevision, 1);
  assert.equal(f.transport.connections.length, 0);
  assert.deepEqual(f.project.store.listOperations(f.project.projectId), [receipt]);
});

test('diagnostics save the exact selected redacted preview and refuse stale, cross-project or replayed confirmation', async t => {
  const f = await fixture(t);
  f.project.store.putRecord('sessions', randomUUID(), f.project.projectId, { prompt: 'PRIVATE_PROVIDER_CANARY' });
  f.project.store.appendEvent(f.project.projectId, 1, 'PRIVATE_EVENT_CANARY', { text: 'PRIVATE_LOG_CANARY' });
  const destination = join(f.directory, 'Diagnostics Ω.json');
  const exportReport = (token, changes = {}) => f.call('diagnostics-export', { token, confirmed: true, destination, ...changes });
  const pending = await f.call('diagnostics-preview');
  assert.equal(pending.kind, 'diagnostics-preview', JSON.stringify(pending));
  assert.doesNotMatch(pending.preview.text, /PRIVATE_|Project Ω/);
  assert.equal(hash(pending.preview.text), pending.preview.bundleSha256);
  assert.equal((await exportReport(pending.token, { projectId: randomUUID() })).error.code, 'UNAUTHORIZED_SCOPE');
  assert.equal((await exportReport(pending.token, { destination: 'relative.json' })).error.code, 'UNAUTHORIZED_SCOPE');
  assert.equal((await exportReport(pending.token, { confirmed: false })).error.code, 'INVALID_REQUEST');
  assert.equal(f.calls.filter(item => item.method === 'diagnostics.export').length, 0);
  writeFileSync(f.manifestPath, JSON.stringify({ ...f.manifest, projectRevision: 2 }));
  assert.equal((await exportReport(pending.token)).error.code, 'REVISION_CONFLICT');
  assert.equal(existsSync(destination), false);
  assert.equal((await exportReport(pending.token)).error.code, 'REVIEW_EXPIRED');
  const current = await f.call('diagnostics-preview');
  f.project.store.appendEvent(f.project.projectId, 2, 'build.failed', { text: 'PRIVATE_LATER_EVENT' });
  const saved = await exportReport(current.token);
  assert.equal(saved.kind, 'diagnostics-exported', JSON.stringify(saved));
  assert.equal(saved.result.bundleSha256, current.preview.bundleSha256);
  assert.equal(readFileSync(destination, 'utf8'), current.preview.text);
  assert.equal((await exportReport(current.token)).error.code, 'REVIEW_EXPIRED');
  assert.deepEqual(f.calls.filter(item => item.method === 'diagnostics.export').map(item => item.expectedProjectRevision), [1, 2]);
});

test('faults expose specific actions and ambiguous publication is never repeated', async t => {
  const f = await fixture(t);
  for (const [code, next] of [['DEVICE_BUSY', 'inspect-port-ownership'], ['TOOL_UNAVAILABLE', 'inspect-worker-setup'],
    ['DOCUMENT_DEPENDENCY_MISSING', 'inspect-worker-setup'], ['ENOSPC', 'inspect-local-storage'],
    ['REVISION_CONFLICT', 'review-conflict'], ['SERVICE_RESTARTED', 'review-history']]) {
    f.fail('toolchain.inspect', code);
    const reply = await f.call('check-toolchain');
    assert.equal(reply.error.code, code);
    assert.equal(reply.error.next, next);
    assert.doesNotMatch(reply.error.message, /PRIVATE_FAILURE_CANARY/);
  }
  const preview = await f.call('diagnostics-preview');
  f.fail('diagnostics.export', 'TIMEOUT', true);
  const confirmation = { token: preview.token, confirmed: true, destination: join(f.directory, 'lost.json') };
  assert.equal((await f.call('diagnostics-export', confirmation)).error.code, 'OUTCOME_UNKNOWN');
  assert.equal(readFileSync(confirmation.destination, 'utf8'), preview.preview.text);
  writeFileSync(confirmation.destination, 'later user changes');
  assert.equal((await f.call('diagnostics-export', confirmation)).error.code, 'REVIEW_EXPIRED');
  assert.equal(readFileSync(confirmation.destination, 'utf8'), 'later user changes');
  assert.equal(f.calls.filter(item => item.method === 'diagnostics.export').length, 1);
  assert.equal(f.discoveries, 0);
});

test('requests reject extra authority and new companion bindings invalidate outstanding review', async t => {
  const f = await fixture(t);
  assert.equal(api.isRecoveryRequest({ schemaVersion: 1, action: 'firmware.upload', projectId: f.project.projectId }), false);
  assert.equal((await f.call('history', { method: 'device.discover' })).error.code, 'INVALID_REQUEST');
  assert.equal((await f.call('diagnostics-preview', { includeCredentials: true })).error.code, 'INVALID_REQUEST');
  const preview = await f.call('diagnostics-preview');
  await f.restart();
  assert.equal((await f.call('diagnostics-export', { token: preview.token, confirmed: true,
    destination: join(f.directory, 'cross-instance.json') })).error.code, 'REVIEW_EXPIRED');
  assert.deepEqual(f.calls.map(item => item.method), ['diagnostics.preview']);
});
