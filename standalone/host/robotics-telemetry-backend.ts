import { randomUUID } from 'node:crypto';
import { lstatSync, realpathSync } from 'node:fs';
import { isAbsolute, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConnectionHandler, JsonRpcConnectionHandler } from '@theia/core';
import { interfaces } from '@theia/core/shared/inversify';
import type { RoboticsBackend } from './robotics-backend';
import {
  RoboticsTelemetryService, roboticsTelemetryPath, isTelemetryIntent, object, id, integer, elapsed, text,
  type Action, type Actions, type Comparison, type Device, type Gap, type Profile, type Receipt, type Recording, type Reply, type Replay, type Selection,
} from '../common/robotics-telemetry-protocol';

const rawRange = { timeBasis: 'host-receive', startMs: 0, endMs: Number.MAX_SAFE_INTEGER };
type Dispatch = Pick<RoboticsBackend, 'projectBinding' | 'requestProject' | 'hardwareReceipt'>;
const fail = (message: string): never => { throw new Error(message); };
const invalid = () => fail('The companion returned telemetry outside the expected identity or shape.');
const hash = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const array = (value: unknown, limit: number): unknown[] => Array.isArray(value) && value.length <= limit ? value : invalid();
const strings = (value: unknown, limit: number, max: number): string[] => array(value, limit).map(item => text(item, max) ? item : invalid());

function boundSketch(uri: string, root: string, sketches: { path: string }[]): void {
  const url = new URL(uri);
  if (url.protocol !== 'file:' || url.host || url.search || url.hash) fail('Open a local managed sketch to use Test.');
  const path = fileURLToPath(url);
  if (!lstatSync(path).isDirectory()) fail('Open a local managed sketch to use Test.');
  const child = relative(root, realpathSync(path));
  if (isAbsolute(child) || child === '..' || child.startsWith('..' + sep) ||
      !sketches.some(item => item.path.toLowerCase() === (child.replaceAll('\\', '/') || '.').toLowerCase())) {
    fail('This sketch is outside the managed Test project.');
  }
}

function profile(value: unknown): Profile {
  const p = object(value);
  if (!id(p.id) || p.parserVersion !== 'telemetry-v1' || !text(p.mode, 32) || !hash(p.configurationSha256)) return invalid();
  const channels = array(p.channels, 64).map(item => {
    const c = object(item);
    if (!text(c.channelId, 128) || !text(c.label, 128) || !(c.unit === null || text(c.unit, 32))) return invalid();
    return { channelId: c.channelId, label: c.label, unit: c.unit };
  });
  return { id: p.id, mode: p.mode, configurationSha256: p.configurationSha256, channels };
}

function gaps(value: unknown, raw = false): Gap[] {
  return array(value, raw ? 16 : 10000).map(item => {
    const g = object(item);
    if (raw && (!text(g.startElapsedNs, 32) || !/^\d+$/.test(g.startElapsedNs) ||
      !(g.endElapsedNs === null || text(g.endElapsedNs, 32) && /^\d+$/.test(g.endElapsedNs)))) return invalid();
    const start = raw ? Number(g.startElapsedNs) / 1e6 : g.startHostReceiveMs;
    const end = raw ? g.endElapsedNs === null ? null : Number(g.endElapsedNs) / 1e6 : g.endHostReceiveMs;
    if (!text(g.cause, 128) || !id(g.connectionSessionId) || !elapsed(start) ||
      !(end === null || elapsed(end) && end >= start) || !(g.lostBytes === null || integer(g.lostBytes, 0))) return invalid();
    return { cause: g.cause, connectionSessionId: g.connectionSessionId, startHostReceiveMs: start, endHostReceiveMs: end, lostBytes: g.lostBytes };
  });
}

function statistics(value: unknown) {
  return array(value, 64).map(item => {
    const s = object(item);
    const measurement = (v: unknown) => v === null || typeof v === 'number' && Number.isFinite(v) ? v : invalid();
    if (!text(s.channelId, 128) || !(s.unit === null || text(s.unit, 32)) || !integer(s.count, 0)) return invalid();
    return { channelId: s.channelId, unit: s.unit, count: s.count, min: measurement(s.min), max: measurement(s.max), mean: measurement(s.mean) };
  });
}

function comparison(value: unknown, ids: [string, string]): Comparison {
  const c = object(value);
  if (typeof c.compatible !== 'boolean' || JSON.stringify(c.experimentIds) !== JSON.stringify(ids)) return invalid();
  const warnings = strings(c.warnings, 64, 1024);
  if (c.compatible !== (warnings.length === 0)) return invalid();
  const differences = array(c.differences, 20).map(item => {
    const d = object(item);
    const values = strings(d.values, 2, 2048);
    if (!text(d.field, 128) || values.length !== 2) return invalid();
    return { field: d.field, values: [values[0], values[1]] as [string, string] };
  });
  // Keep the repository's incompatibilities authoritative. Never publish its exploratory overlay.
  if (!c.compatible) return { compatible: false, warnings, differences, metrics: [] };
  const series = array(c.series, 2);
  if (series.length !== 2) return invalid();
  const metrics = series.map((item, index) => {
    const s = object(item), w = object(s.window);
    if (s.seriesKey !== ids[index] + ':' + w.derivationId || !id(w.derivationId) || w.timeBasis !== 'host-receive') return invalid();
    return { experimentId: ids[index], statistics: statistics(w.statistics) };
  });
  const key = (s: Comparison['metrics'][number]['statistics']) => JSON.stringify(s.map(stat => [stat.channelId, stat.unit]));
  if (!metrics[0].statistics.length || metrics[0].statistics.some(stat => !stat.unit) ||
    key(metrics[0].statistics) !== key(metrics[1].statistics)) return invalid();
  return { compatible: true, warnings, differences, metrics };
}

export class RoboticsTelemetryBackend implements RoboticsTelemetryService {
  constructor(private readonly backend: Dispatch) {}

  async request(input: unknown): Promise<Reply> {
    try {
      if (!isTelemetryIntent(input)) return fail('Invalid standalone Test request.');
      const { projectRoot, manifest } = await this.backend.projectBinding();
      boundSketch(input.sketchUri, projectRoot, manifest.sketches);
      if (input.projectId && input.projectId !== manifest.projectId) return fail('The managed project changed. Reopen Test.');
      const p = input.params;
      if ('projectRevision' in p && p.projectRevision !== manifest.projectRevision) return fail('The project revision changed. Refresh Test before continuing.');
      const request = (method: string, params: Record<string, unknown>, revision?: number, requestId?: string) =>
        this.backend.requestProject(method, params, revision, requestId);
      const parseReceipt = (value: unknown, kind?: string): Receipt => {
        const info = object(value);
        const receipt = this.backend.hardwareReceipt(value);
        if (info.projectId !== manifest.projectId || !['serial-capture', 'experiment-record'].includes(String(info.kind)) ||
            (kind !== undefined && info.kind !== kind)) return invalid();
        const derivation = receipt.result?.derivationId;
        return { operationId: receipt.operationId, status: receipt.status,
          ...(receipt.error ? { error: receipt.error.message } : {}),
          ...(info.kind === 'experiment-record' && receipt.status === 'succeeded' && id(derivation) ? { derivationId: derivation } : {}) };
      };
      const admit = async (method: string, params: Record<string, unknown>, kind: string) => {
        const requestId = randomUUID();
        let receipt: unknown;
        try { receipt = await request(method, params, manifest.projectRevision, requestId); }
        catch (error) {
          // Check the original admission once, without sending the effect again.
          receipt = await request('operation.get', { requestId }).catch(() => { throw error; });
        }
        if (object(receipt).requestId !== requestId) return invalid();
        return parseReceipt(receipt, kind);
      };
      const inspect = async (derivationId: string) => {
        const i = object(await request('telemetry.inspect', { derivationId }));
        if (!id(i.recordingId) || !integer(i.projectRevision, 1)) return invalid();
        return { recordingId: i.recordingId, projectRevision: i.projectRevision, profile: profile(i.profile) };
      };
      const refreshDevices = async (): Promise<Device[]> => {
        const result = object(await request('device.discover', {}));
        const devices: Device[] = [];
        for (const item of array(result.devices, 1024)) {
          const d = object(item), o = object(d.observation);
          if (o.connected !== true || o.identityStatus !== 'identified') continue;
          if (!id(o.deviceId) || !id(o.observationId) || !text(o.transportPath, 256) || !text(d.state, 64)) return invalid();
          devices.push({ deviceId: o.deviceId, observationId: o.observationId, port: o.transportPath, state: d.state });
        }
        return devices;
      };
      const run = (value: unknown, expected?: string) => {
        const r = object(value);
        if (r.kind !== 'experiment-run' || r.projectId !== manifest.projectId || !id(r.experimentId) ||
          (expected !== undefined && r.experimentId !== expected)) return invalid();
        return { experimentId: r.experimentId };
      };
      const rev = manifest.projectRevision;
      let result: Actions[Action][1];
      switch (input.action) {
        case 'snapshot': {
          const s = object(await request('telemetry.snapshot', {})), project = object(s.project);
          if (project.projectId !== manifest.projectId || project.projectRevision !== rev || !text(project.name, 512)) return invalid();
          const recordings = array(s.recordings, 200).map((item): Recording => {
            const r = object(item), completion = r.completion;
            if (!id(r.recordingId) || !integer(r.projectRevision, 1) || !text(r.startedAt, 64) || !id(r.device) ||
              !(r.artifactSha256 === null || hash(r.artifactSha256)) ||
              !(completion === 'active' || completion === 'complete' || completion === 'partial' || completion === 'unavailable')) return invalid();
            return { recordingId: r.recordingId, projectRevision: r.projectRevision, startedAt: r.startedAt,
              completion, device: r.device, artifactSha256: r.artifactSha256, limitations: strings(r.limitations, 32, 4096) };
          });
          const runs = array(s.runs, 100).map(item => {
            const r = object(item);
            if (!id(r.experimentId) || !id(r.revisionId) || !integer(r.projectRevision, 1) || !text(r.title, 512) ||
              !text(r.lifecycle, 32) || !text(r.outcome, 32)) return invalid();
            return { experimentId: r.experimentId, revisionId: r.revisionId, projectRevision: r.projectRevision,
              title: r.title, lifecycle: r.lifecycle, outcome: r.outcome,
              recordingIds: array(r.recordingIds, 100).map(item => id(item) ? item : invalid()),
              limitations: strings(r.limitations, 32, 4096) };
          });
          const procedures = array(s.procedures, 100).map(item => {
            const d = object(item);
            if (!id(d.procedureId) || !integer(d.version, 1) || !text(d.title, 512)) return invalid();
            return { procedureId: d.procedureId, version: d.version, title: d.title };
          });
          result = { project: { projectId: manifest.projectId, projectRevision: rev, name: project.name },
            recordings, profiles: array(s.profiles, 101).map(profile), procedures, runs };
          break;
        }
        case 'devices': result = await refreshDevices(); break;
        case 'capture': {
          const { deviceId, observationId, baudRate, durationMs } = input.params;
          if (!(await refreshDevices()).some(d => d.deviceId === deviceId && d.observationId === observationId))
            return fail('The selected device observation changed. Refresh and select the target again.');
          const current = await this.backend.projectBinding();
          if (current.manifest.projectId !== manifest.projectId || current.manifest.projectRevision !== rev)
            return fail('The project changed while checking the target. Refresh Test.');
          result = await admit('serial.capture', { deviceId, expectedDeviceObservationId: observationId, baudRate, durationMs }, 'serial-capture');
          break;
        }
        case 'stopCapture': result = parseReceipt(await request('telemetry.stopCapture', { recordingId: input.params.recordingId }, rev), 'serial-capture'); break;
        case 'operation': {
          const receipt = parseReceipt(await request('operation.get', input.params));
          if (receipt.operationId !== input.params.operationId) return invalid();
          result = receipt;
          break;
        }
        case 'derive': {
          const { recordingId, profileId } = input.params;
          result = await admit('telemetry.derive', { recordingId, profileId }, 'experiment-record');
          break;
        }
        case 'live': {
          const l = object(await request('telemetry.live', input.params)), live = object(l.live), window = object(l.window);
          if (live.recordingId !== input.params.recordingId || live.captureActive !== true || !text(live.text, 65536) || !integer(live.omittedBytes, 0)) return invalid();
          result = { recordingId: input.params.recordingId, text: live.text, omittedBytes: live.omittedBytes,
            gaps: window.gaps === undefined ? [] : gaps(window.gaps), issueCount: window.issues === undefined ? 0 : array(window.issues, 100).length,
            displayResolution: text(window.displayResolution, 4096) ? window.displayResolution : 'Bounded live text preview.' };
          break;
        }
        case 'raw': {
          const r = object(await request('recording.query', { ...input.params, range: rawRange, channelIds: [], limit: 100 }));
          if (r.recordingId !== input.params.recordingId || !text(r.text, 4096) || !text(r.bytesBase64, 5464) ||
            !(r.nextCursor === null || text(r.nextCursor, 1024)) || !integer(r.omittedGaps, 0)) return invalid();
          result = { recordingId: input.params.recordingId, text: r.text, bytesBase64: r.bytesBase64,
            nextCursor: r.nextCursor, gaps: gaps(r.gaps, true), omittedGaps: r.omittedGaps };
          break;
        }
        case 'inspect': result = await inspect(input.params.derivationId); break;
        case 'replay': {
          const { derivationId, channelId, start, end } = input.params;
          const i = await inspect(derivationId);
          const chosen = i.profile.channels.find(c => c.channelId === channelId);
          if (!chosen) return fail('The retained parser has no selected channel.');
          const channelIds: [string] = [channelId];
          const query = { derivationId, channelIds, timeBasis: 'host-receive' as const, start, end };
          const w = object(await request('telemetry.query', query));
          if (w.recordingId !== i.recordingId || w.derivationId !== derivationId || w.configurationSha256 !== i.profile.configurationSha256 ||
            w.parserVersion !== 'telemetry-v1' || w.timeBasis !== query.timeBasis || w.start !== start || w.end !== end ||
            JSON.stringify(w.channelIds) !== JSON.stringify(channelIds) || !hash(w.rawSha256) || !hash(w.derivationSha256) ||
            !integer(w.totalSamples, 0) || !text(w.displayResolution, 4096)) return invalid();
          const selection: Selection = { ...query, schemaVersion: 1, recordingId: i.recordingId, projectRevision: i.projectRevision,
            parserVersion: 'telemetry-v1', configurationSha256: i.profile.configurationSha256 };
          const samples: Replay['samples'] = array(w.samples, 500).map(item => {
            const s = object(item);
            if (s.channelId !== channelId || s.unit !== chosen.unit || typeof s.value !== 'number' || !Number.isFinite(s.value) ||
              !elapsed(s.hostReceiveMs) || s.hostReceiveMs < start || s.hostReceiveMs > end) return invalid();
            const raw = array(s.raw, 1024).map(item => {
              const r = object(item);
              const lastSequence = r.lastSequence;
              if (!id(r.connectionSessionId) || !integer(r.sequence, 0) || !integer(r.byteStart, 0) || !integer(r.byteEnd, 0) ||
                (lastSequence === undefined && r.byteEnd < r.byteStart) ||
                (lastSequence !== undefined && !integer(lastSequence, r.sequence + 1))) return invalid();
              return { connectionSessionId: r.connectionSessionId, sequence: r.sequence, byteStart: r.byteStart, byteEnd: r.byteEnd,
                ...(lastSequence === undefined ? {} : { lastSequence }) };
            });
            if (!raw.length) return invalid();
            return { value: s.value, hostReceiveMs: s.hostReceiveMs, unit: chosen.unit, raw };
          });
          const issues = array(w.issues, 10000).map(item => {
            const issue = object(item);
            if (!text(issue.code, 64) || !text(issue.message, 1024) || !elapsed(issue.hostReceiveMs)) return invalid();
            return { code: issue.code, message: issue.message, hostReceiveMs: issue.hostReceiveMs };
          });
          result = { selection, samples, issues, gaps: gaps(w.gaps), totalSamples: w.totalSamples, displayResolution: w.displayResolution,
            statistics: statistics(w.statistics), rawSha256: w.rawSha256, derivationSha256: w.derivationSha256,
            segmentSha256s: array(w.segmentSha256s, 1024).map(item => hash(item) ? item : invalid()) };
          break;
        }
        case 'createRun': {
          const { procedureId, recordingId, setup } = input.params;
          result = run(await request('experiment.create', { procedureId, recordingId, setup, parameters: {} }, rev));
          break;
        }
        case 'transitionRun': {
          const { experimentId, expectedRevisionId, lifecycle } = input.params;
          result = run(await request('experiment.transition', { experimentId, expectedRevisionId, lifecycle }, rev), experimentId);
          break;
        }
        case 'attachRun': {
          const { experimentId, expectedRevisionId, selection } = input.params;
          result = run(await request('experiment.attach', { experimentId, expectedRevisionId, selection }, rev), experimentId);
          break;
        }
        case 'compare': {
          const { experimentIds, revisionIds } = input.params;
          const compared = comparison(await request('experiment.compare', { experimentIds }), experimentIds);
          const latest = object(await request('telemetry.snapshot', {}));
          const runs = array(latest.runs, 100).map(object);
          if (object(latest.project).projectId !== manifest.projectId ||
            !experimentIds.every((experimentId, index) => runs.some(item => item.experimentId === experimentId && item.revisionId === revisionIds[index]))) {
            return fail('Run revisions changed. Select the current runs before comparing.');
          }
          result = compared;
          break;
        }
      }
      return { schemaVersion: 1, action: input.action, result };
    } catch (error) {
      return { schemaVersion: 1, error: (error instanceof Error ? error.message : 'Test request failed. Inspect retained state before trying again.').slice(0, 2048) };
    }
  }
}

export function bindRoboticsTelemetryBackend(bind: interfaces.Bind, backend: new (...args: never[]) => RoboticsBackend): void {
  bind(ConnectionHandler).toDynamicValue(({ container }) => {
    const telemetry = new RoboticsTelemetryBackend(container.get(backend));
    return new JsonRpcConnectionHandler<RoboticsTelemetryService>(roboticsTelemetryPath, () =>
      Object.assign(Object.create(null), { request: (value: unknown) => telemetry.request(value) }));
  }).inSingletonScope();
}
