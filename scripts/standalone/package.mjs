import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../../', import.meta.url));
const [directory] = process.argv.slice(2);
assert.ok(directory, 'Usage: node scripts/standalone/package.mjs <pinned production build checkout>');
assert.equal(process.platform + '-' + process.arch, 'win32-x64');
assert.match(process.version, /^v24\./, 'Use the workbench Node 24 runtime.');
const checkout = resolve(directory);
const pin = JSON.parse(readFileSync(join(root, 'standalone/upstream.json'), 'utf8'));
assert.equal(execFileSync('git', ['-C', checkout, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), pin.commit);
const host = join(checkout, 'electron-app');
const require = createRequire(join(host, 'package.json'));
const { Arch, Platform, build } = require('electron-builder');
const stock = require('./package.json');
const hostEntry = join(host, 'lib/backend/electron-main.js');
assert.ok(readFileSync(hostEntry, 'utf8').includes('RWB_STANDALONE_MANUAL_UPDATES'),
  'Build the patched Workbench with scripts/standalone/build.ps1 -Production before packaging.');
const base = join(root, 'artifacts/standalone');
mkdirSync(base, { recursive: true });
const output = mkdtempSync(join(base, 's07-package-'));
const app = join(output, 'input');
const runtime = join(app, 'workbench');
mkdirSync(runtime, { recursive: true });
for (const name of ['lib', 'plugins']) {
  const copy = spawnSync('robocopy.exe', [join(host, name), join(app, name), '/E', '/XJ', '/MT:8', '/R:1', '/W:1', '/NFL', '/NDL', '/NJH', '/NJS', '/NP'], { stdio: 'inherit' });
  if (copy.error) throw copy.error;
  assert.ok(copy.status !== null && copy.status < 8, `Copying the packaged ${name} tree failed.`);
}
cpSync(join(root, 'standalone/package/entry.cjs'), join(app, 'entry.cjs'));
cpSync(join(checkout, 'LICENSE.txt'), join(app, 'LICENSE-Arduino-IDE.txt'));
cpSync(join(root, 'packages/webviews/src/ui/THIRD-PARTY-NOTICES.md'), join(app, 'LICENSE-Arc-UI.txt'));
cpSync(join(root, 'packages/webviews/src/ui/beautiful/LICENSE'), join(app, 'LICENSE-Beautiful-UI.txt'));
cpSync(join(host, 'resources/PATENT_DISCLAIMER'), join(app, 'PATENT_DISCLAIMER'));
cpSync(process.execPath, join(runtime, 'node.exe'));
cpSync(join(dirname(process.execPath), 'LICENSE'), join(runtime, 'LICENSE-Node.txt'));
cpSync(join(base, 'companion-client.cjs'), join(runtime, 'companion-client.cjs'));
for (const name of ['companion.js', 'mcp-stdio.js', 'documents-worker.cjs', 'telemetry-worker.cjs', 'cad-runner.py', 'schemas', 'vendor', 'native-runtime.json', 'THIRD-PARTY-NOTICES.txt']) {
  cpSync(join(root, 'apps/extension/dist', name), join(runtime, name), { recursive: true });
}
const workbench = JSON.parse(readFileSync(join(root, 'apps/extension/package.json'), 'utf8'));
const frontend = stock.theia.frontend.config;
frontend.applicationName = 'Robotics Workbench';
frontend.appVersion = workbench.version;
frontend.cliVersion = pin.arduinoCli;
frontend.electron.uriScheme = 'robotics-workbench';
writeFileSync(join(app, 'package.json'), JSON.stringify({
  name: 'robotics-workbench', productName: 'Robotics Workbench', version: workbench.version,
  description: workbench.description, license: stock.license, main: 'entry.cjs', theia: stock.theia,
}, null, 2));

await build({
  projectDir: app,
  targets: Platform.WINDOWS.createTarget(['dir'], Arch.x64),
  publish: 'never',
  config: {
    appId: 'local.workbench.robotics', productName: 'Robotics Workbench', electronVersion: pin.electron,
    electronDist: join(dirname(require.resolve('electron/package.json')), 'dist'),
    asar: false, npmRebuild: false, publish: null,
    directories: { output },
    files: ['entry.cjs', 'lib/**', 'plugins/**', 'LICENSE-Arduino-IDE.txt', 'LICENSE-Arc-UI.txt', 'LICENSE-Beautiful-UI.txt', 'PATENT_DISCLAIMER'],
    // Electron Builder filters nested node_modules in app files. The separate runtime owns these dependencies.
    extraResources: [{ from: 'workbench', to: 'app/workbench' }],
    win: { signAndEditExecutable: false },
  },
});

const unpacked = join(output, 'win-unpacked');
assert.ok(!existsSync(join(unpacked, 'resources/app-update.yml')), 'Parity builds must not use a production update feed.');
const binding = 'resources/app/workbench/vendor/node_modules/@serialport/bindings-cpp';
execFileSync(join(unpacked, 'resources/app/workbench/node.exe'), ['-e',
  'const binding = require(process.argv[1]).autoDetect(); if (typeof binding.open !== "function") process.exit(1);',
  join(unpacked, binding),
], { timeout: 30_000, windowsHide: true });
const files = [
  'Robotics Workbench.exe', 'resources/app/package.json', 'resources/app/entry.cjs',
  'resources/app/lib/frontend/bundle.js', 'resources/app/lib/backend/electron-main.js',
  'resources/app/lib/backend/main.js', 'resources/app/lib/backend/resources/arduino-cli.exe',
  'resources/app/workbench/node.exe', 'resources/app/workbench/companion.js',
  'resources/app/workbench/companion-client.cjs',
  `${binding}/prebuilds/win32-x64/@serialport+bindings-cpp.node`,
];
const sha256 = {};
for (const file of files) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(join(unpacked, file))) hash.update(chunk);
  sha256[file] = hash.digest('hex');
}
writeFileSync(join(output, 'package-evidence.json'), JSON.stringify({
  upstream: pin.commit, platform: 'win32-x64', format: 'unpacked', updatePolicy: 'manual', nativeSerialBindingLoaded: true, sha256,
}, null, 2));
console.log('Windows parity package:', unpacked);
