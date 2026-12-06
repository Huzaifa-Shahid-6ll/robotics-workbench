import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, lstat, open, realpath, rename, unlink } from 'node:fs/promises';
import { createServer, Server } from 'node:net';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConnectionHandler, JsonRpcConnectionHandler } from '@theia/core';
import type { interfaces } from '@theia/core/shared/inversify';
import {
  DocumentCommitResult, reviewLimit, RoboticsDocumentCommit, roboticsDocumentPath,
} from '../common/robotics-document-protocol';

async function acquire(path: string): Promise<Server | undefined> {
  const key = createHash('sha256').update(path.toLowerCase()).digest('hex');
  const pipe = '\\\\.\\pipe\\robotics-workbench-document-' + key;
  const server = createServer(socket => socket.destroy());
  return new Promise(resolve => {
    server.once('error', () => resolve(undefined));
    server.listen(pipe, () => resolve(server));
  });
}

async function sameFile(path: string, expected: Buffer): Promise<boolean> {
  const stat = await lstat(path);
  if (!stat.isFile() || stat.nlink !== 1 || !(stat.mode & 0o200) || stat.size !== expected.length ||
      (await realpath(path)).toLowerCase() !== path.toLowerCase()) return false;
  const file = await open(path, 'r');
  try {
    const opened = await file.stat();
    if (opened.ino !== stat.ino || opened.dev !== stat.dev || opened.size !== stat.size) return false;
    const bytes = Buffer.alloc(expected.length + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    const current = await lstat(path);
    return current.ino === opened.ino && current.dev === opened.dev &&
      current.size === expected.length && bytes.subarray(0, offset).equals(expected);
  } finally {
    await file.close();
  }
}

// Only bound backend services may provide the managed project root.
export async function commitDocument(input: unknown, managedRoot?: string): Promise<DocumentCommitResult> {
  if (process.platform !== 'win32' || !input || typeof input !== 'object' ||
      !('uri' in input) || typeof input.uri !== 'string' || input.uri.length > 8192 ||
      !('base' in input) || typeof input.base !== 'string' || input.base.length > reviewLimit ||
      !('content' in input) || typeof input.content !== 'string' || input.content.length > reviewLimit ||
      !('bom' in input) || typeof input.bom !== 'boolean') return 'unavailable';
  const prefix = input.bom ? '\uFEFF' : '';
  const expected = Buffer.from(prefix + input.base, 'utf8');
  const replacement = Buffer.from(prefix + input.content, 'utf8');
  if (expected.length > reviewLimit || replacement.length > reviewLimit ||
      expected.includes(0) || replacement.includes(0) ||
      expected.toString('utf8') !== prefix + input.base ||
      replacement.toString('utf8') !== prefix + input.content) return 'unavailable';

  try {
    const uri = new URL(input.uri);
    if (uri.protocol !== 'file:' || uri.host || uri.search || uri.hash) return 'unavailable';
    const path = fileURLToPath(uri);
    if (!/^[A-Z]:\\/i.test(path) || path.slice(2).includes(':')) return 'unavailable';
    const root = dirname(path);
    const canonicalRoot = (await realpath(root)).toLowerCase();
    if (canonicalRoot !== root.toLowerCase()) return 'unavailable';
    if (managedRoot !== undefined) {
      if (basename(path) !== 'workbench.json' || canonicalRoot !== managedRoot.toLowerCase()) return 'unavailable';
    } else {
      if (!/\.(?:ino|pde|h|hpp|c|cpp|s)$/i.test(basename(path))) return 'unavailable';
      const sketchNames = ['.ino', '.pde'].map(extension => join(root, basename(root) + extension));
      const sketchFiles = await Promise.all(sketchNames.map(name => lstat(name).catch(() => undefined)));
      if (!sketchFiles.some(stat => stat?.isFile() && stat.nlink === 1)) return 'unavailable';
    }
    const lock = await acquire(path);
    if (!lock) return 'busy';
    let temporary: string | undefined;
    try {
      if (!await sameFile(path, expected)) return 'conflict';
      const candidate = join(root, '.robotics-save-' + randomUUID() + '.tmp');
      // Copy the Windows file first so replacing its contents also retains its named streams.
      await copyFile(path, candidate, constants.COPYFILE_EXCL);
      temporary = candidate;
      const file = await open(candidate, 'r+');
      try {
        await file.truncate(0);
        await file.writeFile(replacement);
        await file.sync();
      } finally {
        await file.close();
      }
      if (!await sameFile(path, expected)) return 'conflict';
      await rename(temporary, path);
      temporary = undefined;
      return 'saved';
    } finally {
      if (temporary) await unlink(temporary).catch(() => undefined);
      await new Promise<void>(resolve => lock.close(() => resolve()));
    }
  } catch {
    return 'unavailable';
  }
}

export function bindRoboticsDocumentCommit(bind: interfaces.Bind): void {
  bind(ConnectionHandler).toConstantValue(
    new JsonRpcConnectionHandler<RoboticsDocumentCommit>(roboticsDocumentPath, () =>
      Object.assign(Object.create(null), {
        commit: (request: unknown) => process.env.RWB_SPIKE_ENABLED === '1'
          ? commitDocument(request)
          : Promise.resolve('unavailable'),
      })
    )
  );
}
