import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  documentSuffix, imageUrl, integer, isAttachment, isDocumentPage, isEngineeringReply,
  isEngineeringRequest, isPassage, label, operationActive, record, rows, sha, textRows, uuid,
  type CadAsset, type EngineeringReply, type Handoff, type Intent, type Operation, type Result, type RoboticsEngineeringService,
} from '../common/robotics-engineering-protocol';
import type { RoboticsBackend } from './robotics-backend';

type Scope = Awaited<ReturnType<RoboticsBackend['projectBinding']>> & { sketchPath: string };
type Request = (method: string, params?: Record<string, unknown>, revision?: number, requestId?: string) => Promise<unknown>;
type RoutedOperation = 'document-ingest' | 'cad-generate' | 'kicad-export';
type Pending = { token: string; deadline: number; scope: Scope; handoff: Handoff };
const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const message = (error: unknown) => error instanceof Error && error.message
  ? error.message.slice(0, 2048) : 'Engineering request failed. Refresh retained evidence.';

function ordinaryFile(path: string, limit: number, expectedHash: string): Buffer {
  const metadata = lstatSync(path);
  if (!metadata.isFile() || metadata.size > limit || realpathSync(path) !== path) {
    throw new Error('The exact retained file is unavailable or its path was redirected.');
  }
  const bytes = readFileSync(path);
  if (bytes.length > limit || digest(bytes) !== expectedHash || realpathSync(path) !== path) {
    throw new Error('Retained bytes changed. The handoff was refused.');
  }
  return bytes;
}

const same = (a: Scope, b: Scope) => a.projectRoot === b.projectRoot && a.dataRoot === b.dataRoot &&
  a.sketchPath === b.sketchPath && a.manifest.projectId === b.manifest.projectId && a.manifest.projectRevision === b.manifest.projectRevision;

function operationView(value: unknown): Operation {
  const row = record(value), error = record(row.error);
  return { operationId: String(row.operationId), status: String(row.status),
    ...(label(error.message, 2048) ? { detail: error.message } : {}) };
}

function cadView(value: unknown, projectId: string): CadAsset {
  const asset = record(value), last = record(asset.lastGood), latest = record(asset.latestOperation), result = record(last.result);
  if (!uuid(asset.assetId) || (asset.latestOperation !== null && (latest.projectId !== projectId || record(latest.result).assetId !== asset.assetId))) {
    throw new Error('CAD receipt does not belong to the selected project and asset.');
  }
  let lastGood: CadAsset['lastGood'] = null;
  if (asset.lastGood !== null) {
    const geometry = record(result.geometry), outputs = record(result.outputs), tool = record(last.tool);
    if (last.projectId !== projectId || last.status !== 'succeeded' || result.assetId !== asset.assetId ||
        !uuid(last.operationId) || !uuid(last.sourceSnapshotId) || !integer(last.expectedProjectRevision, 1) || !sha(result.fingerprint) ||
        !uuid(result.provenanceArtifactId) || !label(tool.version, 128) || !label(last.finishedAt, 40) ||
        result.unit !== 'mm' || geometry.stlUnit !== 'mm' ||
        geometry.valid !== true || geometry.stepReopened !== true || geometry.stlReopened !== true || !Array.isArray(last.artifacts)) {
      throw new Error('The retained CAD receipt lacks exact validated geometry provenance.');
    }
    const artifact = (key: unknown, type: string) => {
      const match = lastArtifacts.find(item => item.artifactId === key && item.mediaType === type);
      if (!uuid(key) || !match || !sha(match.sha256)) throw new Error('A retained CAD output is missing from its receipt.');
      return match.sha256;
    };
    const lastArtifacts = last.artifacts.map(record);
    artifact(result.provenanceArtifactId, 'application/json');
    lastGood = {
      operationId: last.operationId, revision: last.expectedProjectRevision, snapshotId: last.sourceSnapshotId,
      fingerprint: result.fingerprint, toolVersion: tool.version, finishedAt: last.finishedAt,
      production: result.mode === 'production' && result.reproducible === true,
      boundsMm: geometry.boundsMm as [number, number, number], volumeMm3: geometry.volumeMm3 as number,
      outputs: { step: artifact(outputs.step, 'model/step'), stl: artifact(outputs.stl, 'model/stl') },
      provenanceId: result.provenanceArtifactId,
      parameters: Object.entries(record(result.originalParameters)).map(([name, raw]) => {
        const parameter = record(raw);
        return { name, value: parameter.value as number | null, unit: String(parameter.unit), basis: String(parameter.basis) };
      }),
    };
  }
  return {
    assetId: asset.assetId, label: String(asset.label), scriptRelativePath: String(asset.scriptRelativePath),
    parameterRelativePath: String(asset.parameterRelativePath), lockPath: String(asset.environmentLockRelativePath),
    evidence: asset.dimensionEvidenceRefs as CadAsset['evidence'], fingerprint: asset.currentFingerprint as string | null,
    lastGood, stale: asset.stale === true, latest: asset.latestOperation === null ? null : operationView(latest),
    issues: asset.issues as string[],
  };
}

export class RoboticsEngineeringBackend implements RoboticsEngineeringService {
  private pending?: Pending;
  private readonly admitted = new Map<string, { kind: RoutedOperation; scope: Scope }>();

  constructor(private readonly backend: RoboticsBackend) {}

  async request(value: unknown): Promise<EngineeringReply> {
    let revision = 0;
    try {
      if (!isEngineeringRequest(value)) throw new Error('Invalid engineering request.');
      const scope = await this.scope(value.sketchUri);
      revision = scope.manifest.projectRevision;
      const intent = value.intent;
      if ('revision' in intent && intent.action !== 'sheet' && intent.revision !== revision) {
        throw new Error('The project revision changed. Refresh and review saved evidence.');
      }
      const request: Request = (method, params = {}, expectedRevision = revision, requestId) =>
        this.backend.requestProject(method, params, expectedRevision, requestId);
      const result = await this.route(intent, scope, request);
      const reply = { schemaVersion: 1, revision, ...result } as const;
      if (!isEngineeringReply(reply)) throw new Error('The companion returned an invalid engineering record.');
      if (!same(scope, await this.scope(value.sketchUri))) throw new Error('The project changed while reading evidence. Refresh.');
      return reply;
    } catch (error) {
      return { schemaVersion: 1, revision, kind: 'error', message: message(error) };
    }
  }

  private async scope(sketchUri: string): Promise<Scope> {
    const binding = await this.backend.projectBinding();
    const uri = new URL(sketchUri);
    if (uri.protocol !== 'file:' || uri.host || uri.search || uri.hash || uri.username || uri.password) {
      throw new Error('Engineering requires an ordinary local managed sketch.');
    }
    const supplied = fileURLToPath(uri);
    if (!/^[a-z]:[\\/]/i.test(supplied) || supplied.slice(2).includes(':')) throw new Error('Engineering requires a local Windows sketch path.');
    const canonical = realpathSync(supplied);
    const sketchPath = relative(binding.projectRoot, canonical);
    if (canonical.toLowerCase() !== resolve(supplied).toLowerCase() || isAbsolute(sketchPath) || sketchPath === '..' || sketchPath.startsWith('..' + sep) ||
        !lstatSync(canonical).isDirectory() ||
        !binding.manifest.sketches.some(item => item.path.toLowerCase() === (sketchPath.split(sep).join('/') || '.').toLowerCase())) {
      throw new Error('The native sketch is outside the managed project.');
    }
    return { ...binding, sketchPath };
  }

  private async route(intent: Intent, scope: Scope, request: Request): Promise<Result> {
    switch (intent.action) {
      case 'documents': {
        const attachments = await request('document.list');
        if (!rows(attachments, 100, isAttachment)) throw new Error('Invalid document list.');
        return { kind: 'documents', attachments };
      }
      case 'page': {
        const page = await request('document.page', intent.citation);
        if (!isDocumentPage(page) || !this.backend.engineeringContract('excerpt', page.citation) ||
            page.citation.documentId !== intent.citation.documentId || page.citation.artifactSha256 !== intent.citation.artifactSha256 ||
            page.citation.extractorVersion !== intent.citation.extractorVersion || page.citation.page !== intent.citation.page ||
            (intent.citation.region && JSON.stringify(page.citation.region) !== JSON.stringify(intent.citation.region)) ||
            (intent.citation.textRange && JSON.stringify(page.citation.textRange) !== JSON.stringify(intent.citation.textRange))) {
          throw new Error('The reply does not match the exact requested citation.');
        }
        const { citation, pageCount, text, image, sourceCurrent, limitations } = page;
        return { kind: 'page', page: { citation, pageCount, text, image: image && { dataUrl: image.dataUrl }, sourceCurrent, limitations } };
      }
      case 'search': {
        const result = record(await request('document.query', { query: intent.query, includeHistory: intent.includeHistory, limit: 10 }));
        if (!rows(result.excerpts, 10, isPassage) || !result.excerpts.every(p => this.backend.engineeringContract('excerpt', p)) ||
            !integer(result.omitted, 0)) throw new Error('Invalid document search result.');
        return { kind: 'search', passages: result.excerpts, omitted: result.omitted };
      }
      case 'ingest': return this.start(scope, request, intent.requestId, 'document-ingest', 'document.ingest',
        { documentId: intent.documentId, expectedSha256: intent.artifactSha256 });
      case 'engineering': return this.snapshot(scope, request, intent.sourcePath);
      case 'generateSchematic': return this.start(scope, request, intent.requestId, 'kicad-export', 'kicad.generate',
        { mappingPath: 'components/kicad.json', expectedManifestSha256: intent.manifestHash });
      case 'validateSchematic': return this.start(scope, request, intent.requestId, 'kicad-export', 'kicad.validate',
        { sourcePath: intent.sourcePath, expectedSourceSha256: intent.sourceHash });
      case 'sheet': {
        const preview = await request('kicad.preview', { generationId: intent.generationId, sheetId: intent.sheetId });
        const row = record(preview);
        if (!this.backend.engineeringContract('sheet', preview) || row.generationId !== intent.generationId ||
            row.sheetId !== intent.sheetId || row.projectRevision !== intent.revision || row.sourceSha256 !== intent.sourceHash ||
            !imageUrl(row.dataUrl, 'svg')) throw new Error('The retained schematic sheet does not match the selected generation.');
        return { kind: 'sheet', generationId: intent.generationId, image: row.dataUrl, stale: row.stale === true };
      }
      case 'operation': return this.lookup(request, intent.requestId, scope);
      case 'prepare': {
        const description = this.describe(scope, intent.handoff);
        const token = randomUUID();
        this.pending = { token, scope, handoff: intent.handoff, deadline: Date.now() + 120000 };
        return { kind: 'confirmation', token, summary: description };
      }
      case 'confirm': {
        const pending = this.pending;
        if (!pending || pending.token !== intent.token || pending.deadline < Date.now() || !same(scope, pending.scope)) {
          throw new Error('The exact handoff confirmation is unavailable or expired. Review the selection again.');
        }
        this.pending = undefined;
        return this.perform(scope, request, pending.handoff, intent.requestId);
      }
    }
  }

  private async snapshot(scope: Scope, request: Request, path?: string): Promise<Extract<Result, { kind: 'engineering' }>> {
    const revision = scope.manifest.projectRevision;
    const [cad, kicad] = await Promise.all([
      request('cad.snapshot').then(raw => {
        const value = record(raw);
        if (!this.backend.engineeringContract('cad', raw) || value.projectRevision !== revision || !Array.isArray(value.assets)) {
          throw new Error('Invalid CAD snapshot or project revision changed.');
        }
        return { configured: record(value.capabilities).configured === true, assets: value.assets.map(asset => cadView(asset, scope.manifest.projectId)) };
      }).catch(error => ({ configured: false, assets: [], issue: message(error) })),
      request('kicad.snapshot', path ? { sourcePath: path } : {}).then(raw => {
        const snapshot = record(raw);
        if (!this.backend.engineeringContract('kicad', raw) || snapshot.projectRevision !== revision ||
            !sha(snapshot.manifestSha256) || !Array.isArray(snapshot.generations) || record(snapshot.source).path !== path) {
          throw new Error('Invalid KiCad snapshot or selected source changed.');
        }
        const readiness = record(snapshot.readiness);
        return {
          manifestHash: snapshot.manifestSha256, available: readiness.available === true, reason: String(readiness.reason).slice(0, 2048),
          gui: !!this.gui(false), source: snapshot.source as SchematicSource,
          generations: snapshot.generations.map(raw => {
            const item = record(raw);
            return {
              generationId: String(item.generationId), operationId: String(item.operationId), revision: Number(item.projectRevision),
              sourceHash: String(item.sourceSha256), dependencyHash: String(item.dependencySha256), toolVersion: String(item.toolVersion),
              date: String(item.createdAt), stale: item.stale === true, verdict: item.verdict as 'pass' | 'fail',
              diagnostics: (item.diagnostics as unknown[]).slice(0, 20).map(raw => {
                const row = record(raw);
                return `${row.severity} · ${row.code} · ${row.message}`.slice(0, 2048);
              }),
              sourcePath: item.sourcePath as string | null, fileName: basename(String(item.nativePath)),
              sheets: (item.sheets as unknown[]).map(raw => {
                const sheet = record(raw);
                return { sheetId: String(sheet.sheetId), name: String(sheet.name) };
              }),
            };
          }),
        };
      }).catch(error => ({ manifestHash: null, available: false, reason: message(error), gui: !!this.gui(false), source: null, generations: [] })),
    ]);
    const { manifestHash, ...schematic } = kicad;
    return { kind: 'engineering', manifestHash, engineering: { cad, kicad: schematic } };
  }

  private async start(scope: Scope, request: Request, id: string, kind: RoutedOperation, method: string, params: Record<string, unknown>): Promise<Result> {
    if (this.admitted.has(id) || this.admitted.size >= 32) throw new Error('Operation already submitted or too many admissions are unresolved. Refresh operation status.');
    this.admitted.set(id, { kind, scope });
    try {
      return this.receipt(await request(method, params, scope.manifest.projectRevision, id), id, kind, scope);
    } catch (error) {
      if (/^(?:TIMEOUT:|Companion .*disconnect)/i.test(message(error))) {
        return this.lookup(request, id, scope).catch(() => { throw new Error('Admission outcome unknown. Check this operation request before retrying.'); });
      }
      this.admitted.delete(id);
      throw error;
    }
  }

  private async lookup(request: Request, id: string, scope: Scope): Promise<Result> {
    const pending = this.admitted.get(id);
    if (!pending || !same(scope, pending.scope)) throw new Error('Operation request is outside the current engineering session.');
    return this.receipt(await request('operation.get', { requestId: id }), id, pending.kind, scope);
  }

  private receipt(value: unknown, id: string, kind: RoutedOperation, scope: Scope): Result {
    this.backend.hardwareReceipt(value);
    const row = record(value);
    if (row.schemaVersion !== 1 || row.requestId !== id || row.projectId !== scope.manifest.projectId ||
        row.expectedProjectRevision !== scope.manifest.projectRevision || row.kind !== kind) {
      throw new Error('Operation receipt is outside the selected project, request, or revision.');
    }
    const operation = operationView(value);
    if (!operationActive(operation)) this.admitted.delete(id);
    return { kind: 'operation', operation };
  }

  private describe(scope: Scope, handoff: Handoff): string {
    if ('destination' in handoff) {
      const target = join(scope.projectRoot, handoff.destination);
      switch (handoff.kind) {
        case 'saveOriginal': return `Save retained original SHA-256 ${handoff.artifactSha256} to a new file at ${target}.`;
        case 'saveCad': return `Save the current validated ${handoff.format.toUpperCase()} (mm) from operation ${handoff.operationId} to a new file at ${target}.`;
        case 'publishKicad': return `Export schematic SHA-256 ${handoff.sourceHash} to a new directory at ${target}.` +
          (handoff.launch ? ` Open its independent copy in ${this.gui(true)}.` : '');
      }
    }
    return handoff.kind === 'generateCad'
      ? `Run saved project Python for CAD asset ${handoff.assetId}, input fingerprint ${handoff.fingerprint}. Confirm only if you trust this project’s script and modules.`
      : `Prepare the viewer script for retained CAD operation ${handoff.operationId}. The script is displayed for inspection.`;
  }

  private async perform(scope: Scope, request: Request, handoff: Handoff, requestId: string): Promise<Result> {
    switch (handoff.kind) {
      case 'generateCad': {
        if (!this.backend.cadConfigured) throw new Error('Set RWB_SPIKE_CAD_PYTHON_PATH to the isolated Python interpreter and reopen.');
        return this.start(scope, request, requestId, 'cad-generate', 'cad.generate',
          { assetId: handoff.assetId, expectedFingerprint: handoff.fingerprint, mode: 'production' });
      }
      case 'viewCad': {
        const result = record(await request('cad.viewer', { assetId: handoff.assetId, operationId: handoff.operationId }));
        const path = join(scope.dataRoot, 'cad-handoffs', handoff.operationId + '.py');
        if (result.path !== path || result.workflow !== 'explicit-handoff' || result.status !== 'handoff-required' ||
            !label(result.script, 8192) || !textRows(result.instructions, 6, 2048)) throw new Error('Invalid CAD viewer handoff.');
        ordinaryFile(path, 8192, digest(Buffer.from(result.script, 'utf8')));
        return { kind: 'handoff', message: `Viewer script prepared at ${path}.`, instructions: [...result.instructions, result.script] };
      }
      case 'saveCad': {
        const result = record(await request('cad.export', { assetId: handoff.assetId, operationId: handoff.operationId, format: handoff.format }));
        if (result.unit !== 'mm' || result.productionAllowed !== true || result.mediaType !== 'model/' + handoff.format || !sha(result.sha256)) {
          throw new Error('Production export was not confirmed by the CAD service.');
        }
        return this.copyRetained(scope, handoff.destination, result.path, result.sha256, 64 * 1024 * 1024);
      }
      case 'saveOriginal': {
        const result = record(await request('document.original', { documentId: handoff.documentId, artifactSha256: handoff.artifactSha256 }));
        if (result.sha256 !== handoff.artifactSha256 || result.mediaType !== handoff.mediaType ||
            !handoff.destination.endsWith(documentSuffix(handoff.mediaType))) throw new Error('Original does not match the selected document version.');
        return this.copyRetained(scope, handoff.destination, result.path, handoff.artifactSha256, 32 * 1024 * 1024);
      }
      case 'publishKicad': return this.publish(scope, request, handoff, requestId);
    }
  }

  private async copyRetained(scope: Scope, destination: string, reportedPath: unknown, hash: string, limit: number): Promise<Result> {
    const retained = join(scope.dataRoot, 'artifacts', hash);
    if (reportedPath !== retained) throw new Error('The retained artifact path is outside the bound data directory.');
    const bytes = ordinaryFile(retained, limit, hash);
    await this.assertBinding(scope);
    const path = join(scope.projectRoot, destination);
    try {
      writeFileSync(path, bytes, { flag: 'wx' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new Error('The destination already exists. Choose a new file name.');
      throw error;
    }
    return { kind: 'handoff', message: `Saved exact retained bytes to ${path} · SHA-256 ${hash}` };
  }

  private gui(required: boolean): string | undefined {
    const configured = process.env.RWB_SPIKE_KICAD_GUI_PATH;
    if (configured && /^[a-z]:[\\/]/i.test(configured) && basename(configured).toLowerCase() === 'eeschema.exe') {
      try {
        const path = realpathSync(configured);
        if (basename(path).toLowerCase() === 'eeschema.exe' && lstatSync(path).isFile()) return path;
      } catch { /* Report the missing configuration through the handoff. */ }
    }
    if (required) throw new Error('Set RWB_SPIKE_KICAD_GUI_PATH to the local eeschema.exe and reopen the workbench.');
  }

  private async assertBinding(scope: Scope): Promise<void> {
    const binding = await this.backend.projectBinding();
    if (!same(scope, { ...binding, sketchPath: scope.sketchPath })) throw new Error('The project changed before publication.');
  }

  private async publish(scope: Scope, request: Request, handoff: Extract<Handoff, { kind: 'publishKicad' }>, requestId: string): Promise<Result> {
    const gui = handoff.launch ? this.gui(true) : undefined;
    const snapshot = await this.snapshot(scope, request);
    const generation = snapshot.engineering.kicad.generations.find(item => item.generationId === handoff.generationId);
    if (!generation || generation.stale || generation.sourceHash !== handoff.sourceHash ||
        !/^[a-z0-9_-][a-z0-9_. -]*\.kicad_sch$/i.test(generation.fileName) || generation.revision !== scope.manifest.projectRevision) {
      throw new Error('This exact schematic generation is stale or unavailable. Review the saved source and refresh.');
    }
    await this.assertBinding(scope);
    const result = record(await request('kicad.export', { generationId: handoff.generationId, destinationPath: handoff.destination },
      scope.manifest.projectRevision, requestId));
    const path = join(scope.projectRoot, handoff.destination);
    if (result.path !== path || result.generationId !== handoff.generationId || !Array.isArray(result.files) ||
        result.files.length > 5) {
      throw new Error('Export did not return the selected native file. Inspect the new directory before retrying.');
    }
    const files = result.files.map(record);
    const allowed = new Set([generation.fileName, basename(generation.fileName, '.kicad_sch') + '.kicad_pro',
      'Workbench.kicad_sym', 'sym-lib-table', 'provenance.json']);
    if (!files.some(file => file.path === generation.fileName && file.sha256 === handoff.sourceHash) ||
        new Set(files.map(file => file.path)).size !== files.length || files.some(file => !label(file.path, 260) || !allowed.has(file.path) || !sha(file.sha256))) {
      throw new Error('Export returned invalid native file identities. Inspect the new directory before opening it.');
    }
    const full = join(path, generation.fileName);
    const verifyExport = () => {
      for (const file of files) ordinaryFile(join(path, String(file.path)), 4 * 1024 * 1024, String(file.sha256));
    };
    verifyExport();
    const sourcePath = `${handoff.destination}/${generation.fileName}`;
    const saved = `Saved the independent schematic at ${full}.`;
    if (!gui) return { kind: 'handoff', sourcePath, sourceHash: handoff.sourceHash, message: saved };
    try {
      await this.assertBinding(scope);
      if (this.gui(true) !== gui) throw new Error('KiCad configuration changed.');
      verifyExport();
      await new Promise<void>((resolve, reject) => {
        const child = spawn(gui, [full], { cwd: dirname(full), detached: true, stdio: 'ignore', windowsHide: false });
        child.once('error', reject);
        child.once('spawn', () => { child.unref(); resolve(); });
      });
      return { kind: 'handoff', sourcePath, sourceHash: handoff.sourceHash, message: saved + ' KiCad launch accepted. Save in KiCad and refresh to check for external changes.' };
    } catch (error) {
      return { kind: 'handoff', sourcePath, sourceHash: handoff.sourceHash, message: saved + ' KiCad launch failed. ' + message(error).slice(0, 512) };
    }
  }
}

type SchematicSource = Extract<Result, { kind: 'engineering' }>['engineering']['kicad']['source'];
