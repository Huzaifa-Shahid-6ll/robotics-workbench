import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { basename, isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ConnectionHandler, JsonRpcConnectionHandler } from '@theia/core';
import { inject, injectable, interfaces } from '@theia/core/shared/inversify';
import { RoboticsBackend } from './robotics-backend';
import {
  agentArray, agentHash, agentObject, agentTaskItem, agentText, agentUuid,
  AgentReply, AgentTaskView, isAgentReply, isAgentRequest, readAgentProposal,
  RoboticsAgentService, roboticsAgentPath,
} from '../common/robotics-agent-protocol';

function sketchPath(uri: string): string {
  const url = new URL(uri);
  if (url.protocol !== 'file:' || url.host || url.search || url.hash) throw new Error('Open a local managed sketch.');
  const path = fileURLToPath(url);
  if (!/^[a-z]:[\\/]/i.test(path) || path.slice(2).includes(':') || !lstatSync(path).isDirectory()) {
    throw new Error('Open a local managed sketch.');
  }
  return realpathSync(path);
}

function primarySource(directory: string) {
  for (const extension of ['.ino', '.pde']) {
    const path = join(directory, basename(directory) + extension);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (!stat) continue;
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > 1024 * 1024 || realpathSync(path) !== path) break;
    const bytes = readFileSync(path);
    if (bytes.length <= 1024 * 1024 && !bytes.includes(0)) {
      new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return { path, sha256: createHash('sha256').update(bytes).digest('hex') };
    }
    break;
  }
  throw new Error('Review needs the ordinary saved UTF-8 main sketch file.');
}

const lastProposal = (record: Record<string, unknown>) => {
  const message = agentArray(record.messages).map(agentObject).reverse().find(item => item.role === 'assistant' && item.complete === true);
  return readAgentProposal(message?.text);
};

function reviewInstructions(projectRoot: string, source: ReturnType<typeof primarySource>): string {
  return '\n\n[Workbench read-only source review] Saved main sketch: ' +
    JSON.stringify(relative(projectRoot, source.path).replace(/\\/g, '/')) +
    '. If the request needs a source edit, only propose a full replacement for this file. Read its saved contents and respond with only JSON: ' +
    JSON.stringify({ schemaVersion: 1, kind: 'source-proposal', baseSha256: source.sha256, content: '<complete proposed source>' }) +
    '. Otherwise reply in ordinary text. Do not write source files.';
}

@injectable()
export class RoboticsAgentBackend implements RoboticsAgentService {
  @inject(RoboticsBackend) private readonly backend: RoboticsBackend;

  async request(value: unknown): Promise<AgentReply> {
    try {
      const reply = await this.execute(value);
      if (!isAgentReply(reply)) throw new Error('The companion returned an invalid presentation record.');
      return reply;
    } catch (error) {
      return { schemaVersion: 1, kind: 'error', message: (error instanceof Error ? error.message :
        'Agent request failed. Inspect retained task state before retrying.').slice(0, 2048) || 'Agent request failed.' };
    }
  }

  private async execute(value: unknown): Promise<AgentReply> {
    if (!isAgentRequest(value)) throw new Error('Invalid agent request.');
    const { projectRoot, manifest } = await this.backend.projectBinding();
    const directory = sketchPath(value.sketchUri);
    const child = relative(projectRoot, directory);
    if (isAbsolute(child) || child === '..' || child.startsWith('..' + sep)) throw new Error('The native sketch is outside the managed project.');
    const sketch = manifest.sketches.find(item => item.path.toLowerCase() === (child.replace(/\\/g, '/') || '.').toLowerCase());
    if (!sketch) throw new Error('The native sketch is outside the managed project.');
    const { projectId, projectRevision } = manifest;
    const request = (method: string, params: Record<string, unknown> = {}, revision?: number) =>
      this.backend.requestProject(method, params, revision);
    if (value.action === 'list') {
      const tasks = agentArray(await request('agent.list')).map(item => agentObject(item).task)
        .filter(agentTaskItem).map(({ taskId, providerId, status }) => ({ taskId, providerId, status }));
      return { schemaVersion: 1, kind: 'list', projectId, projectRevision, tasks };
    }
    if (value.action === 'inspect') {
      const result = agentObject(await request('agent.inspect', { providerId: value.providerId }));
      if (result.providerId !== value.providerId || !agentHash(result.protocolFingerprint) ||
          !agentText(result.executableVersion, 128) || (result.readiness !== 'ready' && result.readiness !== 'blocked' && result.readiness !== 'unknown')) {
        throw new Error('The provider readiness descriptor is invalid.');
      }
      const problem = agentObject(agentArray(result.problems)[0]);
      const detail = agentText(problem.nextAction, 1024) ? problem.nextAction :
        'Executable ' + result.executableVersion + '. Account and model availability are checked at turn admission.';
      return { schemaVersion: 1, kind: 'provider', providerId: value.providerId, readiness: result.readiness, detail };
    }
    const taskId = value.taskId;
    let record: Record<string, unknown>;
    if (value.action === 'start') {
      if (value.projectRevision !== projectRevision) throw new Error('The project changed. Refresh before submitting the draft.');
      const source = primarySource(directory);
      const saved = agentObject(await request('project.prepareBuild', { targetId: sketch.targetId,
        documentHashes: [{ path: relative(projectRoot, source.path).replace(/\\/g, '/'), sha256: source.sha256 }],
      }, projectRevision));
      if (!agentUuid(saved.sourceSnapshotId)) throw new Error('The companion did not return an identified saved source snapshot.');
      const userText = value.draft + reviewInstructions(projectRoot, source);
      try {
        record = agentObject(await request('agent.start', { taskId, clientTurnId: value.turnId, providerId: value.providerId,
          modelId: value.modelId, permissionProfileId: 'read-only', userText,
          sourceSnapshotId: saved.sourceSnapshotId,
        }, projectRevision));
      } catch (error) {
        // An admitted task may exist after a lost reply. Query its original ID without resubmitting it.
        const retained = await request('agent.get', { taskId }).catch(() => undefined);
        if (!retained) throw error;
        record = agentObject(retained);
      }
      const admitted = agentObject(record.task);
      const model = agentObject(agentObject(record.open).model);
      if (admitted.sourceSnapshotId !== saved.sourceSnapshotId || admitted.providerId !== value.providerId ||
          admitted.projectRevision !== projectRevision || model.modelId !== value.modelId || record.userText !== userText ||
          (record.turn && agentObject(record.turn).clientTurnId !== value.turnId)) {
        throw new Error('The retained task does not match this submission. Inspect the original task before resubmitting.');
      }
    } else {
      record = agentObject(await request('agent.get', { taskId }));
    }
    const scopedTask = this.assertRecord(record, taskId, projectId);
    if (value.action === 'proposal') {
      const proposal = lastProposal(record);
      if (scopedTask.status !== 'succeeded' || record.sourceCurrent !== true || !proposal) {
        throw new Error('There is no successful current source proposal for this task.');
      }
      const source = primarySource(directory);
      if (source.sha256 !== proposal.baseSha256 || typeof record.userText !== 'string' ||
          !record.userText.endsWith(reviewInstructions(projectRoot, source))) {
        throw new Error('Source changed or the proposal belongs to another sketch. Keep the retained proposal and review current source.');
      }
      return { schemaVersion: 1, kind: 'proposal', uri: pathToFileURL(source.path).href, ...proposal };
    }
    if (value.action === 'deny') {
      const approval = agentArray(record.pendingApprovals).map(agentObject).find(item => item.approvalId === value.approvalId);
      if (scopedTask.status !== 'awaiting-input' || !approval || !agentArray(approval.permittedScopes).includes('once') ||
          !agentText(approval.expiresAt, 64) || !(Date.parse(approval.expiresAt) > Date.now())) {
        throw new Error('This approval is expired or unavailable.');
      }
      const { approvalId, providerRequestId, turn, expectedProjectRevision, deviceId, artifactSha256 } = approval;
      record = agentObject(await request('agent.approval', { taskId, answer: {
        approvalId, providerRequestId, turn, expectedProjectRevision, deviceId, artifactSha256, decision: 'deny', scope: 'once',
      } }));
    } else if (value.action === 'interrupt' || value.action === 'reconcile') {
      record = agentObject(await request(value.action === 'interrupt' ? 'agent.interrupt' : 'agent.reconcile', { taskId }));
    }
    const task = this.assertRecord(record, taskId, projectId);
    const packet = agentObject(record.packet);
    const operations = await Promise.all(agentArray(task.operationIds).slice(-16).map(async operationId => {
      if (!agentUuid(operationId)) throw new Error('The task references an invalid operation.');
      const raw = await request('operation.get', { operationId });
      const receipt = this.backend.hardwareReceipt(raw);
      const row = agentObject(raw);
      if (receipt.operationId !== operationId || row.projectId !== projectId || !agentText(row.kind, 128)) {
        throw new Error('The operation receipt does not match this task.');
      }
      return { operationId, kind: row.kind, status: receipt.status, detail: receipt.error?.message.slice(0, 512) ?? '' };
    }));
    const boundedText = (value: unknown, length: number, fallback: string) => typeof value === 'string' && value.trim() ? value.slice(0, length) : fallback;
    const model = agentObject(agentObject(record.open).model);
    const view = {
      taskId, providerId: task.providerId, status: task.status, modelId: model.modelId,
      problem: record.lastProblem === null ? null : boundedText(record.lastProblem, 2048, 'Provider state unavailable.'),
      providerOutcome: record.providerOutcome, sourceSnapshotId: task.sourceSnapshotId,
      sourceCurrent: record.sourceCurrent === true, projectRevision: task.projectRevision, contextPacketId: task.contextPacketId,
      targetFqbn: agentObject(packet.current).targetFqbn ?? null,
      unknowns: agentArray(packet.unknowns).slice(0, 16).map(item => boundedText(item, 512, 'Unknown detail.')),
      omitted: agentArray(packet.omitted).length,
      hasProposal: task.status === 'succeeded' && record.sourceCurrent === true && !!lastProposal(record),
      messages: agentArray(record.messages).slice(-20).map(agentObject).map(item => ({
        messageId: item.messageId, role: item.role, text: typeof item.text === 'string' ? item.text.slice(0, 8192) : '', complete: item.complete,
      })),
      context: agentArray(packet.evidenceRefs).slice(0, 20).map(agentObject).map(item => ({
        sourceUri: item.sourceUri, basis: item.basis, applicability: item.applicability, summary: boundedText(item.summary, 1024, 'See retained context.'),
        sha256: item.sha256,
      })),
      operations,
      approvals: agentArray(record.pendingApprovals).slice(0, 16).map(agentObject).map(item => ({
        approvalId: item.approvalId, action: item.action, target: boundedText(item.targetSummary, 2048, 'See retained approval.'),
        expiresAt: item.expiresAt, canDeny: agentArray(item.permittedScopes).includes('once'),
      })),
    };
    return { schemaVersion: 1, kind: 'task', task: view as AgentTaskView };
  }

  private assertRecord(record: Record<string, unknown>, taskId: string, projectId: string) {
    const task = agentObject(record.task);
    const open = agentObject(record.open);
    const packet = agentObject(record.packet);
    if (record.kind !== 'agent-task' || record.schemaVersion !== 1 || !agentTaskItem(task) ||
        task.taskId !== taskId || task.projectId !== projectId || open.permissionProfileId !== 'read-only' ||
        packet.projectId !== projectId || packet.packetId !== task.contextPacketId ||
        packet.projectRevision !== task.projectRevision || packet.sourceSnapshotId !== task.sourceSnapshotId) {
      throw new Error('The retained task does not match the read-only managed project.');
    }
    return task;
  }
}

export function bindRoboticsAgentBackend(bind: interfaces.Bind): void {
  bind(RoboticsAgentBackend).toSelf().inSingletonScope();
  bind(ConnectionHandler).toDynamicValue(({ container }) => {
    const agent = container.get(RoboticsAgentBackend);
    return new JsonRpcConnectionHandler<RoboticsAgentService>(roboticsAgentPath, () =>
      Object.assign(Object.create(null), { request: (value: unknown) => agent.request(value) })
    );
  }).inSingletonScope();
}
