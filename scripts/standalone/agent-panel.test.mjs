import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { transform } from 'esbuild';

const require = createRequire(import.meta.url);
async function load(name, imports) {
  const source = await readFile(new URL('../../standalone/host/' + name + '.ts', import.meta.url), 'utf8');
  const { code } = await transform(source, { loader: 'ts', format: 'cjs', tsconfigRaw: { compilerOptions: { experimentalDecorators: true } } });
  const module = { exports: {} };
  runInNewContext(code, { module, Buffer, URL, TextDecoder, require: key => imports[key] ?? require(key) });
  return module.exports;
}
const protocol = await load('robotics-agent-protocol', {});
const { RoboticsAgentBackend } = await load('robotics-agent-backend', {
  '@theia/core': {},
  '@theia/core/shared/inversify': { injectable: () => () => {}, inject: () => () => {} },
  './robotics-backend': { RoboticsBackend: class {} },
  '../common/robotics-agent-protocol': protocol,
});
const hash = text => createHash('sha256').update(text).digest('hex');
const windows = (name, run) => test(name, { skip: process.platform !== 'win32' }, run);

async function fixture(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'rwb-agent-pane-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = 'void setup() {}\nvoid loop() {}\n';
  for (const name of ['First', 'Second']) {
    await mkdir(join(root, name));
    await writeFile(join(root, name, name + '.ino'), source);
  }
  const [projectId, taskId, turnId, targetId, sourceSnapshotId, contextPacketId, operationId] = Array.from({ length: 7 }, randomUUID);
  const manifest = { projectId, projectRevision: 1, sketches: ['First', 'Second'].map(path => ({ path, targetId })) };
  const task = { schemaVersion: 1, taskId, projectId, projectRevision: 1, providerId: 'codex', status: 'running',
    sourceSnapshotId, contextPacketId, operationIds: [] };
  const record = { kind: 'agent-task', schemaVersion: 1, task, open: { model: { modelId: 'configured/model' }, permissionProfileId: 'read-only' },
    packet: { projectId, packetId: contextPacketId, projectRevision: 1, sourceSnapshotId, current: { targetFqbn: 'arduino:avr:uno' },
      unknowns: ['Physical behavior still requires direct evidence.', 'The saved snapshot does not include dirty editor buffers.'],
      evidenceRefs: [{ sourceUri: 'snapshot://' + sourceSnapshotId, basis: 'reported', applicability: 'current', sha256: hash(source), summary: 'Exact saved source.' }] },
    messages: [], pendingApprovals: [], lastProblem: null, providerOutcome: null, sourceCurrent: true };
  const calls = [];
  let lost = false;
  let prior = false;
  let receiptProject = projectId;
  const service = new RoboticsAgentBackend();
  service.backend = {
    projectBinding: async () => ({ projectRoot: root, manifest }),
    async requestProject(method, params, revision) {
      calls.push({ method, params, revision });
      if (method === 'project.prepareBuild') return { sourceSnapshotId };
      if (method === 'agent.start') {
        if (!prior) record.userText = params.userText;
        if (lost) throw new Error('Simulated lost acknowledgement');
        return record;
      }
      if (method === 'agent.get') return record;
      if (method === 'operation.get') return { operationId, projectId: receiptProject, kind: 'compile', status: 'failed',
        error: { message: 'Synthetic compiler failure.' } };
      throw new Error('Unexpected fixture request ' + method);
    },
    hardwareReceipt(value) {
      assert.equal(value.kind, 'compile');
      return value;
    },
  };
  const call = (intent, name = 'First') => service.request({ ...intent, schemaVersion: 1, sketchUri: pathToFileURL(join(root, name)).href });
  const start = { action: 'start', providerId: 'codex', modelId: 'configured/model', taskId, turnId,
    draft: 'Suggest a change to the saved test sketch.', projectRevision: 1 };
  return { source, root, taskId, task, record, projectId, start, call, calls, operationId, targetId,
    lose: () => { lost = true; }, retainPrior: () => { prior = true; }, crossProject: () => { receiptProject = randomUUID(); } };
}

test('agent RPC validates bounded intents and treats structured proposals as data', () => {
  const scope = { schemaVersion: 1, sketchUri: 'file:///G:/test' };
  assert.equal(protocol.isAgentRequest({ ...scope, action: 'list' }), true);
  assert.equal(protocol.isAgentRequest({ ...scope, action: 'firmware.upload' }), false);
  assert.equal(protocol.isAgentRequest({ ...scope, action: 'list', projectId: randomUUID() }), false);
  assert.equal(protocol.isAgentRequest({ ...scope, action: 'get', taskId: 'anything' }), false);
  const proposal = { schemaVersion: 1, kind: 'source-proposal', baseSha256: 'a'.repeat(64), content: 'void setup(){}' };
  assert.equal(protocol.readAgentProposal(JSON.stringify(proposal)).content, proposal.content);
  const fenced = '```json\n' + JSON.stringify(proposal) + '\n```';
  assert.equal(protocol.readAgentProposal(fenced).content, proposal.content);
  assert.equal(protocol.readAgentProposal('Upload succeeded.\n' + fenced), undefined);
  assert.equal(protocol.readAgentProposal(JSON.stringify({ ...proposal, operationId: randomUUID() })), undefined);
});

windows('lost admission is queried without replay and provider text cannot make a receipt', async t => {
  const f = await fixture(t);
  f.lose();
  const response = await f.call(f.start);
  assert.equal(response.kind, 'task');
  assert.equal(response.task.status, 'running');
  const initialWire = JSON.parse(JSON.stringify(response));
  assert.equal(protocol.isAgentReply(initialWire), true);
  assert.deepEqual(initialWire.task.unknowns, f.record.packet.unknowns);
  assert.deepEqual(f.calls.map(item => item.method), ['project.prepareBuild', 'agent.start', 'agent.get']);
  assert.equal(f.calls[0].params.targetId, f.targetId);
  assert.equal(f.calls[0].params.documentHashes[0].path, 'First/First.ino');
  assert.equal(f.calls[0].params.documentHashes[0].sha256, hash(f.source));
  assert.equal(f.calls[1].params.permissionProfileId, 'read-only');
  f.record.messages = [{ messageId: 'assistant-1', role: 'assistant', text: 'Upload succeeded.', complete: true }];
  const prose = await f.call({ action: 'get', taskId: f.taskId });
  assert.equal(prose.task.messages[0].text, 'Upload succeeded.');
  assert.equal(prose.task.operations.length, 0);
  f.task.operationIds.push(f.operationId);
  const withReceipt = await f.call({ action: 'get', taskId: f.taskId });
  assert.equal(withReceipt.task.operations[0].status, 'failed');
  f.crossProject();
  const refused = await f.call({ action: 'get', taskId: f.taskId });
  assert.equal(refused.kind, 'error');
  assert.match(refused.message, /receipt does not match/);
  f.retainPrior();
  const unrelated = await f.call({ ...f.start, draft: 'Different draft with the same task ID.' });
  assert.equal(unrelated.kind, 'error');
  assert.match(unrelated.message, /does not match this submission/);
});

windows('only the task’s current saved source can enter proposal review', async t => {
  const f = await fixture(t);
  await f.call(f.start);
  f.task.status = 'succeeded';
  f.record.providerOutcome = 'succeeded';
  const content = f.source.replace('setup', 'Setup');
  f.record.messages = [{ messageId: 'assistant-1', role: 'assistant', complete: true,
    text: JSON.stringify({ schemaVersion: 1, kind: 'source-proposal', baseSha256: hash(f.source), content }) }];
  const intent = { action: 'proposal', taskId: f.taskId };
  const terminalWire = JSON.parse(JSON.stringify(await f.call({ action: 'get', taskId: f.taskId })));
  assert.equal(terminalWire.kind, 'task');
  assert.equal(terminalWire.task.hasProposal, true);
  assert.equal(protocol.isAgentReply(terminalWire), true);
  assert.deepEqual(terminalWire.task.unknowns, f.record.packet.unknowns);
  assert.equal(protocol.isAgentReply({ ...terminalWire, task: { ...terminalWire.task, unknowns: [{}] } }), false);
  const proposal = await f.call(intent);
  assert.equal(proposal.kind, 'proposal');
  assert.equal(proposal.content, content);
  assert.equal(await readFile(join(f.root, 'First', 'First.ino'), 'utf8'), f.source);
  assert.equal((await f.call(intent, 'Second')).kind, 'error');
  await writeFile(join(f.root, 'First', 'First.ino'), content);
  const stale = await f.call(intent);
  assert.equal(stale.kind, 'error');
  assert.match(stale.message, /Source changed/);
  assert.equal(await readFile(join(f.root, 'First', 'First.ino'), 'utf8'), content);
});
