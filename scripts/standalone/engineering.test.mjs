import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../../', import.meta.url));
const { outputFiles } = await build({
  absWorkingDir: root, bundle: true, platform: 'node', format: 'cjs', write: false,
  plugins: [{
    name: 'standalone-overlay-layout',
    setup(build) {
      build.onResolve({ filter: /^\.\.\/common\/robotics-engineering-protocol$/ },
        () => ({ path: join(root, 'standalone/host/robotics-engineering-protocol.ts') }));
    },
  }],
  stdin: { resolveDir: root, loader: 'ts', contents: `
    export * from './standalone/host/robotics-engineering-backend';
    export * from './standalone/host/robotics-engineering-protocol';
    export { isCadSnapshot } from './packages/contracts/src/cad';
    export { isKicadSnapshot, isKicadPreview } from './packages/contracts/src/kicad';
    export { isDocumentExcerpt } from './packages/contracts/src/documents';
    export { isOperationReceipt } from './packages/contracts/src/project';
  ` },
});
const module = { exports: {} };
runInNewContext(outputFiles[0].text, { module, Buffer, Error, process, URL, TextEncoder, require: createRequire(import.meta.url) });
const api = module.exports;
const hash = data => createHash('sha256').update(data).digest('hex');
const wire = value => JSON.parse(JSON.stringify(value));
const now = '2026-12-06T06:30:00.000Z';
const onWindows = (name, run) => test(name, { skip: process.platform !== 'win32' }, run);

async function fixture(t) {
  const scratch = await realpath(await mkdtemp(join(tmpdir(), 'rwb-s12-')));
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const projectRoot = join(scratch, 'Project'), dataRoot = join(scratch, 'Data');
  const sketch = join(projectRoot, 'Probe'), other = join(projectRoot, 'Other');
  for (const dir of [sketch, other, join(dataRoot, 'artifacts'), join(dataRoot, 'cad-handoffs')]) await mkdir(dir, { recursive: true });
  const projectId = randomUUID(), documentId = randomUUID();
  const manifest = { projectId, projectRevision: 2, sketches: [{ path: 'Probe' }, { path: 'Other' }] };
  const contracts = { cad: api.isCadSnapshot, kicad: api.isKicadSnapshot, sheet: api.isKicadPreview, excerpt: api.isDocumentExcerpt };
  const handlers = {};
  const calls = [];
  const backend = {
    cadConfigured: true,
    projectBinding: async () => ({ projectRoot, dataRoot, manifest: { ...manifest } }),
    engineeringContract(kind, value) { return contracts[kind](value); },
    hardwareReceipt(value) { assert.equal(api.isOperationReceipt(value), true); return value; },
    async requestProject(method, params, revision, requestId) {
      calls.push({ method, params: wire(params), revision, requestId });
      if (!(method in handlers)) throw new Error('Unexpected route ' + method);
      return handlers[method](params, requestId);
    },
  };
  const service = new api.RoboticsEngineeringBackend(backend);
  const call = async (intent, path = sketch) => {
    const reply = wire(await service.request({ schemaVersion: 1, sketchUri: pathToFileURL(path).href, intent }));
    assert.equal(api.isEngineeringReply(reply), true, JSON.stringify(reply));
    return reply;
  };
  const prepare = (handoff, revision = manifest.projectRevision) => call({ action: 'prepare', revision, handoff });
  const confirm = (token, path, requestId = randomUUID()) => call({ action: 'confirm', token, requestId }, path);
  return { scratch, projectRoot, dataRoot, sketch, other, manifest, projectId, documentId, handlers, calls, call, prepare, confirm, backend };
}

test('engineering RPC bounds identities, citation coordinates and path-bearing intents', () => {
  const request = intent => api.isEngineeringRequest({ schemaVersion: 1, sketchUri: 'file:///C:/Probe', intent });
  const citation = { documentId: randomUUID(), artifactSha256: hash('page'), extractorVersion: 'test:1', page: 1 };
  assert.equal(request({ action: 'page', citation }), true);
  assert.equal(request({ action: 'page', citation: { ...citation, page: 0 } }), false);
  assert.equal(request({ action: 'page', citation: { ...citation, path: 'C:/another.pdf' } }), false);
  assert.equal(request({ action: 'page', citation: { ...citation, region: [0, 0, 0.3, 0.4], textRange: [0, 10] } }), false);
  assert.equal(request({ action: 'operation.get', requestId: randomUUID() }), false);
  for (const sourcePath of ['../design.kicad_sch', 'C:/design.kicad_sch', 'q/../design.kicad_sch', 'q/CON.kicad_sch', 'q/design.kicad_sch:ads']) {
    assert.equal(request({ action: 'engineering', sourcePath }), false, sourcePath);
  }
  assert.equal(request({ action: 'engineering', sourcePath: 'q/design.kicad_sch' }), true);
  for (const destination of ['design.pdf', 'engineering-.pdf', 'engineering-good.pdf:stream', 'engineering-good/other.pdf', 'engineering-good.pdf.']) {
    assert.equal(request({ action: 'prepare', revision: 1, handoff: { kind: 'saveOriginal',
      documentId: citation.documentId, artifactSha256: citation.artifactSha256, mediaType: 'application/pdf', destination } }), false);
  }
  assert.equal(request({ action: 'prepare', revision: 1, handoff: { kind: 'saveOriginal', documentId: citation.documentId,
    artifactSha256: citation.artifactSha256, mediaType: 'application/pdf', destination: 'engineering-copy.pdf' } }), true);
});

onWindows('document pages preserve historical hash, extractor and physical page with no latest-version fallback', async t => {
  const f = await fixture(t);
  const artifactSha256 = hash('historical page');
  const original = { documentId: f.documentId, artifactSha256, extractorVersion: 'fixture:1', page: 2, textRange: [0, 3] };
  const passage = { ...original, text: 'abc', applicability: 'candidate', method: 'text-layer', truncated: false, printedPageLabel: 'A-2' };
  f.handlers['document.list'] = () => [{
    documentId: f.documentId, path: 'data/sheet.pdf', title: 'Datasheet', currentSha256: hash('different saved bytes'),
    versions: [{ artifactSha256, extractorVersion: 'fixture:1', status: 'extracted', mediaType: 'application/pdf', pageCount: 3, attachedAt: now },
      { artifactSha256: hash('different saved bytes'), extractorVersion: 'fixture:1', status: 'extraction-failed', mediaType: 'application/pdf', pageCount: 0, attachedAt: now }],
  }];
  f.handlers['document.query'] = () => ({ excerpts: [passage], omitted: 0 });
  f.handlers['document.page'] = () => ({ citation: passage, pageCount: 3, text: 'abc', image: null, sourceCurrent: false, limitations: ['Renderer unavailable.'] });
  assert.equal((await f.call({ action: 'documents' })).attachments[0].versions[1].status, 'extraction-failed');
  const search = await f.call({ action: 'search', query: 'abc', includeHistory: true });
  assert.deepEqual(search.passages, [passage]);
  const page = await f.call({ action: 'page', citation: api.citationOf(search.passages[0]) });
  assert.equal(page.page.sourceCurrent, false);
  assert.deepEqual(wire(api.citationOf(page.page.citation)), original);
  assert.deepEqual(f.calls.at(-1).params, original);
  for (const mismatch of [{ page: 1 }, { artifactSha256: hash('newer bytes') }, { extractorVersion: 'fixture:2' }, { documentId: randomUUID() }]) {
    f.handlers['document.page'] = () => ({ ...page.page, citation: { ...passage, ...mismatch } });
    assert.match((await f.call({ action: 'page', citation: original })).message, /exact requested citation/);
  }
  assert.match((await f.call({ action: 'documents' }, f.scratch)).message, /outside the managed project/);
});

onWindows('retained originals require one exact confirmation and never replace an export or follow a redirected artifact', async t => {
  const f = await fixture(t);
  const retained = Buffer.from('original document');
  const artifactSha256 = hash(retained), path = join(f.dataRoot, 'artifacts', artifactSha256);
  await writeFile(path, retained);
  f.handlers['document.original'] = () => ({ path, sha256: artifactSha256, mediaType: 'text/plain' });
  const handoff = { kind: 'saveOriginal', documentId: f.documentId, artifactSha256, mediaType: 'text/plain', destination: 'engineering-copy.txt' };
  assert.equal((await f.confirm(randomUUID())).kind, 'error');
  const pending = await f.prepare(handoff);
  assert.equal(pending.kind, 'confirmation');
  assert.equal(f.calls.length, 0);
  assert.equal((await f.confirm(pending.token, f.other)).kind, 'error');
  assert.equal((await f.confirm(pending.token)).kind, 'handoff');
  const exported = join(f.projectRoot, handoff.destination);
  assert.deepEqual(await readFile(exported), retained);
  assert.equal((await f.confirm(pending.token)).kind, 'error');
  await writeFile(exported, 'independent edits');
  const repeat = await f.prepare(handoff);
  assert.match((await f.confirm(repeat.token)).message, /already exists/);
  assert.equal(await readFile(exported, 'utf8'), 'independent edits');
  const relocated = await f.prepare({ ...handoff, destination: 'engineering-other.txt' });
  f.handlers['document.original'] = () => ({ path: exported, sha256: artifactSha256, mediaType: 'text/plain' });
  assert.match((await f.confirm(relocated.token)).message, /outside the bound data directory/);
  const oldRevision = await f.prepare(handoff);
  f.manifest.projectRevision++;
  assert.match((await f.confirm(oldRevision.token)).message, /unavailable or expired/);
});

function receipt(projectId, requestId, kind, status, more = {}) {
  return { schemaVersion: 1, projectId, requestId, kind, status, operationId: randomUUID(), expectedProjectRevision: 2,
    createdAt: now, tool: { name: 'fixture', version: '1.0' }, artifacts: [], ...more };
}

onWindows('ingest reads its operation after lost acknowledgement and never resubmits an admitted request', async t => {
  const f = await fixture(t);
  const requestId = randomUUID(), artifactSha256 = hash('document');
  const intent = { action: 'ingest', documentId: f.documentId, revision: 2, requestId, artifactSha256 };
  const initial = receipt(f.projectId, requestId, 'document-ingest', 'running', { startedAt: now });
  f.handlers['document.ingest'] = () => { throw new Error('TIMEOUT: admission acknowledgement lost'); };
  f.handlers['operation.get'] = () => initial;
  const active = await f.call(intent);
  assert.equal(active.kind, 'operation', JSON.stringify(active));
  assert.equal(active.operation.status, 'running');
  assert.deepEqual(f.calls.map(item => item.method), ['document.ingest', 'operation.get']);
  assert.match((await f.call(intent)).message, /already submitted/);
  assert.equal((await f.call({ action: 'operation', requestId }, f.other)).kind, 'error');
  f.handlers['operation.get'] = () => ({ ...initial, projectId: randomUUID() });
  assert.match((await f.call({ action: 'operation', requestId })).message, /outside the selected project/);
  f.handlers['operation.get'] = () => ({
    ...initial, status: 'failed', finishedAt: now,
    error: { code: 'DOCUMENT_UNREADABLE', message: 'Extraction unavailable. Original preserved.', retryable: false },
  });
  assert.deepEqual((await f.call({ action: 'operation', requestId })).operation, {
    operationId: initial.operationId, status: 'failed', detail: 'Extraction unavailable. Original preserved.',
  });
  assert.equal(f.calls.filter(item => item.method === 'document.ingest').length, 1);
});

function cadFixture(f) {
  const assetId = randomUUID(), sourceSnapshotId = randomUUID(), fingerprint = hash('old CAD inputs');
  const outputs = { step: randomUUID(), stl: randomUUID() }, provenanceArtifactId = randomUUID();
  const parameters = { width: { value: 42, unit: 'mm', basis: 'measured', fitCritical: true } };
  const retained = receipt(f.projectId, randomUUID(), 'cad-generate', 'succeeded', {
    sourceSnapshotId, startedAt: now, finishedAt: now,
    artifacts: [[outputs.step, 'model/step'], [outputs.stl, 'model/stl'], [provenanceArtifactId, 'application/json']].map(([artifactId, mediaType]) => ({
      artifactId, sha256: hash(mediaType), mediaType, relativePath: 'artifacts/' + hash(mediaType),
    })),
    result: { assetId, fingerprint, mode: 'production', reproducible: true, outputs, provenanceArtifactId, unit: 'mm', originalParameters: parameters,
      geometry: { valid: true, boundsMm: [42, 20, 3], volumeMm3: 100, stepReopened: true, stlReopened: true, stlUnit: 'mm' } },
  });
  f.handlers['cad.snapshot'] = () => ({
    schemaVersion: 1, projectRevision: f.manifest.projectRevision,
    capabilities: { configured: false, pythonPath: null, viewer: 'explicit-handoff' },
    assets: [{ assetId, label: 'Bracket', scriptRelativePath: 'mechanical/model.py', parameterRelativePath: 'mechanical/params.json',
      environmentLockRelativePath: 'mechanical/lock.json', localModulePaths: [], dependencyDiscovery: 'declared', componentIds: [],
      dimensionEvidenceRefs: [{ path: 'measurements.json', sha256: hash('evidence') }],
      output: { linearTolerance: 0.1, angularTolerance: 0.1, expectedBoundsMm: [42, 20, 3], boundsToleranceMm: 1, expectedVolumeMm3: 100, volumeToleranceMm3: 1 },
      currentFingerprint: hash('edited CAD inputs'), stale: true, parameters, issues: ['Changed saved dimensions.'],
      latestOperation: receipt(f.projectId, randomUUID(), 'cad-generate', 'failed', {
        result: { assetId }, error: { code: 'CAD_OUTPUT_INVALID', message: 'New generation failed.', retryable: false },
      }),
      lastGood: retained, viewer: { status: 'handoff-required', instructions: ['Inspect the script.'] } }],
  });
  return { assetId, retained, fingerprint, sourceSnapshotId, provenanceArtifactId };
}

onWindows('failed CAD regeneration keeps immutable last-good provenance and only the exact viewer script is handed off', async t => {
  const f = await fixture(t), { assetId, retained, fingerprint, sourceSnapshotId, provenanceArtifactId } = cadFixture(f);
  f.handlers['kicad.snapshot'] = () => { throw new Error('KiCad unavailable'); };
  const snapshot = await f.call({ action: 'engineering' });
  const [asset] = snapshot.engineering.cad.assets;
  assert.equal(asset.stale, true);
  assert.equal(asset.latest.status, 'failed');
  assert.equal(asset.lastGood.fingerprint, fingerprint);
  assert.equal(asset.lastGood.snapshotId, sourceSnapshotId);
  assert.equal(asset.lastGood.provenanceId, provenanceArtifactId);
  assert.deepEqual(asset.lastGood.boundsMm, [42, 20, 3]);
  assert.deepEqual(asset.lastGood.parameters, [{ name: 'width', value: 42, unit: 'mm', basis: 'measured' }]);
  assert.equal(asset.lastGood.outputs.stl, hash('model/stl'));
  const operationId = retained.operationId, path = join(f.dataRoot, 'cad-handoffs', operationId + '.py');
  const script = '# Fixture for inspection only';
  await writeFile(path, script);
  f.handlers['cad.viewer'] = () => ({ workflow: 'explicit-handoff', status: 'handoff-required', path, instructions: ['Inspect the script.'], script });
  const handoff = { kind: 'viewCad', assetId, operationId };
  assert.equal((await f.confirm((await f.prepare(handoff)).token)).kind, 'handoff');
  await writeFile(path, '# New external bytes');
  assert.match((await f.confirm((await f.prepare(handoff)).token)).message, /Retained bytes changed/);
  assert.equal(await readFile(path, 'utf8'), '# New external bytes');
  f.handlers['cad.export'] = () => { throw new Error('CAD_EXPORT_BLOCKED: Latest generation is stale.'); };
  const save = await f.prepare({ kind: 'saveCad', assetId, operationId, format: 'stl', destination: 'engineering-bracket.stl' });
  assert.match((await f.confirm(save.token)).message, /CAD_EXPORT_BLOCKED/);
});

onWindows('KiCad export verifies its generation and leaves independently edited copies intact', async t => {
  const f = await fixture(t);
  const generationId = randomUUID(), sheetId = randomUUID(), operationId = randomUUID();
  const bytes = Buffer.from('(kicad_sch fixture)'), sourceHash = hash(bytes), directory = 'engineering-kicad';
  const path = join(f.projectRoot, directory), fileName = 'design.kicad_sch';
  let stale = false;
  f.handlers['kicad.snapshot'] = ({ sourcePath }) => ({
    schemaVersion: 1, projectRevision: 2, readiness: { available: true, reason: 'Configured fixture' },
    manifestSha256: hash('manifest'), source: sourcePath ? { path: sourcePath, sha256: hash('externally edited'), diverged: true } : null,
    generations: [{ generationId, operationId, origin: 'generated', projectRevision: 2, manifestSha256: hash('manifest'),
      sourcePath: null, sourceSha256: sourceHash, dependencySha256: hash('dependencies'), toolVersion: '10.0.8', nativeArtifactId: randomUUID(),
      nativePath: join(f.dataRoot, fileName), createdAt: now, verdict: 'fail', diagnostics: [{ severity: 'warning', code: 'fixture', message: 'Retained diagnostic' }],
      netlistEquivalent: true, sheets: [{ sheetId, name: 'design.svg', artifactId: randomUUID(), sha256: hash('svg') }], files: [], stale }], limitations: [],
  });
  f.handlers['cad.snapshot'] = () => { throw new Error('CAD demo disabled'); };
  f.handlers['kicad.preview'] = () => ({ generationId, sheetId, sourceSha256: sourceHash, projectRevision: 2, stale,
    dataUrl: 'data:image/svg+xml;base64,' + Buffer.from('<svg/>').toString('base64') });
  f.handlers['kicad.export'] = async () => {
    try { await mkdir(path); } catch { throw new Error('Export destination already exists.'); }
    await writeFile(join(path, fileName), bytes, { flag: 'wx' });
    return { generationId, path, files: [{ path: fileName, sha256: sourceHash }] };
  };
  const selection = { action: 'sheet', generationId, sheetId, sourceHash, revision: 2 };
  assert.equal((await f.call(selection)).kind, 'sheet');
  assert.match((await f.call({ ...selection, revision: 1 })).message, /does not match/);
  const handoff = { kind: 'publishKicad', generationId, sourceHash, destination: directory, launch: false };
  const saved = await f.confirm((await f.prepare(handoff)).token);
  assert.equal(saved.kind, 'handoff');
  assert.equal(saved.sourcePath, directory + '/' + fileName);
  assert.equal(saved.sourceHash, sourceHash);
  await writeFile(join(path, fileName), 'externally edited');
  assert.equal((await f.call({ action: 'engineering', sourcePath: saved.sourcePath })).engineering.kicad.source.diverged, true);
  assert.match((await f.confirm((await f.prepare(handoff)).token)).message, /already exists/);
  assert.equal(await readFile(join(path, fileName), 'utf8'), 'externally edited');
  stale = true;
  assert.match((await f.confirm((await f.prepare({ ...handoff, destination: 'engineering-fresh' })).token)).message, /stale or unavailable/);
  assert.equal(f.calls.filter(item => item.method === 'kicad.export').length, 2);
});
