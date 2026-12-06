import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { build, transform } = require('esbuild');
const root = fileURLToPath(new URL('../../', import.meta.url));
const overlay = join(root, 'standalone', 'host');
const projectFile = 'workbench.json';
const { outputFiles } = await build({
  absWorkingDir: root,
  stdin: {
    contents: `
      export { ProjectService } from './apps/companion/src/project-service';
      export { WiringService } from './apps/companion/src/wiring-service';
      export { ReviewService } from './apps/companion/src/review-service';
      export { syntheticDefinition } from './packages/test-fixtures/components/synthetic';
    `,
    resolveDir: root,
  },
  bundle: true, format: 'cjs', platform: 'node', target: 'node24', write: false,
  nodePaths: process.env.NODE_PATH?.split(delimiter),
  external: ['@serialport/bindings-cpp'],
  plugins: [{ name: 'workspace-source', setup(build) {
    build.onResolve({ filter: /^@robotics-workbench\// }, ({ path }) => {
      const name = path.split('/')[1];
      const folder = ['arduino', 'serial', 'codex', 'opencode', 'documents', 'kicad', 'cad'].includes(name) ? 'adapters/' + name : name;
      return { path: resolve(root, 'packages', folder, 'src', 'index.ts') };
    });
  } }],
});
const services = { exports: {} };
new Function('module', 'exports', 'require', outputFiles[0].text)(services, services.exports, require);
const { ProjectService, WiringService, ReviewService, syntheticDefinition } = services.exports;

async function loadOverlay(file, imports = {}) {
  const result = await transform(readFileSync(join(overlay, file), 'utf8'), {
    loader: file.endsWith('.tsx') ? 'tsx' : 'ts', jsx: 'transform', format: 'cjs', target: 'node24',
  });
  const module = { exports: {} };
  new Function('module', 'exports', 'require', result.code)(module, module.exports,
    name => Object.hasOwn(imports, name) ? imports[name] : require(name));
  return module.exports;
}
const protocol = await loadOverlay('robotics-wiring-protocol.ts');
const { StandaloneWiring } = await loadOverlay('robotics-wiring-backend.ts', {
  '@theia/core': {}, './robotics-backend': {},
  '../common/robotics-wiring-protocol': protocol,
});
class FixtureUri {
  constructor(value) {
    this.url = new URL(value);
    this.scheme = this.url.protocol.slice(0, -1);
    this.authority = this.url.host;
    this.query = this.url.search;
    this.fragment = this.url.hash;
    this.path = { toString: () => decodeURIComponent(this.url.pathname) };
  }
  normalizePath() { return this; }
  toString() { return this.url.href; }
}
const { manifestEditorOpen, wiringSketchUri } = await loadOverlay('robotics-wiring-panel.tsx', {
  '@theia/core/shared/react': {},
  '@theia/core/lib/common/uri': FixtureUri,
  './robotics-document-save': { documentFileKey: uri => uri.path.toString().toLowerCase() },
  '../common/robotics-wiring-protocol': protocol,
});

function fixture(t, configure = () => {}) {
  const temp = realpathSync(mkdtempSync(join(tmpdir(), 'rwb-standalone-wiring-')));
  const root = join(temp, 'Fixture');
  const other = join(temp, 'Other');
  mkdirSync(root);
  mkdirSync(other);
  mkdirSync(join(root, 'components'));
  const original = syntheticDefinition();
  const scheme = { ...original, definitionVersion: 'optional-pins-fixture',
    pins: original.pins.map(pin => ({ ...pin, required: false })) };
  writeFileSync(join(root, 'components', 'catalog.json'), JSON.stringify({ schemaVersion: 1, definitions: [scheme] }));
  const manifest = JSON.parse(readFileSync('examples/workbench.valid.json', 'utf8'));
  const board = randomUUID();
  const sensor = randomUUID();
  const candidate = randomUUID();
  const reference = { definitionId: 'arduino:uno-r3-a000066', definitionVersion: '1' };
  manifest.components = [
    { componentId: board, label: 'Board', definition: reference },
    { componentId: sensor, label: 'Provisional sensor', definition: null, identityStatus: 'unresolved',
      provisionalPins: [{ pinId: 'sig', label: 'Signal' }, { pinId: 'sig2', label: 'Signal 2' }] },
    { componentId: candidate, label: 'Synthetic component', definition: {
      definitionId: scheme.definitionId, definitionVersion: scheme.definitionVersion,
    } },
  ];
  manifest.nets = [];
  manifest.codeBindings = [];
  manifest.documents = [];
  manifest.sketches = [{ ...manifest.sketches[0], path: '.' }];
  configure(manifest, { board, sensor, candidate });
  const file = join(root, projectFile);
  const start = JSON.stringify(manifest, null, 2).replaceAll('\n', '\r\n') + '\r\n';
  writeFileSync(file, start);
  const sketch = join(root, 'Fixture.ino');
  const sketchText = 'void setup() {}\r\nvoid loop() {}\r\n';
  writeFileSync(sketch, sketchText);
  const project = new ProjectService(root, join(temp, 'data'));
  const wiring = new WiringService(project);
  const review = new ReviewService(project);
  const state = { writes: 0, calls: [], beforeWrite: undefined, beforeRequest: undefined };
  const current = () => readFileSync(file, 'utf8');
  const send = (method, params, expectedProjectRevision) => {
    state.calls.push(method);
    state.beforeRequest?.(method);
    const value = { schemaVersion: 1, requestId: randomUUID(), projectId: manifest.projectId, method, params,
      ...(expectedProjectRevision === undefined ? {} : { expectedProjectRevision }) };
    const response = (method.startsWith('review.') ? review : wiring).handle(value);
    if (response.error) throw Error(response.error.message);
    return response.result;
  };
  const host = {
    projectBinding: async () => ({ projectRoot: root, manifest: JSON.parse(current()) }),
    requestProject: async (...args) => send(...args),
  };
  const adapter = new StandaloneWiring(host, async (request, authenticatedRoot) => {
    assert.equal(authenticatedRoot, root);
    assert.equal(fileURLToPath(request.uri), file);
    state.beforeWrite?.();
    if (current() !== request.base) return 'conflict';
    state.writes++;
    writeFileSync(file, request.content);
    return 'saved';
  });
  t.after(() => {
    try {
      assert.equal(readFileSync(sketch, 'utf8'), sketchText);
      assert.deepEqual(project.store.listOperations(manifest.projectId), []);
    } finally {
      project.close();
      assert.equal(dirname(temp).toLowerCase(), realpathSync(tmpdir()).toLowerCase());
      rmSync(temp, { recursive: true, force: true });
    }
  });
  const request = (action, scope = root) => adapter.request({ schemaVersion: 1, sketchUri: pathToFileURL(scope).href, ...action });
  const snapshot = async () => expect(await request({ action: 'snapshot' }), 'snapshot').snapshot;
  const propose = (stamp, edit) => request({ action: 'review', stamp, edit });
  const commit = (stamp, previewId) => request({ action: 'commit', stamp, previewId });
  const connection = (pinId, sensorPin = 'sig') => ({ kind: 'set-net', label: sensorPin, netId: null, members: [
    { componentId: board, pinId }, { componentId: sensor, pinId: sensorPin },
  ] });
  return { manifest, board, sensor, candidate, host, adapter, state, root, other, file, start,
    current, snapshot, propose, commit, request, send, connection, project };
}

function expect(reply, kind) {
  assert.equal(reply.kind, kind, JSON.stringify(reply));
  return reply;
}

test('review is read-only and a scoped commit and undo preserve alias, instance and evidence identities', async t => {
  const f = fixture(t);
  const initial = await f.snapshot();
  f.send('wiring.observe', {
    subjectIds: [f.board], procedure: 'Synthetic user-report fixture', note: 'No bench activity.',
    result: 'inconclusive', observedAt: '2026-12-06T06:00:00Z', expectedManifestSha256: initial.stamp.manifestSha256,
  }, initial.stamp.projectRevision);
  const proposed = expect(await f.propose(initial.stamp, f.connection('A0')), 'review').review;
  assert.equal(f.current(), f.start);
  assert.equal(proposed.invalidatesObservations, true);
  assert.ok(proposed.rules.some(rule => rule.outcome === 'not-checked'));
  assert.equal(f.state.writes, 0);
  expect(await f.commit(initial.stamp, randomUUID()), 'error');
  assert.equal(f.state.writes, 0);
  expect(await f.commit(initial.stamp, proposed.previewId), 'committed');
  const saved = await f.snapshot();
  assert.equal(saved.nets[0].members.find(item => item.componentId === f.board).pinId, 'D14');
  assert.equal(saved.parts.find(item => item.componentId === f.board).label, 'Board');
  assert.equal(saved.observations[0].basis, 'reported');
  assert.equal(saved.observations[0].applicability, 'stale');
  assert.equal(saved.observations[0].result, 'inconclusive');
  assert.doesNotMatch(f.current(), /(?<!\r)\n/);

  const renamed = expect(await f.propose(saved.stamp, { kind: 'rename-part', componentId: f.board, label: 'Controller' }), 'review');
  expect(await f.commit(saved.stamp, renamed.review.previewId), 'committed');
  const nameChange = await f.snapshot();
  assert.equal(nameChange.nets[0].netId, saved.nets[0].netId);
  assert.equal(nameChange.parts.find(item => item.componentId === f.board).label, 'Controller');
  assert.equal(nameChange.canUndo, true);
  const undo = expect(await f.propose(nameChange.stamp, { kind: 'undo' }), 'review');
  expect(await f.commit(nameChange.stamp, undo.review.previewId), 'committed');
  const restored = await f.snapshot();
  assert.equal(restored.stamp.projectRevision, initial.stamp.projectRevision + 3);
  assert.equal(restored.parts.find(item => item.componentId === f.board).label, 'Board');
  assert.equal(restored.nets[0].netId, saved.nets[0].netId);
  assert.equal(restored.canUndo, false);
  assert.equal(restored.observations[0].observationId, saved.observations[0].observationId);
});

test('two aliases for one physical resource surface a blocking rule and keep saved bytes', async t => {
  const f = fixture(t);
  const first = await f.snapshot();
  const plan = expect(await f.propose(first.stamp, f.connection('A0')), 'review').review;
  expect(await f.commit(first.stamp, plan.previewId), 'committed');
  const second = await f.snapshot();
  const saved = f.current();
  const duplicate = expect(await f.propose(second.stamp, f.connection('D14', 'sig2')), 'review').review;
  assert.ok(duplicate.rules.some(rule => rule.severity === 'error' && rule.outcome === 'fail' && /allocat|duplicate|resource/i.test(rule.ruleId)));
  assert.match(expect(await f.commit(second.stamp, duplicate.previewId), 'error').message, /blocking/);
  assert.equal(f.current(), saved);
  assert.equal(f.state.writes, 1);
});

test('unknown root, stale revision/hash, invalid shape, and missing pin all stay outside mutation', async t => {
  const f = fixture(t);
  const { stamp } = await f.snapshot();
  expect(await f.request({ action: 'snapshot' }, f.other), 'error');
  expect(await f.propose({ ...stamp, projectRevision: stamp.projectRevision + 1 }, f.connection('A0')), 'error');
  expect(await f.propose({ ...stamp, manifestSha256: '0'.repeat(64) }, f.connection('A0')), 'error');
  expect(await f.propose(stamp, f.connection('missing')), 'error');
  expect(await f.propose(stamp, { ...f.connection('A0'), manifestUri: pathToFileURL(f.file).href }), 'error');
  expect(await f.propose(stamp, { ...f.connection('A0'), members: Array(1001).fill(f.connection('A0').members[0]) }), 'error');
  assert.equal(f.state.calls.includes('wiring.plan'), false);
  assert.equal(f.state.writes, 0);
  assert.equal(f.current(), f.start);
});

test('external edit during manifest save preserves exact external bytes and the retained proposal', async t => {
  const f = fixture(t);
  const { stamp } = await f.snapshot();
  const { previewId } = expect(await f.propose(stamp, f.connection('A0')), 'review').review;
  const other = JSON.stringify({ ...f.manifest, projectRevision: stamp.projectRevision + 1, name: 'External edit' });
  f.state.beforeWrite = () => writeFileSync(f.file, other);
  assert.match(expect(await f.commit(stamp, previewId), 'error').message, /conflict/);
  assert.equal(f.current(), other);
  assert.equal(f.state.writes, 0);
  const retained = f.send('review.load', { taskId: previewId });
  assert.equal(retained.files[0].baselineText, f.start);
  assert.match(retained.files[0].proposedText, /"pinId": "D14"/);
  assert.equal(f.state.calls.includes('wiring.accept'), false);
  expect(await f.commit(stamp, previewId), 'error');
});

test('save with an unconfirmed receipt reports uncertainty and does not replay', async t => {
  const f = fixture(t);
  const { stamp } = await f.snapshot();
  const { previewId } = expect(await f.propose(stamp, f.connection('A0')), 'review').review;
  f.state.beforeRequest = method => { if (method === 'wiring.accept') throw Error('Receipt unavailable'); };
  assert.match(expect(await f.commit(stamp, previewId), 'error').message, /before history acceptance could be verified/);
  assert.match(f.current(), /"pinId": "D14"/);
  expect(await f.commit(stamp, previewId), 'error');
  assert.equal(f.state.writes, 1);
  assert.equal((await f.snapshot()).canUndo, false);
});

test('selection and scope surface unknown definitions and refuse stale workspaces and editor aliases', async t => {
  const f = fixture(t);
  const { stamp } = await f.snapshot();
  const detail = expect(await f.request({ action: 'inspect', stamp, componentId: f.candidate }), 'detail').detail;
  assert.ok(detail.facts.some(fact => fact.unit === 'V'));
  assert.ok(detail.sources.length);
  const unresolved = expect(await f.request({ action: 'inspect', stamp, componentId: f.sensor }), 'detail');
  assert.equal(unresolved.detail, null);
  const uri = new FixtureUri(pathToFileURL(f.root).href);
  assert.equal(wiringSketchUri(uri.toString(), uri, [uri]), uri.toString());
  assert.equal(wiringSketchUri(uri.toString(), new FixtureUri(pathToFileURL(f.other).href), [uri]), undefined);
  assert.equal(manifestEditorOpen(pathToFileURL(f.file).href, [{ uri: pathToFileURL(f.file).href.replace(projectFile, '%77orkbench.JSON') + '#draft' }]), true);
  assert.equal(manifestEditorOpen(pathToFileURL(f.file).href, [{ uri: pathToFileURL(join(f.root, 'Fixture.ino')).href }]), false);
});

const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const edgeOptions = { skip: !existsSync(edge) && 'Windows Edge browser fixture is unavailable.' };
async function openWiringPanel(t, f, viewport) {
  const { chromium } = require('playwright');
  const bundle = await build({
    absWorkingDir: root,
    stdin: {
      contents: `
        import * as React from 'react';
        import { createRoot } from 'react-dom/client';
        import { RoboticsWiringPanel } from './standalone/host/robotics-wiring-panel';
        function Fixture() {
          const [active, setActive] = React.useState(true);
          window.setWiringActive = setActive;
          return React.createElement(RoboticsWiringPanel, {
            active, service: { request: window.invokeWiring },
            currentSketch: () => ${JSON.stringify(pathToFileURL(f.root).href)}, openModels: () => [],
          });
        }
        createRoot(document.querySelector('main')).render(React.createElement(Fixture));
      `,
      resolveDir: root,
    },
    bundle: true, format: 'iife', platform: 'browser', target: 'es2022', write: false,
    nodePaths: process.env.NODE_PATH?.split(delimiter),
    plugins: [{ name: 'standalone-host-fixture', setup(build) {
      build.onResolve({ filter: /^@theia\/core\/shared\/react$/ }, () =>
        build.resolve('react', { resolveDir: root, kind: 'import-statement' }));
      build.onResolve({ filter: /robotics-wiring-protocol$/ }, () => ({ path: join(overlay, 'robotics-wiring-protocol.ts') }));
      build.onResolve({ filter: /(?:robotics-document-save|@theia\/core\/lib\/common\/uri)$/ }, ({ path }) =>
        ({ path, namespace: 'fixture-host' }));
      build.onLoad({ filter: /.*/, namespace: 'fixture-host' }, ({ path }) => ({
        contents: path.endsWith('/uri') ? 'export default URL' : 'export const documentFileKey = uri => uri.pathname.toLowerCase()',
      }));
    } }],
  });
  const browser = await chromium.launch({ executablePath: edge, headless: true, args: ['--disable-background-networking'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => t.diagnostic(error.message));
  await page.exposeFunction('invokeWiring', value => f.adapter.request(value));
  await page.setContent('<main class="rw-spike"></main>');
  await page.addStyleTag({ path: join(overlay, 'robotics-widget.css') });
  await page.addStyleTag({ path: join(overlay, 'robotics-wiring.css') });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });

  const activate = async name => {
    const button = page.getByRole('button', { name, exact: true });
    await button.waitFor();
    assert.equal(await button.isEnabled(), true, await page.locator('main').innerText());
    await button.focus();
    await page.keyboard.press('Enter');
  };
  return { page, activate };
}

test('keyboard table creates an intended net through visible review and explicit commit', edgeOptions, async t => {
  const f = fixture(t);
  const { page, activate } = await openWiringPanel(t, f);
  await activate('Table');
  await activate('New net');
  await page.getByRole('textbox', { name: 'Net label' }).focus();
  await page.keyboard.type('Keyboard fixture net');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').getAttribute('aria-label'), 'Endpoint 1 component');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').getAttribute('aria-label'), 'Endpoint 1 pin');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').getAttribute('aria-label'), 'Endpoint 2 component');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').getAttribute('aria-label'), 'Endpoint 2 pin');
  await page.keyboard.press('ArrowDown');
  await activate('Review change');
  const review = page.getByRole('region', { name: 'Review intended wiring' });
  await review.waitFor();
  assert.match(await review.innerText(), /Keyboard fixture net/);
  assert.equal(f.current(), f.start);
  await activate('Diagram');
  assert.equal(await page.getByRole('combobox', { name: 'Inspect' }).locator('optgroup[label="Nets"] option').count(), 0);
  await activate('Commit reviewed design');
  await page.getByRole('combobox', { name: 'Inspect' }).locator('optgroup[label="Nets"] option').waitFor({ state: 'attached' });
  await activate('Table');
  await page.getByRole('button', { name: 'Keyboard fixture net', exact: true }).waitFor();
  assert.equal(JSON.parse(f.current()).nets[0].label, 'Keyboard fixture net');
  assert.equal(f.state.writes, 1);
});

test('diagram projects saved nets, shares selection, and bounds pointer and keyboard navigation', edgeOptions, async t => {
  const longLabel = 'Provisional sensor with a label long enough to exceed the symbol width';
  const f = fixture(t, (design, { board, sensor, candidate }) => {
    design.components.find(part => part.componentId === sensor).label = longLabel;
    const intent = { designState: 'proposed', sourceRefs: [] };
    design.nets = [
      { netId: randomUUID(), label: 'Shared intended net', members: [
        { componentId: board.toUpperCase(), pinId: 'a0' }, { componentId: sensor, pinId: 'sig' }, { componentId: candidate, pinId: 'SIG' },
      ], intent },
      { netId: randomUUID(), label: 'Other intended net', members: [
        { componentId: board, pinId: 'D8' }, { componentId: sensor, pinId: 'sig2' },
      ], intent },
    ];
  });
  const [savedNet, otherNet] = f.manifest.nets;
  const { page, activate } = await openWiringPanel(t, f, { width: 412, height: 820 });
  const canvas = page.getByRole('region', { name: 'Intended wiring canvas' });
  const scene = canvas.locator('svg > g[transform]').first();
  const camera = () => scene.getAttribute('transform');
  const zoom = page.getByRole('status', { name: 'Diagram zoom' });
  const picker = page.getByRole('combobox', { name: 'Inspect' });
  await canvas.waitFor();
  await page.waitForFunction(() => document.querySelector('.rw-wiring-viewport > svg')?.viewBox.baseVal.width > 1);
  const fitted = await camera();
  assert.equal(await page.getByRole('button', { name: 'Zoom out' }).isDisabled(), true);
  assert.equal(await page.getByRole('button', { name: 'Fit selection' }).isDisabled(), true);
  const branches = canvas.locator(`[data-net-id="${savedNet.netId}"] path`);
  assert.deepEqual(await branches.evaluateAll(paths => paths.map(path => path.dataset.endpoint)), [
    `${f.board}:D14`, `${f.sensor}:sig`, `${f.candidate}:signal`,
  ]);
  assert.equal(await canvas.locator(`[data-net-id="${otherNet.netId}"] path`).count(), 2);
  await picker.selectOption(`net:${otherNet.netId}`);
  const selectedNet = page.getByRole('region', { name: 'Selected connection' });
  assert.match(await selectedNet.innerText(), /Signal 2/);
  await canvas.locator(`[data-net-id="${savedNet.netId}"].rw-wiring-symbol rect`).click();
  assert.equal(await picker.inputValue(), `net:${savedNet.netId}`);
  assert.equal(await branches.first().locator('..').getAttribute('data-selected'), 'true');
  assert.match(await selectedNet.innerText(), /\(a0\)/);
  await activate('Table');
  assert.equal(await canvas.isVisible(), false);
  assert.equal(await page.getByRole('button', { name: savedNet.label, exact: true }).getAttribute('aria-pressed'), 'true');
  await activate(longLabel);
  await activate('Diagram');
  assert.equal(await picker.inputValue(), `component:${f.sensor}`);
  assert.match(await page.getByRole('region', { name: 'Selected component' }).innerText(), new RegExp(longLabel));
  await activate('Fit selection');
  assert.notEqual(await camera(), fitted);

  await canvas.focus();
  await page.keyboard.press('Home');
  assert.equal(await camera(), fitted);
  for (let step = 0; step < 12; step++) await page.keyboard.press('Shift+Equal');
  assert.equal(await zoom.innerText(), '200%');
  assert.equal(await page.getByRole('button', { name: 'Zoom in' }).isDisabled(), true);
  const zoomed = await camera();
  for (let step = 0; step < 40; step++) await page.keyboard.press('ArrowRight');
  const edgeCamera = await camera();
  assert.notEqual(edgeCamera, zoomed);
  await page.keyboard.press('ArrowRight');
  assert.equal(await camera(), edgeCamera);
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + 70, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 150, box.y + 60, { steps: 4 });
  await page.mouse.up();
  const panned = await camera();
  assert.notEqual(panned, edgeCamera);
  assert.equal(await picker.inputValue(), `component:${f.sensor}`);

  await activate('Table');
  await activate('Diagram');
  assert.equal(await camera(), panned);
  await page.evaluate(() => window.setWiringActive(false));
  await canvas.waitFor({ state: 'hidden' });
  await page.evaluate(() => window.setWiringActive(true));
  await canvas.waitFor();
  assert.equal(await camera(), panned);
  assert.equal(await picker.inputValue(), `component:${f.sensor}`);
  assert.equal(await page.locator('main').evaluate(main => main.scrollWidth <= main.clientWidth), true);
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  const selectedSymbol = canvas.locator(`[data-component-id="${f.sensor}"] rect`);
  assert.notEqual(await selectedSymbol.evaluate(rect => getComputedStyle(rect).strokeDasharray), 'none');

  assert.equal(f.current(), f.start);
  assert.equal(f.state.writes, 0);
  assert.ok(f.state.calls.every(method => method === 'wiring.snapshot'));
  const invalid = { ...otherNet, members: [{ componentId: f.sensor, pinId: 'missing-pin' }, otherNet.members[0]] };
  const next = { ...f.manifest, projectRevision: f.manifest.projectRevision + 1 };
  writeFileSync(f.file, JSON.stringify({ ...next, nets: [invalid] }));
  await activate('Refresh saved design');
  await page.getByRole('alert').waitFor();
  assert.match(await page.getByRole('alert').innerText(), /undeclared pin/);
  assert.equal(await branches.count(), 3);
  assert.equal(await page.getByRole('button', { name: 'New net' }).isDisabled(), true);

  writeFileSync(f.file, JSON.stringify({ ...next, nets: [otherNet] }));
  await activate('Refresh saved design');
  await branches.first().waitFor({ state: 'detached' });
  assert.equal(await picker.inputValue(), `component:${f.sensor}`);
  assert.match(await page.getByText('No physical observations for this scope.').textContent(), /No physical observations/);
});
