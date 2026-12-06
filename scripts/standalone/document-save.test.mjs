import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { posix } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { transform } from 'esbuild';

const source = await readFile(new URL('../../standalone/host/robotics-document-save.ts', import.meta.url), 'utf8');
const { code } = await transform(source, {
  loader: 'ts', format: 'cjs', tsconfigRaw: { compilerOptions: { experimentalDecorators: true } },
});
const module = { exports: {} };
const outOfSync = ({ message }) => new Error(message);
class FixtureUri {
  constructor(value) {
    this.value = value;
    const parsed = new URL(value);
    this.scheme = parsed.protocol.slice(0, -1);
    this.authority = parsed.host;
    this.query = parsed.search;
    this.fragment = parsed.hash;
    const rawPath = /^file:\/\/[^/]*(\/[^?#]*)/.exec(value)?.[1] ?? parsed.pathname;
    const path = decodeURIComponent(rawPath);
    this.path = { base: posix.basename(path), toString: () => path };
    if (this.scheme === 'file') {
      this.parent = { toString: () => 'file://' + posix.dirname(parsed.pathname) };
    }
  }
  normalizePath() {
    return { path: { toString: () => posix.normalize(this.path.toString()) } };
  }
  toString() { return this.value; }
}
const modules = {
  '@theia/core/lib/browser/messaging/service-connection-provider': { RemoteConnectionProvider: Symbol() },
  '@theia/core/lib/common/message-service': { MessageService: Symbol() },
  '@theia/core/lib/common/resource': { ResourceError: { OutOfSync: outOfSync } },
  '@theia/core/lib/common/uri': { default: FixtureUri, __esModule: true },
  '@theia/core/shared/inversify': { inject: () => () => {}, injectable: () => target => target, postConstruct: () => () => {} },
  '@theia/filesystem/lib/browser/file-service': { FileService: Symbol() },
  '../common/robotics-document-protocol': { reviewLimit: 1024 * 1024 },
};
runInNewContext(code, {
  module, TextEncoder, TextDecoder,
  require: path => { assert.ok(path in modules, path); return modules[path]; },
});
const { RoboticsDocumentSave } = module.exports;
const snapshot = text => ({ text, bytes: new TextEncoder().encode(text), bom: false });
const uri = new FixtureUri('file:///c:/sketch/Sketch.ino');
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

test('the save boundary fences path aliases and preserves an existing UTF-8 BOM and CRLF', async () => {
  const { guard, model, state, save } = setup();
  const bom = text => ({ text, bytes: new TextEncoder().encode('\uFEFF' + text), bom: true });
  state.disk = bom('start1\r\n');
  model.text = 'draft1\r\n';
  guard.track(model, state.disk, () => true);
  for (const value of ['file:///C:/sketch/sketch.ino', 'file:///c:/sketch/%53ketch.ino#selection',
    'file:///c:/sketch/../sketch/Sketch.ino?view=alternate']) {
    const alias = new FixtureUri(value);
    assert.equal(guard.get(alias), true);
    await assert.rejects(save(model.text, 'utf8bom', alias), /Close the URI alias/);
    assert.deepEqual(state.disk.bytes, bom('start1\r\n').bytes);
  }
  await save(model.text, 'utf8bom');
  assert.equal(state.writes, 1);
  assert.deepEqual(state.disk.bytes, bom('draft1\r\n').bytes);
});

class MonacoEditor {
  documents = new Set([uri]);
  constructor(document) { this.document = document; }
}
class Emitter {
  listeners = [];
  event = listener => this.listeners.push(listener);
  fire() { for (const listener of this.listeners) listener(); }
}
class ConfirmDialog {
  open() { return confirmRevert(); }
}
let confirmRevert;
Object.assign(modules, {
  '@theia/core/lib/browser/dialogs': { ConfirmDialog },
  '@theia/core/lib/common/event': { Emitter },
  '@theia/editor/lib/browser/editor-manager': { EditorManager: Symbol() },
  '@theia/monaco/lib/browser/monaco-editor': { MonacoEditor },
  '@theia/monaco/lib/browser/monaco-text-model-service': { MonacoTextModelService: Symbol() },
  '@theia/workspace/lib/browser/diff-service': { DiffService: Symbol() },
  '@theia/workspace/lib/browser/workspace-service': { WorkspaceService: Symbol() },
  './sketches-service-client-impl': { CurrentSketch: { isValid: Boolean }, SketchesServiceClientImpl: Symbol() },
  './robotics-document-save': module.exports,
});
const controllerModule = { exports: {} };
const controllerSource = await readFile(new URL('../../standalone/host/robotics-documents.ts', import.meta.url), 'utf8');
const controller = await transform(controllerSource, {
  loader: 'ts', format: 'cjs', tsconfigRaw: { compilerOptions: { experimentalDecorators: true } },
});
runInNewContext(controller.code, {
  module: controllerModule, crypto, TextEncoder,
  require: path => { assert.ok(path in modules, path); return modules[path]; },
});
const { RoboticsDocuments } = controllerModule.exports;

function reviewFixture() {
  const { guard, model, state, save } = setup();
  const documents = new RoboticsDocuments();
  const changed = new Emitter();
  const locationChanged = new Emitter();
  const original = { resource: uri.parent };
  const replacement = { resource: new FixtureUri('file:///c:/other') };
  const base = snapshot('void setup() {}\r\n');
  const proposal = 'void Setup() {}\r\n';
  const draft = 'void setup() { /* draft */ }\r\n';
  const edit = text => { model.text = text; model.version++; model.dirty = true; };
  state.disk = base;
  guard.release(model);
  guard.read = async target => {
    assert.equal(target.toString(), uri.toString());
    return state.disk;
  };
  Object.assign(model, {
    text: base.text, dirty: false, readOnly: false,
    textEditorModel: {
      getEOL: () => '\r\n', getFullModelRange: () => ({}), isDisposed: () => false,
      pushStackElement() {}, pushEditOperations: (_, [{ text }]) => edit(text),
    },
    async sync() { assert.equal(model.dirty, false); model.text = state.disk.text; model.version++; },
  });
  const editor = new MonacoEditor(model);
  Object.assign(documents, {
    editors: { currentEditor: { editor } },
    models: { models: [model] },
    workspace: {
      workspace: original, tryGetRoots: () => [original],
      onWorkspaceChanged: changed.event, onWorkspaceLocationChanged: locationChanged.event,
    },
    sketches: {
      tryGetCurrentSketch: () => ({
        uri: uri.parent.toString(), mainFileUri: model.uri, otherSketchFileUris: [], rootFolderFileUris: [],
      }),
      onCurrentSketchDidChange() {},
    },
    saves: guard,
    diff: { async openDiffEditor(left, right) {
      const snapshots = await Promise.all([documents.resolve(left), documents.resolve(right)]);
      assert.ok(snapshots.every(resource => resource.readOnly));
    } },
  });
  documents.init();
  const start = async () => {
    await documents.start();
    assert.equal(documents.message, '');
    assert.equal(documents.review.effect, 'baseline');
  };
  const assertDisk = expected => {
    assert.equal(state.writes, 0);
    assert.deepEqual(state.disk.bytes, expected.bytes);
  };
  return { documents, model, state, guard, save, base, proposal, draft, edit, original, replacement, changed, start, assertDisk };
}

test('a workspace location switch blocks reviewed apply and save even while roots and sketch still point to the original', async () => {
  const { documents, model, save, base, proposal, draft, edit, original, replacement, changed, start, assertDisk } = reviewFixture();
  await start();
  await documents.stage(proposal);
  documents.workspace.workspace = replacement;
  await documents.act('apply');
  assert.match(documents.message, /original writable sketch editor/);
  assert.equal(model.text, base.text);
  edit(draft);
  await assert.rejects(save(model.text), /save stopped/);
  await documents.end();
  assert.match(documents.message, /Save the draft or resolve the conflict/);
  assert.equal(model.text, draft);
  assertDisk(base);
  changed.fire();
  documents.workspace.workspace = original;
  await assert.rejects(save(model.text), /save stopped/);
  await documents.compare('retained');
  assert.equal(documents.message, '');
  assertDisk(base);
});

test('an alias arriving during save preflight fences both models and preserves their drafts and the saved bytes', async () => {
  const { documents, model, state, guard, save, base, proposal, draft, edit, start, assertDisk } = reviewFixture();
  await start();
  await documents.stage(proposal);
  const aliasUri = new FixtureUri('file:///c:/Sketch/%53ketch.ino#alternate');
  const alias = { uri: aliasUri.toString(), text: 'independent alias draft', dirty: true };
  edit(draft);
  const read = guard.read;
  guard.read = async () => { documents.models.models.push(alias); return state.disk; };
  await assert.rejects(save(model.text), /save stopped/);
  guard.read = read;
  await assert.rejects(save(alias.text, 'utf8', aliasUri), /save stopped/);
  await documents.act('apply');
  assert.match(documents.message, /without URI aliases/);
  assert.equal(model.text, draft);
  assert.equal(alias.text, 'independent alias draft');
  assertDisk(base);
});

test('a workspace switch during revert confirmation preserves the observed file and blocks the edit', async () => {
  const { documents, model, state, base, proposal, replacement, start, assertDisk } = reviewFixture();
  await start();
  state.disk = snapshot(proposal);
  await model.sync();
  await documents.observe();
  assert.equal(documents.review.effect, 'written');
  confirmRevert = async () => { documents.workspace.workspace = replacement; return true; };
  await documents.act('revert');
  assert.match(documents.message, /original writable sketch editor/);
  assert.equal(model.text, proposal);
  assert.deepEqual(documents.review.base.bytes, base.bytes);
  assertDisk(snapshot(proposal));
});

test('ending a conflicted review requires a clean editor and then syncs to the exact external bytes without a write', async () => {
  const { documents, model, state, guard, save, base, proposal, draft, edit, start, assertDisk } = reviewFixture();
  await start();
  edit(draft);
  state.disk = snapshot(proposal);
  await assert.rejects(save(model.text), /save stopped/);
  await documents.end();
  assert.equal(model.text, draft);
  assert.equal(guard.get(uri), true);
  assertDisk(snapshot(proposal));

  // Represent the state after native Undo. The live smoke exercises the native command itself.
  edit(base.text);
  model.dirty = false;
  await documents.end();
  assert.equal(documents.message, '');
  assert.equal(documents.review, undefined);
  assert.equal(guard.get(uri), false);
  assert.equal(model.text, proposal);
  assertDisk(snapshot(proposal));
});

test('a workspace change during validation blocks the guarded commit', async () => {
  const { guard, model, state, save } = setup();
  guard.read = async () => { state.isCurrent = false; return state.disk; };
  await assert.rejects(save(model.text), /save stopped/);
  assert.equal(state.writes, 0);
  assert.equal(state.disk.text, 'start1');
});
