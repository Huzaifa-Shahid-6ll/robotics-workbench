import { createVSIX } from '@vscode/vsce';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { verifyNativeRuntime } from './native-runtime.mjs';

await mkdir('artifacts', { recursive: true });
const inputs = JSON.parse(await readFile('artifacts/bundle-inputs.json', 'utf8'));
const roots = new Set(inputs.map(path => path.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1]).filter(Boolean));
// PostCSS inlines this dependency before esbuild records its bundle inputs.
roots.add('node_modules/shadow-plugin');
const inventory = [];
let notices = 'Bundled third-party code, including the Windows x64 SerialPort native runtime.\n';
const arcNotice = 'packages/webviews/src/ui/THIRD-PARTY-NOTICES.md';
notices += '\n\n' + await readFile(arcNotice, 'utf8');
inventory.push({ name: 'Arc UI control recipes', version: 'source-2026-11-18', license: 'MIT', source: 'https://uiarc.dev/license', licensePath: arcNotice, bundled: true });
const beautifulNotice = 'packages/webviews/src/ui/beautiful/LICENSE';
notices += '\n\nBeautiful UI\n' + await readFile(beautifulNotice, 'utf8');
inventory.push({ name: 'Beautiful UI', version: '44a274e598395ab61e7c96c26fda2758780253b7', license: 'MIT', source: 'https://github.com/slev12397/beautiful-ui', licensePath: beautifulNotice, bundled: true });
for (const root of [...roots].sort()) {
  const pkg = JSON.parse(await readFile(`${root}/package.json`, 'utf8'));
  let license;
  let licensePath;
  for (const name of ['LICENSE', 'LICENSE.txt', 'LICENSE.md', 'license', 'license.txt']) {
    try { license = await readFile(`${root}/${name}`, 'utf8'); licensePath = `${root}/${name}`; break; } catch {}
  }
  if (!license && pkg.name === '@opencode-ai/sdk' && pkg.version === '1.18.32') {
    // The npm tarball omits its MIT notice; retain the matching upstream tag's notice.
    licensePath = 'third-party/opencode-1.18.32-LICENSE.txt';
    license = await readFile(licensePath, 'utf8');
    pkg.repository = 'https://github.com/anomalyco/opencode/tree/v1.18.32';
  }
  assert.ok(license, `Missing redistribution notice for ${pkg.name}`);
  inventory.push({ name: pkg.name, version: pkg.version, license: pkg.license, source: pkg.repository, licensePath, bundled: true });
  notices += `\n\n${pkg.name}@${pkg.version}\n${license}\n`;
}
const native = await verifyNativeRuntime(resolve('apps/extension/dist'));
for (const pkg of native.packages) {
  const license = await readFile(resolve('apps/extension/dist', pkg.licensePath), 'utf8');
  const existing = inventory.find(item => item.name === pkg.name && item.version === pkg.version);
  if (existing) { existing.bundledNativeRuntime = true; continue; }
  inventory.push({ ...pkg, bundled: true, bundledNativeRuntime: true });
  notices += `\n\n${pkg.name}@${pkg.version}\n${license}\n`;
}
await writeFile('apps/extension/dist/THIRD-PARTY-NOTICES.txt', notices);
await writeFile('artifacts/license-inventory.json', JSON.stringify(inventory, null, 2)+'\n');
const packagePath = resolve('artifacts/robotics-workbench-0.1.0.vsix');
await createVSIX({ cwd: resolve('apps/extension'), packagePath, target: 'win32-x64', dependencies: false, allowMissingRepository: true });
const negativeInspection = spawnSync(resolve('.venv-validation/Scripts/python.exe'), ['scripts/inspect-vsix.py', '--self-test'], { encoding: 'utf8' });
process.stdout.write(negativeInspection.stdout ?? '');
process.stderr.write(negativeInspection.stderr ?? '');
assert.equal(negativeInspection.status, 0, 'VSIX inspection negative fixtures failed.');
const inspection = spawnSync(resolve('.venv-validation/Scripts/python.exe'), ['scripts/inspect-vsix.py', packagePath], { encoding: 'utf8' });
process.stdout.write(inspection.stdout ?? '');
process.stderr.write(inspection.stderr ?? '');
assert.equal(inspection.status, 0, 'VSIX inspection failed; initialize the validation venv as documented.');
const bytes = await readFile(packagePath);
const checksum = createHash('sha256').update(bytes).digest('hex');
await writeFile('artifacts/robotics-workbench-0.1.0.vsix.sha256', `${checksum}  robotics-workbench-0.1.0.vsix\n`);
console.log(`VSIX SHA256 ${checksum}`);
