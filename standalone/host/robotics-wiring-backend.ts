import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, openSync, fstatSync, readSync, closeSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { ConnectionHandler, JsonRpcConnectionHandler } from '@theia/core';
import type { interfaces } from '@theia/core/shared/inversify';
import { RoboticsBackend } from './robotics-backend';
import type { DocumentCommit, DocumentCommitResult } from '../common/robotics-document-protocol';
import {
  type Definition, type Net, type PartDetail, type RoboticsWiringService as WiringRpc, type Stamp,
  type WiringEdit, type WiringReply, type WiringRequest, type WiringSnapshot,
  definition, hash, isWiringReply, isWiringRequest, net, record, revision,
  roboticsWiringPath, rows, rule, sameStamp, text, uuid,
} from '../common/robotics-wiring-protocol';

type Host = Pick<RoboticsBackend, 'projectBinding' | 'requestProject'>;
export type CommitReviewedManifest = (request: DocumentCommit, projectRoot: string) => Promise<DocumentCommitResult>;
type Snapshot = { view: WiringSnapshot; nets: Record<string, unknown>[] };
type Review = {
  id: string; stamp: Stamp; sketch: string; root: string; nextRevision: number; before: string; after: string;
  inverse: unknown[]; blocked: boolean; undo: boolean;
};
const limit = 128 * 1024;
const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const message = (error: unknown) => error instanceof Error ? error.message : 'Wiring action failed.';

function sketchInProject(uri: string, root: string, sketches: unknown): string {
  const url = new URL(uri);
  if (url.protocol !== 'file:' || url.host || url.search || url.hash) throw Error('Open a local managed sketch.');
  const requested = fileURLToPath(url);
  if (!isAbsolute(requested) || requested.startsWith(sep + sep) || process.platform === 'win32' && requested.slice(2).includes(':')) {
    throw Error('Open a local managed sketch.');
  }
  const sketch = realpathSync(requested);
  const path = relative(root, sketch);
  if (isAbsolute(path) || path === '..' || path.startsWith('..' + sep) ||
      !Array.isArray(sketches) || !sketches.some(item => record(item).path === (path.split(sep).join('/') || '.'))) {
    throw Error('The active sketch is outside this managed project.');
  }
  if (process.platform === 'win32' ? resolve(requested).toLowerCase() !== sketch.toLowerCase() : resolve(requested) !== sketch) {
    throw Error('Open the managed sketch from its canonical folder.');
  }
  return sketch;
}

function readManifest(root: string): string {
  const path = join(root, 'workbench.json');
  const entry = lstatSync(path);
  if (!entry.isFile() || entry.nlink !== 1 || entry.size > limit || realpathSync(path) !== path) {
    throw Error('The ordinary manifest is unavailable or exceeds 128 KiB.');
  }
  const fd = openSync(path, 'r');
  try {
    const opened = fstatSync(fd);
    if (opened.ino !== entry.ino || opened.dev !== entry.dev || opened.size !== entry.size) {
      throw Error('Manifest changed while opening it.');
    }
    const bytes = Buffer.alloc(entry.size + 1);
    let length = 0;
    while (length < bytes.length) {
      const count = readSync(fd, bytes, length, bytes.length - length, null);
      if (!count) break;
      length += count;
    }
    const body = bytes.subarray(0, length);
    const source = body.toString('utf8');
    const current = lstatSync(path);
    if (length !== entry.size || current.ino !== entry.ino || current.dev !== entry.dev ||
        current.size !== length || body.includes(0) || !Buffer.from(source, 'utf8').equals(body)) {
      throw Error('Manifest changed during the read or is outside the writable UTF-8 contract.');
    }
    return source;
  } finally {
    closeSync(fd);
  }
}

function serialize(next: Record<string, unknown>, previous: string): string {
  const eol = previous.includes('\r\n') ? '\r\n' : '\n';
  const indentation = previous.match(/\n([ \t]+)"/)?.[1] ?? (previous.includes('\n') ? '  ' : '');
  return JSON.stringify(next, null, indentation).split('\n').join(eol) + (previous.endsWith('\n') ? eol : '');
}

function definitionRef(value: unknown): Definition | null {
  if (value === null) return null;
  if (!definition(value)) throw Error('The component definition reference is malformed.');
  return value;
}
function checkedReply(reply: WiringReply): WiringReply {
  if (!isWiringReply(reply)) throw Error('Wiring data is invalid or exceeds the standalone display bound.');
  return reply;
}
function toPartDetail(value: Record<string, unknown>, expected: Definition | null): PartDetail | null {
  if (value.definition === null) return null;
  const raw = record(value.definition);
  if (!expected || raw.schemaVersion !== 1 || raw.definitionId !== expected.definitionId ||
      raw.definitionVersion !== expected.definitionVersion || !Array.isArray(raw.sources) || !Array.isArray(raw.pins)) {
    throw Error('The component definition changed. Refresh before inspecting it.');
  }
  const projectFact = (label: string, value: unknown): PartDetail['facts'][number] => {
    const fact = record(value);
    return {
      label, value: fact.value as number | null, unit: fact.unit as string, classification: fact.classification as string,
      conditions: fact.conditions as string, applicability: fact.applicability as string, sourceId: fact.sourceId as string,
      reviewStatus: fact.reviewStatus as string, unknownReason: fact.unknownReason as string | null,
    };
  };
  const facts = Object.entries(record(raw.facts)).map(([label, value]) => projectFact(label, value));
  for (const value of raw.pins) {
    const pin = record(value);
    if (pin.driveVoltage) facts.push(projectFact(`${pin.pinId} drive voltage`, pin.driveVoltage));
    if (pin.voltageRange) {
      const range = record(pin.voltageRange);
      facts.push(
        projectFact(`${pin.pinId} minimum voltage (${range.minimumInclusive ? 'inclusive' : 'exclusive'})`, range.minimum),
        projectFact(`${pin.pinId} maximum voltage (${range.maximumInclusive ? 'inclusive' : 'exclusive'})`, range.maximum),
      );
    }
  }
  return {
    model: raw.model as string, classification: raw.classification as string, facts,
    sources: raw.sources.map(value => {
      const source = record(value);
      if (!text(source.sourceId, 256) || !text(source.uri, 4096) ||
          !text(source.location, 1024) || !text(source.reviewStatus, 32)) {
        throw Error('The catalog returned an invalid definition source.');
      }
      return { sourceId: source.sourceId, uri: source.uri, location: source.location, reviewStatus: source.reviewStatus };
    }),
  };
}

function operations(edit: Exclude<WiringEdit, { kind: 'undo' }>, snapshot: Snapshot): unknown[] {
  const { view } = snapshot;
  const requireComponent = (id: string) => {
    if (!view.parts.some(part => part.componentId === id)) throw Error('Component is outside this design.');
  };
  const requireNet = (id: string) => {
    const original = snapshot.nets.find(net => net.netId === id);
    if (!original) throw Error('Net is outside this design.');
    return original;
  };
  const requireDefinition = (ref: Definition | null) => {
    if (ref && !view.catalog.some(item => item.definitionId === ref.definitionId && item.definitionVersion === ref.definitionVersion)) {
      throw Error('The exact definition version is outside this project catalog.');
    }
  };
  switch (edit.kind) {
    case 'add-part':
      requireDefinition(edit.definition);
      return [{ type: 'component.add', component: { componentId: randomUUID(), label: edit.label, definition: edit.definition,
        identityStatus: edit.definition ? 'resolved' : 'unresolved' } }];
    case 'rename-part':
      requireComponent(edit.componentId);
      return [{ type: 'component.rename', componentId: edit.componentId, label: edit.label }];
    case 'set-definition':
      requireComponent(edit.componentId);
      requireDefinition(edit.definition);
      return [{ type: 'component.resolve', componentId: edit.componentId, definition: edit.definition }];
    case 'remove-part':
      requireComponent(edit.componentId);
      return [{ type: 'component.remove', componentId: edit.componentId, removeBindings: edit.removeBindings }];
    case 'remove-net':
      requireNet(edit.netId);
      return [{ type: 'net.remove', netId: edit.netId }];
    case 'set-net': {
      const previous = edit.netId ? requireNet(edit.netId) : { netId: randomUUID(), intent: { designState: 'proposed' } };
      for (const member of edit.members) {
        if (!view.pins[member.componentId]?.some(pin => pin.pinId === member.pinId ||
            pin.aliases.some(alias => alias.toLowerCase() === member.pinId.toLowerCase()))) {
          throw Error('A requested endpoint is outside the current pin definitions.');
        }
      }
      return [{ type: 'net.set', net: { ...previous, label: edit.label, members: edit.members } }];
    }
  }
}

function changeSummary(edit: WiringEdit, snapshot: WiringSnapshot, next: Record<string, unknown>): string[] {
  const endpoints = (net: Net) => net.members.map(member => {
    const part = snapshot.parts.find(part => part.componentId === member.componentId);
    const pin = snapshot.pins[member.componentId]?.find(pin => pin.pinId === member.pinId);
    return [part?.label ?? member.componentId, pin?.label ?? member.pinId].join(' / ');
  });
  if (edit.kind === 'rename-part') {
    const part = snapshot.parts.find(part => part.componentId === edit.componentId);
    return [`Rename ${part?.label} to ${edit.label}`];
  }
  if (edit.kind === 'add-part') return [`Add ${edit.label}`];
  if (edit.kind === 'remove-part' || edit.kind === 'set-definition') {
    const part = snapshot.parts.find(part => part.componentId === edit.componentId);
    return snapshot.nets.filter(net => net.members.some(member => member.componentId === edit.componentId))
      .map(net => `${part?.label} is used by ${net.label || net.netId}`);
  }
  if (edit.kind === 'undo' || !rows(next.nets, 1000, net)) return [];
  const old = snapshot.nets.find(net => net.netId === edit.netId);
  const after = next.nets.find(net => net.netId === edit.netId || !edit.netId && !snapshot.nets.some(item => item.netId === net.netId));
  const summary = [];
  if (old) summary.push(`Before · ${old.label || old.netId}`, ...endpoints(old));
  if (after) summary.push(`Proposed · ${after.label || after.netId}`, ...endpoints(after));
  return summary;
}

/** The companion prepares and accepts the transaction. The host alone performs the guarded document write. */
export class StandaloneWiring {
  private busy = false;
  private pending?: Review;
  private last?: { stamp: Stamp; sketch: string; inverse: unknown[] };

  constructor(private readonly host: Host, private readonly commitManifest: CommitReviewedManifest) {}

  async request(value: unknown): Promise<WiringReply> {
    if (!isWiringRequest(value)) return { schemaVersion: 1, kind: 'error', message: 'Invalid standalone wiring action.' };
    if (this.busy) return { schemaVersion: 1, kind: 'error', message: 'Another wiring action is in progress.' };
    this.busy = true;
    try {
      return checkedReply(await this.dispatch(value));
    } catch (error) {
      return { schemaVersion: 1, kind: 'error', message: message(error).slice(0, 2048) || 'Wiring action failed.' };
    } finally {
      this.busy = false;
    }
  }

  private async snapshot(root: string, sketch: string, projectId: string): Promise<Snapshot> {
    const data = record(await this.host.requestProject('wiring.snapshot', {}));
    const manifest = record(data.manifest);
    if (manifest.schemaVersion !== 1 || manifest.projectId !== projectId || !revision(manifest.projectRevision) ||
        !hash(data.manifestSha256) || !text(manifest.name, 1024) || !Array.isArray(manifest.components) ||
        !rows(manifest.nets, 1000, net)) throw Error('The companion returned an invalid or differently scoped manifest.');
    const stamp = { projectId, projectRevision: manifest.projectRevision, manifestSha256: data.manifestSha256 };
    const view: WiringSnapshot = {
      stamp, name: manifest.name, manifestUri: pathToFileURL(join(root, 'workbench.json')).href,
      parts: manifest.components.map(value => {
        const part = record(value), properties = record(part.properties);
        return {
          componentId: part.componentId as string, label: part.label as string, definition: definitionRef(part.definition),
          role: text(properties.role, 256) ? properties.role : null,
          notes: text(properties.notes, 4096) ? properties.notes : null,
        };
      }),
      nets: manifest.nets, pins: data.pins as WiringSnapshot['pins'], catalog: data.catalog as WiringSnapshot['catalog'],
      rules: data.rules as WiringSnapshot['rules'], observations: data.confirmations as WiringSnapshot['observations'],
      canUndo: !!this.last && this.last.sketch === sketch && sameStamp(this.last.stamp, stamp),
    };
    checkedReply({ schemaVersion: 1, kind: 'snapshot', snapshot: view });
    return { view, nets: manifest.nets.map(record) };
  }

  private async dispatch(value: WiringRequest): Promise<WiringReply> {
    const { projectRoot: root, manifest } = await this.host.projectBinding();
    const sketch = sketchInProject(value.sketchUri, root, manifest.sketches);
    const snapshot = await this.snapshot(root, sketch, manifest.projectId);
    const { view } = snapshot;
    if (value.action === 'snapshot') return { schemaVersion: 1, kind: 'snapshot', snapshot: view };
    // A stale preview can be discarded by its original scope, even after the source changed.
    if (value.action === 'discard') {
      this.reviewFor(value, root, sketch);
      this.pending = undefined;
      return { schemaVersion: 1, kind: 'discarded' };
    }
    if (!sameStamp(value.stamp, view.stamp)) throw Error('Design changed. Preserve the draft, refresh, and review it again.');
    if (value.action === 'inspect') {
      const part = view.parts.find(part => part.componentId === value.componentId);
      if (!part) throw Error('Component is outside this design.');
      const data = record(await this.host.requestProject('component.inspect', { componentId: value.componentId }));
      if (data.projectRevision !== view.stamp.projectRevision || record(data.component).componentId !== part.componentId ||
          digest(readManifest(root)) !== view.stamp.manifestSha256) throw Error('Component changed during inspection.');
      return { schemaVersion: 1, kind: 'detail', stamp: view.stamp, componentId: part.componentId, detail: toPartDetail(data, part.definition) };
    }
    if (value.action === 'commit') return this.commit(this.reviewFor(value, root, sketch));
    if (value.action !== 'review') throw Error('Invalid wiring action.');
    const undo = value.edit.kind === 'undo';
    const patch = value.edit.kind === 'undo'
      ? (view.canUndo ? this.last?.inverse : undefined)
      : operations(value.edit, snapshot);
    if (!patch?.length) throw Error('There is no undo for this exact saved design.');
    const { projectId, projectRevision, manifestSha256 } = view.stamp;
    const before = readManifest(root);
    if (digest(before) !== manifestSha256) throw Error('Manifest changed before the review.');
    const plan = record(await this.host.requestProject('wiring.plan', { expectedManifestSha256: manifestSha256, operations: patch }, projectRevision));
    const next = record(plan.next);
    if (plan.schemaVersion !== 1 || plan.projectId !== projectId || plan.expectedProjectRevision !== projectRevision ||
        plan.manifestSha256 !== manifestSha256 || !uuid(plan.previewId) || !isDeepStrictEqual(plan.previous, JSON.parse(before)) ||
        next.schemaVersion !== 1 || next.projectId !== projectId || !revision(next.projectRevision) ||
        ![projectRevision, projectRevision + 1].includes(next.projectRevision) || !Array.isArray(plan.inverseOperations) ||
        !rows(plan.rules, 1000, rule) || !rows(plan.changes, 200, (entry): entry is string => text(entry, 4096)) ||
        plan.confirmationInvalidated !== (next.projectRevision !== projectRevision) || readManifest(root) !== before) {
      throw Error('Design changed during review or the companion returned a mismatched plan.');
    }
    const after = next.projectRevision === projectRevision ? before : serialize(next, before);
    if (Buffer.byteLength(after) > limit) throw Error('Reviewed manifest would exceed 128 KiB.');
    const reply = checkedReply({ schemaVersion: 1, kind: 'review', stamp: view.stamp, review: {
      previewId: plan.previewId, rules: plan.rules,
      changes: plan.confirmationInvalidated ? [...changeSummary(value.edit, view, next), ...plan.changes] : plan.changes,
      invalidatesObservations: plan.confirmationInvalidated,
    } });
    this.pending = {
      id: plan.previewId, root, sketch, stamp: view.stamp, nextRevision: next.projectRevision, before, after,
      inverse: plan.inverseOperations, blocked: plan.rules.some(rule => rule.outcome === 'fail' && rule.severity === 'error'), undo,
    };
    return reply;
  }

  private reviewFor(value: { stamp: Stamp; previewId: string }, root: string, sketch: string): Review {
    const review = this.pending;
    if (!review || review.id !== value.previewId || !sameStamp(review.stamp, value.stamp) ||
        review.root !== root || review.sketch !== sketch) throw Error('Wiring review expired or belongs to another sketch.');
    return review;
  }

  private async commit(review: Review): Promise<WiringReply> {
    if (review.blocked) throw Error('Correct the blocking design rules before committing.');
    const { projectId, projectRevision, manifestSha256 } = review.stamp;
    const check = async () => {
      const binding = await this.host.projectBinding();
      if (binding.projectRoot !== review.root || binding.manifest.projectId !== projectId ||
          binding.manifest.projectRevision !== projectRevision || readManifest(review.root) !== review.before) {
        throw Error('Design changed since review. Saved files and the proposal were preserved.');
      }
      if (record(await this.host.requestProject('wiring.check', {
        previewId: review.id, expectedManifestSha256: manifestSha256,
      }, projectRevision)).current !== true) throw Error('The companion did not confirm the current review.');
    };
    await check();
    if (review.after !== review.before) {
      const retained = record(await this.host.requestProject('review.save', { taskId: review.id, snapshot: {
        schemaVersion: 1, taskId: review.id, root: review.root, files: [{
          id: randomUUID(), path: 'workbench.json', baselineText: review.before, baselineSha256: manifestSha256,
          baselineHost: null, proposedText: review.after, effect: 'proposed', conflict: null,
        }], omitted: [],
      } }));
      if (!uuid(retained.artifactId) || !hash(retained.sha256)) throw Error('The reviewed draft could not be retained.');
      await check();
      let result: DocumentCommitResult;
      try {
        result = await this.commitManifest({
          uri: pathToFileURL(join(review.root, 'workbench.json')).href,
          base: review.before, content: review.after, bom: false,
        }, review.root);
      } catch {
        result = 'unavailable';
      }
      if (result !== 'saved') {
        if (result === 'unavailable') this.pending = undefined;
        throw Error(`Manifest save ${result}. Inspect the saved file and retained review before retrying.`);
      }
    }
    const savedHash = digest(review.after);
    // Once the write may have landed, an old commit must not replay.
    this.pending = undefined;
    try {
      if (readManifest(review.root) !== review.after) throw Error('The saved bytes differ from the reviewed bytes.');
      const accepted = record(await this.host.requestProject('wiring.accept', { previewId: review.id, manifestSha256: savedHash }, review.nextRevision));
      if (accepted.kind !== 'wiring-commit' || accepted.previewId !== review.id || accepted.projectRevision !== review.nextRevision ||
          accepted.manifestSha256 !== savedHash || !uuid(accepted.migrationArtifactId)) throw Error('The companion receipt was not confirmed.');
    } catch (error) {
      if (review.after !== review.before) {
        this.last = undefined;
        throw Error(`The manifest save returned before history acceptance could be verified. Inspect the saved file and retained review. ${message(error)}`);
      }
      throw error;
    }
    const stamp = { projectId, projectRevision: review.nextRevision, manifestSha256: savedHash };
    if (review.after !== review.before) this.last = review.undo ? undefined : { stamp, sketch: review.sketch, inverse: review.inverse };
    return { schemaVersion: 1, kind: 'committed', stamp };
  }
}

export function bindRoboticsWiring(bind: interfaces.Bind, commit: CommitReviewedManifest): void {
  bind(ConnectionHandler).toDynamicValue(({ container }) => {
    const wiring = new StandaloneWiring(container.get(RoboticsBackend), commit);
    return new JsonRpcConnectionHandler<WiringRpc>(roboticsWiringPath, () =>
      Object.assign(Object.create(null), {
        request: (value: unknown) => process.env.RWB_SPIKE_ENABLED === '1' ? wiring.request(value)
          : Promise.resolve({ schemaVersion: 1, kind: 'error', message: 'Standalone wiring is unavailable.' } as const),
      }),
    );
  }).inSingletonScope();
}
