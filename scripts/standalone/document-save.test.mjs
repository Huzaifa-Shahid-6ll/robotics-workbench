import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { transform } from 'esbuild';

const source = await readFile(new URL('../../standalone/host/robotics-document-save.ts', import.meta.url), 'utf8');
const { code } = await transform(source, {
  loader: 'ts', format: 'cjs', tsconfigRaw: { compilerOptions: { experimentalDecorators: true } },
});
const module = { exports: {} };
const outOfSync = ({ message }) => new Error(message);
const modules = {
  '@theia/core/lib/browser/messaging/service-connection-provider': { RemoteConnectionProvider: Symbol() },
  '@theia/core/lib/common/message-service': { MessageService: Symbol() },
  '@theia/core/lib/common/resource': { ResourceError: { OutOfSync: outOfSync } },
  '@theia/core/shared/inversify': { inject: () => () => {}, injectable: () => target => target },
  '@theia/filesystem/lib/browser/file-service': { FileService: Symbol() },
  '../common/robotics-document-protocol': { reviewLimit: 1024 * 1024 },
};
runInNewContext(code, {
  module, TextEncoder, TextDecoder,
  require: path => { assert.ok(path in modules, path); return modules[path]; },
});
const { RoboticsDocumentSave } = module.exports;
const snapshot = text => ({ text, bytes: new TextEncoder().encode(text), bom: false });
const uri = { toString: () => 'file:///sketch/Sketch.ino' };
const setup = () => {
  const guard = new RoboticsDocumentSave();
  const model = { uri: uri.toString(), version: 1, text: 'draft1', getText() { return this.text; } };
  const state = { disk: snapshot('start1'), writes: 0, isCurrent: true };
  guard.messages = { warn() {} };
  guard.read = async () => state.disk;
  guard.track(model, state.disk, () => state.isCurrent);
  guard.connection = { createProxy: () => ({
    async commit({ base, content, bom }) {
      assert.equal(state.disk.text, base);
      state.writes++;
      state.disk = bom
        ? { text: content, bytes: new TextEncoder().encode('\uFEFF' + content), bom }
        : snapshot(content);
      return 'saved';
    },
  }) };
  const save = (content, encoding = 'utf8', target = uri) => guard.write(
    target, content, encoding, () => assert.fail('Reviewed saves must go through the commit RPC.'), async () => {},
  );
  return { guard, model, state, save };
};

test('guarded saves advance the baseline only after exact readback', async () => {
  const { guard, model, state, save } = setup();
  await save(model.text);
  model.text = 'draft2';
  model.version++;
  await save(model.text);
  assert.equal(state.disk.text, 'draft2');
  assert.equal(state.writes, 2);
});

test('same-size external changes and edits during the save check retain both versions', async () => {
  const { guard, model, state, save } = setup();
  state.disk = snapshot('other1');
  await assert.rejects(save(model.text), /save stopped/);
  assert.equal(state.disk.text, 'other1');
  state.disk = snapshot('start1');
  guard.read = async () => { model.text = 'draft2'; model.version++; return state.disk; };
  await assert.rejects(save('draft1'), /save stopped/);
  assert.equal(state.writes, 0);
  assert.equal(model.text, 'draft2');
});

test('a different post-save readback leaves the draft available for reconciliation', async () => {
  const { guard, model, state, save } = setup();
  guard.commit = { async commit() {
    state.disk = snapshot('other2');
    return 'saved';
  } };
  await assert.rejects(save(model.text), /save stopped/);
  assert.equal(state.disk.text, 'other2');
  assert.equal(model.text, 'draft1');
});

test('the save boundary rejects a case alias and preserves an existing UTF-8 BOM and CRLF', async () => {
  const { guard, model, state, save } = setup();
  const bom = text => ({ text, bytes: new TextEncoder().encode('\uFEFF' + text), bom: true });
  state.disk = bom('start1\r\n');
  model.text = 'draft1\r\n';
  guard.track(model, state.disk, () => true);
  const alias = { toString: () => 'file:///sketch/sketch.ino' };
  await assert.rejects(save(model.text, 'utf8bom', alias), /save stopped/);
  await save(model.text, 'utf8bom');
  assert.equal(state.writes, 1);
  assert.deepEqual(state.disk.bytes, bom('draft1\r\n').bytes);
});

test('a workspace change during validation blocks the guarded commit', async () => {
  const { guard, model, state, save } = setup();
  guard.read = async () => { state.isCurrent = false; return state.disk; };
  await assert.rejects(save(model.text), /save stopped/);
  assert.equal(state.writes, 0);
  assert.equal(state.disk.text, 'start1');
});
