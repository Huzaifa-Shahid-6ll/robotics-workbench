import { ConfirmDialog } from '@theia/core/lib/browser/dialogs';
import { Emitter } from '@theia/core/lib/common/event';
import { Resource, ResourceResolver } from '@theia/core/lib/common/resource';
import URI from '@theia/core/lib/common/uri';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { EditorManager } from '@theia/editor/lib/browser/editor-manager';
import { MonacoEditor } from '@theia/monaco/lib/browser/monaco-editor';
import { MonacoEditorModel } from '@theia/monaco/lib/browser/monaco-editor-model';
import { MonacoTextModelService } from '@theia/monaco/lib/browser/monaco-text-model-service';
import { DiffService } from '@theia/workspace/lib/browser/diff-service';
import { WorkspaceService } from '@theia/workspace/lib/browser/workspace-service';
import { CurrentSketch, SketchesServiceClientImpl } from './sketches-service-client-impl';
import { documentFileKey, RoboticsDocumentSave, reviewLimit, sameSource, SavedSource } from './robotics-document-save';

interface Review {
  readonly model: MonacoEditorModel;
  readonly uri: URI;
  readonly scope: number;
  readonly base: SavedSource;
  readonly version: number;
  readonly eol: string;
  effect: 'baseline' | 'proposed' | 'written' | 'kept' | 'reverted';
  proposed?: string;
  observed?: SavedSource;
  observedVersion?: number;
}

const snapshotScheme = 'robotics-review';
const normalizeEol = (text: string, eol: string) => text.replace(/\r\n|\r|\n/g, eol);

@injectable()
export class RoboticsDocuments implements ResourceResolver {
  @inject(EditorManager) private readonly editors: EditorManager;
  @inject(MonacoTextModelService) private readonly models: MonacoTextModelService;
  @inject(SketchesServiceClientImpl) private readonly sketches: SketchesServiceClientImpl;
  @inject(WorkspaceService) private readonly workspace: WorkspaceService;
  @inject(RoboticsDocumentSave) private readonly saves: RoboticsDocumentSave;
  @inject(DiffService) private readonly diff: DiffService;

  private scope = 0;
  private pending = false;
  private readonly snapshots = new Map<string, string>();
  private readonly changed = new Emitter<void>();
  readonly onChanged = this.changed.event;
  review?: Review;
  message = '';
  get busy(): boolean { return this.pending; }

  @postConstruct()
  protected init(): void {
    this.workspace.onWorkspaceChanged(() => { this.scope++; });
    this.workspace.onWorkspaceLocationChanged(() => { this.scope++; });
    this.sketches.onCurrentSketchDidChange(() => {
      if (this.review && !this.inSketch(this.review.uri)) this.scope++;
    });
  }

  private inSketch(uri: URI): boolean {
    const sketch = this.sketches.tryGetCurrentSketch();
    const parent = uri.parent.toString();
    // During a directory switch Theia changes the workspace location before refreshing its roots.
    return uri.scheme === 'file' && !uri.authority && !uri.query && !uri.fragment &&
      this.workspace.workspace?.resource.toString() === parent &&
      CurrentSketch.isValid(sketch) && new URI(sketch.uri).toString() === parent &&
      this.workspace.tryGetRoots().some(root => root.resource.toString() === parent) &&
      [sketch.mainFileUri, ...sketch.otherSketchFileUris, ...sketch.rootFolderFileUris]
        .some(file => new URI(file).toString() === uri.toString()) &&
      /\.(?:ino|pde|h|hpp|c|cpp|s)$/i.test(uri.path.base);
  }

  private isCurrent(model: MonacoEditorModel, uri: URI, scope: number): boolean {
    if (this.scope !== scope || !this.inSketch(uri) || model.uri !== uri.toString() || model.readOnly) return false;
    const key = documentFileKey(uri);
    const matches = this.models.models.filter(item => documentFileKey(new URI(item.uri)) === key);
    return matches.length === 1 && matches[0] === model;
  }

  private assertModel(model: MonacoEditorModel, uri: URI, scope: number): void {
    if (!this.isCurrent(model, uri, scope)) {
      throw new Error('The original writable sketch editor must remain open in its workspace without URI aliases.');
    }
  }

  private async run(operation: () => Promise<void>): Promise<void> {
    if (this.pending) return;
    this.pending = true;
    this.message = '';
    this.changed.fire();
    try {
      await operation();
    } catch (error) {
      this.message = error instanceof Error ? error.message : 'Review could not complete.';
    } finally {
      this.pending = false;
      this.changed.fire();
    }
  }

  start(): Promise<void> {
    return this.run(async () => {
      const editor = this.editors.currentEditor?.editor;
      if (this.review || !(editor instanceof MonacoEditor) || editor.documents.size !== 1) {
        throw new Error('Open a sketch source tab to start its review.');
      }
      const model = editor.document;
      const uri = new URI(model.uri);
      const scope = this.scope;
      const version = model.version;
      this.assertModel(model, uri, scope);
      if (model.dirty) throw new Error('Start a review from a clean editor and saved file.');
      const base = await this.saves.read(uri);
      this.assertModel(model, uri, scope);
      if (model.dirty || model.version !== version || model.getText() !== base.text) {
        throw new Error('Editor and saved file differ. Reconcile both versions before starting a review.');
      }
      const eol = model.textEditorModel.getEOL();
      this.saves.track(model, base, () => this.isCurrent(model, uri, scope));
      this.review = { model, uri, scope, base, version, eol, effect: 'baseline' };
    });
  }

  stage(text: string): Promise<void> {
    return this.run(async () => {
      const review = this.requireReview('baseline');
      const proposed = normalizeEol(text, review.eol);
      if (new TextEncoder().encode(proposed).length > reviewLimit || proposed.includes('\0') || proposed === review.base.text) {
        throw new Error('Enter changed UTF-8 source within the 1 MiB review limit.');
      }
      review.proposed = proposed;
      review.effect = 'proposed';
    });
  }

  observe(): Promise<void> {
    return this.run(async () => {
      const review = this.requireReview('baseline');
      const observed = await this.saves.read(review.uri);
      this.assertModel(review.model, review.uri, review.scope);
      if (sameSource(observed, review.base)) throw new Error('No change to the saved file was found.');
      review.observed = observed;
      if (!review.model.dirty && review.model.getText() === observed.text && observed.bom === review.base.bom) {
        review.observedVersion = review.model.version;
      }
      review.effect = 'written';
    });
  }

  private requireReview(effect: Review['effect']): Review {
    const review = this.review;
    if (!review || review.effect !== effect) throw new Error('This action does not match the current review.');
    this.assertModel(review.model, review.uri, review.scope);
    return review;
  }

  act(action: 'apply' | 'dismiss' | 'keep' | 'revert'): Promise<void> {
    return this.run(async () => {
      const review = this.requireReview(action === 'apply' || action === 'dismiss' ? 'proposed' : 'written');
      if (action === 'dismiss') { review.effect = 'reverted'; return; }
      const expected = review.observed ?? review.base;
      const version = review.observedVersion ?? review.version;
      if (action === 'revert') {
        await this.show(review, 'retained');
        const confirmed = await new ConfirmDialog({
          title: 'Revert reviewed saved change?',
          msg: 'Revert all changes shown in the native diff as one undoable edit. The writer is unverified.',
          ok: 'Revert into editor',
        }).open();
        if (!confirmed) return;
        this.assertModel(review.model, review.uri, review.scope);
      }
      const current = await this.saves.read(review.uri);
      const { model } = review;
      this.assertModel(model, review.uri, review.scope);
      if (!sameSource(current, expected) || model.dirty || model.version !== version || model.getText() !== expected.text) {
        throw new Error('Source conflict. Inspect the retained, editor and saved versions before reconciling.');
      }
      this.saves.track(model, expected, () => this.isCurrent(model, review.uri, review.scope));
      if (action !== 'keep') {
        const next = action === 'apply' ? review.proposed! : review.base.text;
        const native = model.textEditorModel;
        native.pushStackElement();
        native.pushEditOperations(null, [{ range: native.getFullModelRange(), text: next }], () => null);
        native.pushStackElement();
      }
      review.effect = action === 'revert' ? 'reverted' : 'kept';
      this.message = action === 'keep' ? 'Saved change kept.' : 'Change applied in the native editor. Native Undo is available.';
    });
  }

  compare(side: 'retained' | 'editor' | 'saved'): Promise<void> {
    return this.run(async () => {
      if (!this.review) return;
      await this.show(this.review, side);
    });
  }

  private async show(review: Review, side: 'retained' | 'editor' | 'saved'): Promise<void> {
    if (side !== 'retained') this.assertModel(review.model, review.uri, review.scope);
    const retained = review.proposed ?? review.observed?.text ?? review.base.text;
    const [label, text] = side === 'editor' ? ['Editor draft', review.model.getText()] :
      side === 'saved' ? ['Current saved file', (await this.saves.read(review.uri)).text] :
      [review.proposed !== undefined ? 'Proposed' : 'Observed saved', retained];
    if (side === 'saved') this.assertModel(review.model, review.uri, review.scope);
    const id = crypto.randomUUID();
    const left = new URI(`${snapshotScheme}:/${id}/Base/${review.uri.path.base}`);
    const right = new URI(`${snapshotScheme}:/${id}/${encodeURIComponent(label)}/${review.uri.path.base}`);
    this.snapshots.set(left.toString(), review.base.text);
    this.snapshots.set(right.toString(), text);
    try {
      await this.diff.openDiffEditor(left, right, `${review.uri.path.base} · Base ↔ ${label}`);
    } finally {
      this.snapshots.delete(left.toString());
      this.snapshots.delete(right.toString());
    }
  }

  async resolve(uri: URI): Promise<Resource> {
    const text = this.snapshots.get(uri.toString());
    if (text === undefined) throw new Error('No retained review snapshot for this URI.');
    return { uri, readOnly: true, readContents: async () => text, dispose: () => undefined };
  }

  end(): Promise<void> {
    return this.run(async () => {
      const review = this.review;
      if (!review) return;
      const { model } = review;
      if (!model.textEditorModel.isDisposed()) {
        if (!model.dirty) await model.sync();
        const version = model.version;
        const saved = await this.saves.read(review.uri);
        if (model.dirty || model.version !== version || model.getText() !== saved.text) {
          throw new Error('Save the draft or resolve the conflict in the native editor before ending review.');
        }
      }
      this.saves.release(model);
      this.review = undefined;
    });
  }
}
