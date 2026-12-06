import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../../', import.meta.url));
const [directory] = process.argv.slice(2);
if (!directory) throw new Error('Usage: node scripts/standalone/stage.mjs <clean Arduino source checkout>');
const checkout = resolve(directory);
const pin = JSON.parse(readFileSync(join(root, 'standalone/upstream.json'), 'utf8'));
const git = (...args) => execFileSync('git', args, { cwd: checkout, encoding: 'utf8' }).trim();
if (git('rev-parse', 'HEAD') !== pin.commit || git('status', '--porcelain')) {
  throw new Error('Stage only into a clean checkout at the pinned Arduino IDE commit.');
}

const extension = join(checkout, 'arduino-ide-extension/src');
const overlay = join(root, 'standalone/host');
const patch = join(overlay, 'arduino.patch');
const hardwarePatch = join(overlay, 'arduino-hardware.patch');
const apply = (file, check = false) => execFileSync('git', ['apply', ...(check ? ['--check'] : []), '-'], {
  cwd: checkout,
  input: readFileSync(file, 'utf8').replace(/\r\n/g, '\n'),
});
apply(patch, true);
apply(hardwarePatch, true);
const staging = join(root, 'artifacts/standalone');
mkdirSync(staging, { recursive: true });
await build({
  absWorkingDir: root,
  stdin: {
    contents: `
      export * from './apps/extension/src/companion-client';
      export { isCadSnapshot } from './packages/contracts/src/cad';
      export { isKicadSnapshot, isKicadPreview } from './packages/contracts/src/kicad';
      export { isDocumentExcerpt } from './packages/contracts/src/documents';
      export { isRecoverySnapshot } from './packages/contracts/src/recovery';
      export { isDiagnosticPreview, isDiagnosticExportResult } from './packages/contracts/src/diagnostics';
    `,
    resolveDir: root,
    sourcefile: 'standalone-companion-client.ts',
    loader: 'ts',
  },
  outfile: join(staging, 'companion-client.cjs'),
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
});
const tokens = readFileSync(join(root, 'Robotics-Standalone-Design-Pack/tokens/design-tokens.css'), 'utf8');
apply(patch);
apply(hardwarePatch);
for (const [target, name] of [
  ['common', 'robotics-protocol.ts'],
  ['common', 'robotics-document-protocol.ts'],
  ['common', 'robotics-agent-protocol.ts'],
  ['common', 'robotics-engineering-protocol.ts'],
  ['common', 'robotics-wiring-protocol.ts'],
  ['common', 'robotics-telemetry-protocol.ts'],
  ['common', 'robotics-recovery-protocol.ts'],
  ['node', 'robotics-backend.ts'],
  ['node', 'robotics-document-commit.ts'],
  ['node', 'robotics-agent-backend.ts'],
  ['node', 'robotics-engineering-backend.ts'],
  ['node', 'robotics-wiring-backend.ts'],
  ['node', 'robotics-telemetry-backend.ts'],
  ['node', 'robotics-recovery-backend.ts'],
  ['node', 'robotics-setup.ts'],
  ['node', 'robotics-hardware.ts'],
  ['node', 'robotics-serial.ts'],
  ['browser', 'robotics-widget.tsx'],
  ['browser', 'robotics-agent-panel.tsx'],
  ['browser', 'robotics-engineering.tsx'],
  ['browser', 'robotics-datasheets.tsx'],
  ['browser', 'robotics-engineering.css'],
  ['browser', 'robotics-wiring-panel.tsx'],
  ['browser', 'robotics-wiring.css'],
  ['browser', 'robotics-telemetry-panel.tsx'],
  ['browser', 'robotics-experiment-panel.tsx'],
  ['browser', 'robotics-telemetry.css'],
  ['browser', 'robotics-recovery-panel.tsx'],
  ['browser', 'robotics-recovery.css'],
  ['browser', 'robotics-shell.tsx'],
  ['browser', 'robotics-documents.ts'],
  ['browser', 'robotics-document-save.ts'],
  ['browser', 'robotics-widget.css'],
]) copyFileSync(join(overlay, name), join(extension, target, name), 1);
writeFileSync(
  join(extension, 'browser/robotics-tokens.css'),
  tokens.replaceAll(':root[data-theme=', '.rw-spike[data-rw-theme='),
  { flag: 'wx' },
);
console.log('Staged native host sources and external companion client for', pin.commit);
