import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { build, transform } from 'esbuild';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../../', import.meta.url));
test('native status rejects malformed and unknown replies', async () => {
  const source = readFileSync(join(root, 'standalone/host/robotics-protocol.ts'), 'utf8');
  const { code } = await transform(source, { loader: 'ts', format: 'esm' });
  const { isRoboticsStatus } = await import('data:text/javascript,' + encodeURIComponent(code));
  const ready = { state: 'ready', pid: 42, runtimeVersion: 'v24.18.0' };
  const observed = { ...ready, mode: 'standalone-observation' };
  assert.equal(isRoboticsStatus(observed), true);
  assert.equal(isRoboticsStatus({ ...ready, mode: 'standalone-shared' }), true);
  const managedProject = { projectId: '40098c89-5398-41d5-9863-93534b2b82aa', rootUri: 'file:///G:/Managed%20Sketch' };
  assert.equal(isRoboticsStatus({ ...ready, mode: 'standalone-shared', managedProject }), true);
  assert.equal(isRoboticsStatus({ ...observed, managedProject }), false);
  assert.equal(isRoboticsStatus({ ...ready, mode: 'standalone-shared',
    managedProject: { ...managedProject, rootUri: 'file://remote/Sketch' } }), false);
  assert.equal(isRoboticsStatus(ready), false);
  assert.equal(isRoboticsStatus({ ...observed, mode: 'hardware' }), false);
  assert.equal(isRoboticsStatus({ ...observed, pid: '42' }), false);
  assert.equal(isRoboticsStatus({ state: 'error' }), false);
  assert.equal(isRoboticsStatus({ state: 'uploaded' }), false);
});

test('real IPC fences observation before admission, retains one owner, and preserves normal binding', { timeout: 45_000 }, async () => {
  const temp = realpathSync(tmpdir());
  const fixture = mkdtempSync(join(temp, 'rwb-standalone-companion-'));
  const bundle = join(fixture, 'companion-client.cjs');
  const companion = join(fixture, 'companion.cjs');
  const projectRoot = join(fixture, 'project');
  const dataRoot = join(fixture, 'data');
  const manifest = JSON.parse(readFileSync(join(root, 'examples/workbench.valid.json'), 'utf8'));
  const node24 = process.env.RWB_TEST_NODE24 ?? process.execPath;
  const common = { absWorkingDir: root, bundle: true, platform: 'node', format: 'cjs' };
  const clients = [];
  const original = process.env.USERPROFILE;
  try {
    await Promise.all([
      build({ ...common, entryPoints: ['apps/extension/src/companion-client.ts'], outfile: bundle, target: 'node20' }),
      build({ ...common, entryPoints: ['apps/companion/src/main.ts'], outfile: companion, target: 'node24' }),
    ]);
    mkdirSync(projectRoot);
    writeFileSync(join(projectRoot, 'workbench.json'), JSON.stringify(manifest));
    const { CompanionClient } = require(bundle);
    const logs = [];
    const log = line => logs.push(line);
    const binding = { projectRoot, dataRoot };
    process.env.USERPROFILE = fixture;
    const create = (...args) => {
      const client = new CompanionClient(...args);
      clients.push(client);
      return client;
    };
    const unbound = create(companion, node24, log, undefined, undefined, 'standalone-observation');
    const observer = create(companion, node24, log, undefined, binding, 'standalone-observation');
    const normal = create(companion, node24, log, undefined, binding);
    const missing = create(companion, join(fixture, 'missing.exe'), log);
    const request = (method, params) => ({ schemaVersion: 1, requestId: randomUUID(), projectId: manifest.projectId,
      expectedProjectRevision: manifest.projectRevision, method, params });
    const upload = request('firmware.upload', {
      buildId: randomUUID(), artifactId: randomUUID(), artifactSha256: 'a'.repeat(64), deviceId: randomUUID(),
      expectedDeviceObservationId: randomUUID(), fqbn: 'arduino:avr:uno', resumeMonitoring: false,
    });
    const started = unbound.start();
    assert.equal(unbound.start(), started);
    const ready = await started;
    assert.equal(ready.mode, 'standalone-observation');
    assert.match(ready.runtimeVersion, /^v24\./);
    assert.equal(ready.pid, unbound.pid);
    await assert.rejects(unbound.requestProject(upload), /No project is bound/);
    await assert.rejects(normal.start(), /disconnected|closed|IPC/i);
    assert.ok(logs.some(line => line.includes('DEVICE_BUSY')));
    assert.equal((await unbound.start()).pid, ready.pid);
    await unbound.stop();
    assert.equal(unbound.pid, undefined);

    // Intentionally provide a valid binding to exercise the child-side fence through real IPC.
    assert.equal((await observer.start()).mode, 'standalone-observation');
    const requests = [
      request('project.snapshot', {}), request('device.discover', {}), upload,
      request('serial.capture', { deviceId: randomUUID(), baudRate: 9600, durationMs: 1000 }),
      request('agent.start', { taskId: randomUUID(), clientTurnId: randomUUID(), providerId: 'codex',
        modelId: 'fixture', permissionProfileId: 'read-only', userText: 'Fixture only', sourceSnapshotId: null }),
    ];
    for (const effect of requests) await assert.rejects(observer.requestProject(effect), /^Error: UNAUTHORIZED_SCOPE:/);
    assert.equal(existsSync(dataRoot), false);
    await observer.stop();
    await assert.rejects(observer.requestProject(upload), /^Error: UNAUTHORIZED_SCOPE:/);
    assert.equal(existsSync(dataRoot), false);
    await observer.stop();

    assert.equal((await normal.start()).mode, undefined);
    const snapshot = await normal.requestProject(request('project.snapshot', {}));
    assert.equal(snapshot.manifest.projectId, manifest.projectId);
    await assert.rejects(normal.requestProject(request('operation.get', { requestId: upload.requestId })), /^Error: NOT_FOUND:/);
    await assert.rejects(normal.requestProject(request('standalone.serial', { action: 'open', sessionId: randomUUID(), port: 'COM4', baudRate: 9600 })), /^Error: UNAUTHORIZED_SCOPE:/);
    await normal.stop();

    const partial = create(companion, node24, log, undefined, binding, 'standalone-shared');
    await assert.rejects(partial.start(), /disconnected|closed|IPC/i);
    assert.ok(logs.some(line => line.includes('requires trusted local')));
    const config = join(fixture, 'arduino-cli.yaml');
    writeFileSync(config, 'directories: {}\n');
    const managed = { ...binding, arduinoPath: process.execPath, arduinoConfigPath: config };
    const shared = create(companion, node24, log, undefined, managed, 'standalone-shared');
    assert.equal((await shared.start()).mode, 'standalone-shared');
    assert.equal((await shared.requestProject(request('project.snapshot', {}))).manifest.projectId, manifest.projectId);
    const otherProfile = join(fixture, 'second-profile');
    mkdirSync(otherProfile);
    process.env.USERPROFILE = otherProfile;
    const competing = create(companion, node24, log, undefined, managed, 'standalone-shared');
    await assert.rejects(competing.start(), /disconnected|closed|IPC/i);
    assert.ok(logs.filter(line => line.includes('DEVICE_BUSY')).length >= 2);
    await assert.rejects(shared.requestProject({ ...request('project.snapshot', {}), projectId: randomUUID() }), /^Error: UNAUTHORIZED_SCOPE:/);
    await shared.stop();
    assert.equal((await competing.start()).mode, 'standalone-shared');
    await assert.rejects(competing.requestProject(request('operation.get', { requestId: upload.requestId })), /^Error: NOT_FOUND:/);
    await competing.stop();
    await assert.rejects(missing.start(), /ENOENT/);
  } finally {
    await Promise.allSettled(clients.map(client => client.stop()));
    if (original === undefined) delete process.env.USERPROFILE;
    else process.env.USERPROFILE = original;
    const owned = realpathSync(fixture);
    assert.equal(dirname(owned), temp);
    assert.equal(owned, fixture);
    rmSync(owned, { recursive: true, force: true });
  }
});
