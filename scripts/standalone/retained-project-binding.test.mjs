import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { transform } from 'esbuild';

const source = await readFile(new URL('../../standalone/host/robotics-backend.ts', import.meta.url), 'utf8');
const { code } = await transform(source, {
  loader: 'ts', format: 'cjs', tsconfigRaw: { compilerOptions: { experimentalDecorators: true } },
});
const require = createRequire(import.meta.url);
const root = 'C:\\workbench-project';
const data = 'C:\\workbench-data';
const projectId = 'd0d96a30-7ae6-4d26-beb8-d921c75f49ab';
const requestId = '5aeab872-5177-4ddc-a4b2-56b515d25bc6';

function loadBackend(env, modules) {
  const module = { exports: {} };
  runInNewContext(code, {
    module,
    console,
    process: { env },
    require(name) {
      if (Object.hasOwn(modules, name)) return modules[name];
      if (name === '@theia/core/shared/inversify') return { injectable: () => value => value };
      if (name === '@theia/core' || name === '@theia/core/lib/node/backend-application' || name.startsWith('.')) return {};
      return require(name);
    },
  });
  return new module.exports.RoboticsBackend();
}

function fixture() {
  const locations = new Map([[root, root], [data, data]]);
  const backend = loadBackend({}, {
    'node:fs': {
      realpathSync: path => locations.get(path),
      readFileSync: () => assert.fail('Retained recovery must not read the live manifest.'),
    },
  });
  backend.connect = () => assert.fail('Retained recovery must not auto-connect.');
  backend.current = { state: 'ready' };
  backend.binding = { projectRoot: root, dataRoot: data, projectId };
  const requests = [];
  backend.companion = { requestProject: async request => requests.push(JSON.parse(JSON.stringify(request))) };
  return { backend, locations, requests };
}

test('retained recovery uses the current ready binding and does not read a corrupt live manifest', async () => {
  const { backend, requests } = fixture();
  const binding = backend.recoveryBinding();
  await backend.requestRecovery(binding, 'recovery.inspect', {}, undefined, requestId);
  assert.deepEqual(requests, [{ schemaVersion: 1, requestId, projectId, method: 'recovery.inspect', params: {} }]);
});

test('retained recovery refuses another project, an unrelated effect, and scope changes', () => {
  const { backend, locations, requests } = fixture();
  const binding = backend.recoveryBinding();
  assert.throws(() => backend.requestRecovery({ ...binding, projectId: 'a-different-project' }, 'recovery.inspect', {}), /outside the bound/);
  assert.throws(() => backend.requestRecovery(binding, 'device.upload', {}), /outside the bound/);
  backend.companion = { ...backend.companion };
  assert.throws(() => backend.requestRecovery(binding, 'diagnostics.export', {}), /outside the bound/);
  locations.set(data, 'C:\\other-data');
  assert.throws(() => backend.recoveryBinding(), /data path changed/);
  backend.current = { state: 'idle' };
  assert.equal(backend.recoveryBinding(), undefined);
  assert.equal(requests.length, 0);
});

test('managed startup binds a new data directory before a lazy companion handshake', { skip: process.platform !== 'win32' }, async t => {
  const folder = fs.mkdtempSync(join(tmpdir(), 'rwb-fresh-recovery-binding-'));
  const projectRoot = join(folder, 'sketch');
  const dataRoot = join(folder, 'app-data');
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  fs.mkdirSync(projectRoot);
  fs.writeFileSync(join(projectRoot, 'workbench.json'), JSON.stringify({ projectId }));
  assert.equal(fs.existsSync(dataRoot), false);
  class LazyCompanion {
    constructor(_server, _node, _logger, _onExit, project) {
      assert.equal(project.dataRoot, fs.realpathSync(dataRoot));
    }
    async start() {
      // The real companion can return ready before it opens the project store.
      return { state: 'ready', mode: 'standalone-shared', pid: 1, runtimeVersion: '24.18.0' };
    }
    async stop() {}
  }
  const backend = loadBackend({
    RWB_SPIKE_ENABLED: '1',
    RWB_SPIKE_PROJECT_ROOT: projectRoot,
    RWB_SPIKE_DATA_ROOT: dataRoot,
    RWB_SPIKE_CLIENT: join(folder, 'companion-client.cjs'),
    RWB_SPIKE_COMPANION: join(folder, 'companion.js'),
    RWB_SPIKE_NODE: process.execPath,
    RWB_SPIKE_ARDUINO_PATH: join(folder, 'arduino-cli.exe'),
    RWB_SPIKE_ARDUINO_CONFIG: join(folder, 'arduino-cli.yaml'),
  }, {
    'node:module': {
      createRequire: () => () => ({ CompanionClient: LazyCompanion, isManifest: () => true }),
    },
  });
  assert.equal((await backend.connect()).state, 'ready');
  assert.equal(backend.recoveryBinding().dataRoot, fs.realpathSync(dataRoot));
});
