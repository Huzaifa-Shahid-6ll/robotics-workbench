import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { copyFile, link, mkdtemp, mkdir, readFile, readdir, realpath, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { transform } from 'esbuild';

const module = { exports: {} };
const require = createRequire(import.meta.url);
const files = { ...require('node:fs/promises') };
const source = await readFile(new URL('../../standalone/host/robotics-document-commit.ts', import.meta.url), 'utf8');
const { code } = await transform(source, { loader: 'ts', format: 'cjs' });
runInNewContext(code, {
  Buffer, URL, process, module,
  require: name => name === '@theia/core' ? {} :
    name === '../common/robotics-document-protocol' ? { reviewLimit: 1024 * 1024 } :
    name === 'node:fs/promises' ? files : require(name),
});
const { commitDocument } = module.exports;
const windowsTest = (label, operation) => test(label, { skip: process.platform !== 'win32' }, operation);

async function fixture(testContext) {
  const temporary = await mkdtemp(join(tmpdir(), 'rwb-document-'));
  testContext.after(() => rm(temporary, { recursive: true }));
  const root = join(await realpath(temporary), 'Probe');
  const path = join(root, 'Probe.ino');
  const base = 'void setup() {}\r\n';
  const content = 'void Setup() {}\r\n';
  await mkdir(root);
  await writeFile(path, '\uFEFF' + base, 'utf8');
  const uri = pathToFileURL(path).href;
  return { root, path, base, content, request: { uri, base, content, bom: true } };
}

windowsTest('backend commits exact BOM and CRLF bytes and rejects a stale equal-size baseline', async t => {
  const { root, path, content, request } = await fixture(t);
  assert.equal(await commitDocument(request), 'saved');
  assert.equal(await readFile(path, 'utf8'), '\uFEFF' + content);
  assert.equal(await commitDocument(request), 'conflict');
  assert.equal(await readFile(path, 'utf8'), '\uFEFF' + content);
  assert.deepEqual(await readdir(root), ['Probe.ino']);
});

windowsTest('backend retains the Windows file named streams when replacing source bytes', async t => {
  const { path, content, request } = await fixture(t);
  const stream = path + ':RwbTestStream';
  await writeFile(stream, 'retained metadata');
  assert.equal(await commitDocument(request), 'saved');
  assert.equal(await readFile(path, 'utf8'), '\uFEFF' + content);
  assert.equal(await readFile(stream, 'utf8'), 'retained metadata');
});

windowsTest('managed manifest saves stay confined to the bound root and use the same exact-byte guard', async t => {
  const { root, request } = await fixture(t);
  const path = join(root, 'workbench.json');
  const base = '{"projectRevision":1}\n';
  const content = '{"projectRevision":2}\n';
  await writeFile(path, base);
  const manifest = { uri: pathToFileURL(path).href, base, content, bom: false };
  assert.equal(await commitDocument(manifest), 'unavailable');
  assert.equal(await commitDocument(manifest, join(root, 'unbound')), 'unavailable');
  assert.equal(await commitDocument(request, root), 'unavailable');
  assert.equal(await readFile(path, 'utf8'), base);
  assert.equal(await commitDocument(manifest, root), 'saved');
  assert.equal(await commitDocument(manifest, root), 'conflict');
  assert.equal(await readFile(path, 'utf8'), content);
});

windowsTest('an external write during staging survives and the temporary file is removed', async t => {
  const { root, path, request } = await fixture(t);
  const external = '\uFEFF' + request.base.replace('setup', 'other');
  files.copyFile = async (...args) => {
    await writeFile(path, external, 'utf8');
    return copyFile(...args);
  };
  t.after(() => { files.copyFile = copyFile; });
  assert.equal(await commitDocument(request), 'conflict');
  assert.equal(await readFile(path, 'utf8'), external);
  assert.deepEqual(await readdir(root), ['Probe.ino']);
});

windowsTest('a competing process refuses the same path, including a Windows case alias, then releases on exit', async t => {
  const { path, content, request } = await fixture(t);
  const key = createHash('sha256').update(path.toLowerCase()).digest('hex');
  const pipe = '\\\\.\\pipe\\robotics-workbench-document-' + key;
  const child = spawn(process.execPath, ['-e',
    'require("node:net").createServer().listen(process.argv[1], () => process.send("ready"));',
    pipe,
  ], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  const exited = once(child, 'exit');
  t.after(async () => { child.kill(); await exited; });
  const [ready] = await Promise.race([once(child, 'message'), exited.then(() => assert.fail('Lock holder exited early.'))]);
  assert.equal(ready, 'ready');
  const alias = { ...request, uri: request.uri.replace('Probe.ino', 'probe.ino') };
  assert.equal(await commitDocument(alias), 'busy');
  assert.equal(await readFile(path, 'utf8'), '\uFEFF' + request.base);
  child.kill();
  await exited;
  assert.equal(await commitDocument(request), 'saved');
  assert.equal(await readFile(path, 'utf8'), '\uFEFF' + content);
});

windowsTest('backend refuses an out-of-sketch target, links, and malformed content', async t => {
  const { root, path, request } = await fixture(t);
  const other = join(root, 'nested');
  await mkdir(other);
  const loose = join(other, 'loose.cpp');
  await writeFile(loose, request.base, 'utf8');
  assert.equal(await commitDocument({ ...request, uri: pathToFileURL(loose).href, bom: false }), 'unavailable');
  const alias = join(root, 'link');
  await symlink(root, alias, 'junction');
  assert.equal(await commitDocument({ ...request, uri: pathToFileURL(join(alias, 'Probe.ino')).href }), 'unavailable');
  const hardlink = join(other, 'linked.ino');
  await link(path, hardlink);
  assert.equal(await commitDocument(request), 'unavailable');
  await unlink(hardlink);
  assert.equal(await commitDocument({ ...request, content: '\0' }), 'unavailable');
  assert.equal(await commitDocument({ ...request, content: '\uD800' }), 'unavailable');
  assert.equal(await readFile(path, 'utf8'), '\uFEFF' + request.base);
  assert.equal(await readFile(loose, 'utf8'), request.base);
});
