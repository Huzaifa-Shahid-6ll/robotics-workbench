import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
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

function fixture() {
  const module = { exports: {} };
  const locations = new Map([[root, root], [data, data]]);
  runInNewContext(code, {
    module,
    process: { env: {} },
    require(name) {
      if (name === 'node:fs') {
        return {
          realpathSync: path => locations.get(path),
          readFileSync: () => assert.fail('Retained recovery must not read the live manifest.'),
        };
      }
      if (name === '@theia/core/shared/inversify') return { injectable: () => value => value };
      if (name === '@theia/core' || name === '@theia/core/lib/node/backend-application' || name.startsWith('.')) return {};
      return require(name);
    },
  });
  const backend = new module.exports.RoboticsBackend();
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
