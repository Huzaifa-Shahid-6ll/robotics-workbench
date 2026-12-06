import { RemoteConnectionProvider, ServiceConnectionProvider } from '@theia/core/lib/browser/messaging/service-connection-provider';
import { MessageService } from '@theia/core/lib/common/message-service';
import { ResourceError } from '@theia/core/lib/common/resource';
import URI from '@theia/core/lib/common/uri';
import { inject, injectable } from '@theia/core/shared/inversify';
import { FileService } from '@theia/filesystem/lib/browser/file-service';
import { MonacoEditorModel } from '@theia/monaco/lib/browser/monaco-editor-model';
import { reviewLimit, RoboticsDocumentCommit, roboticsDocumentPath } from '../common/robotics-document-protocol';

export { reviewLimit };

export interface SavedSource {
  readonly bytes: Uint8Array;
  readonly text: string;
  readonly bom: boolean;
}

export function sameSource(left: SavedSource, right: SavedSource): boolean {
  return left.bytes.length === right.bytes.length && left.bytes.every((byte, index) => byte === right.bytes[index]);
}

@injectable()
export class RoboticsDocumentSave {
  @inject(FileService) private readonly files: FileService;
  @inject(MessageService) private readonly messages: MessageService;
  @inject(RemoteConnectionProvider) private readonly connection: ServiceConnectionProvider;
  private commit?: RoboticsDocumentCommit;
  private readonly tracked = new Map<string, {
    model: MonacoEditorModel;
    saved: SavedSource;
    isCurrent: () => boolean;
  }>();

  async read(uri: URI): Promise<SavedSource> {
    const [file, parent] = await Promise.all([
      this.files.resolve(uri, { resolveMetadata: true }),
      this.files.resolve(uri.parent),
    ]);
    if (!file.isFile || file.isSymbolicLink || parent.isSymbolicLink || file.size > reviewLimit) {
      throw new Error('Review requires a regular, unlinked sketch file of at most 1 MiB.');
    }
    const { value } = await this.files.readFile(uri, { limits: { size: reviewLimit } });
    const bytes = value.buffer;
    if (bytes.length > reviewLimit || bytes.includes(0)) throw new Error('Review requires UTF-8 text of at most 1 MiB.');
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
    return { bytes, text, bom };
  }

  get(uri: URI): boolean {
    return this.tracked.has(uri.toString().toLowerCase());
  }

  track(model: MonacoEditorModel, saved: SavedSource, isCurrent: () => boolean): void {
    this.tracked.set(model.uri.toLowerCase(), { model, saved, isCurrent });
  }

  release(model: MonacoEditorModel): void {
    const key = model.uri.toLowerCase();
    if (this.tracked.get(key)?.model === model) this.tracked.delete(key);
  }

  async write(
    uri: URI,
    content: string,
    encoding: string | undefined,
    save: () => Promise<void>,
    refreshResourceVersion: () => Promise<void>,
  ): Promise<void> {
    const key = uri.toString().toLowerCase();
    const tracked = this.tracked.get(key);
    if (!tracked) return save();
    const { model, saved, isCurrent } = tracked;
    const version = model.version;
    const bytes = new TextEncoder().encode((saved.bom ? '\uFEFF' : '') + content);
    const conflict = (reason = 'The editor draft and the saved file need reconciliation.') => {
      const message = 'Sketch save stopped. ' + reason;
      void this.messages.warn(message);
      return ResourceError.OutOfSync({ message, data: { uri } });
    };
    if (uri.toString() !== model.uri || model.getText() !== content || bytes.length > reviewLimit || bytes.includes(0) ||
        (encoding !== (saved.bom ? 'utf8bom' : 'utf8') && encoding !== undefined)) throw conflict();
    const current = await this.read(uri).catch(() => undefined);
    if (!current || !sameSource(current, saved) || model.version !== version ||
        this.tracked.get(key) !== tracked || !isCurrent()) {
      throw conflict();
    }
    this.commit ??= this.connection.createProxy<RoboticsDocumentCommit>(roboticsDocumentPath);
    const result = await this.commit.commit({ uri: model.uri, base: saved.text, content, bom: saved.bom })
      .catch(() => undefined);
    if (result === 'busy') throw conflict('Another workbench save is in progress. Try again after it completes.');
    if (result !== 'saved') throw conflict();
    const expected = { bytes, text: content, bom: saved.bom };
    const written = await this.read(uri).catch(() => undefined);
    if (!written || !sameSource(written, expected)) throw conflict();
    tracked.saved = expected;
    await refreshResourceVersion();
    if (model.version !== version || !isCurrent()) throw conflict();
  }
}
