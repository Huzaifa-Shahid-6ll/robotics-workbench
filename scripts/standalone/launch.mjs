import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareParityFixture } from './prepare-parity-fixture.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const [mode, executable, app, coreData, debugPort] = process.argv.slice(2);
if (!['upstream', 'disabled', 'enabled'].includes(mode) || !executable || !app || !coreData ||
    (debugPort && (!/^\d{4,5}$/.test(debugPort) || Number(debugPort) > 65535))) {
  throw new Error('Usage: node scripts/standalone/launch.mjs <upstream|disabled|enabled> <electron-or-Arduino-IDE.exe> <electron-app-or-dash-for-installed> <Arduino15> [local-debug-port]');
}
const base = join(root, 'artifacts/standalone');
const companion = join(root, 'apps/extension/dist/companion.js');
const client = join(base, 'companion-client.cjs');
if (app !== '-' && !existsSync(join(resolve(app), '..', 'arduino-ide-extension/lib/node/resources/arduino-cli.exe'))) {
  throw new Error('Run the pinned build:dev target to stage the Arduino CLI next to the development backend.');
}
if (mode === 'enabled' && (!existsSync(companion) || !existsSync(client))) {
  throw new Error('Build the companion with npm run build and stage the native host first.');
}
const core = resolve(coreData);
if (!existsSync(join(core, 'packages/arduino/hardware/avr/1.8.8/platform.txt'))) {
  throw new Error('Point to an Arduino data directory containing the pinned AVR 1.8.8 fixture core.');
}
mkdirSync(base, { recursive: true });
const fixture = mkdtempSync(join(base, mode + '-'));
const config = join(fixture, '.arduinoIDE');
const local = join(fixture, 'AppData', 'Local');
const roaming = join(fixture, 'AppData', 'Roaming');
const data = join(local, 'Arduino15');
const sketchbook = join(fixture, 'sketchbook');
for (const dir of [config, roaming, data, sketchbook, join(fixture, 'Documents')]) {
  mkdirSync(dir, { recursive: true });
}
for (const rel of ['packages/arduino', 'packages/builtin', 'package_index.json', 'package_index.json.sig', 'library_index.json', 'library_index.json.sig']) {
  if (existsSync(join(core, rel))) cpSync(join(core, rel), join(data, rel), { recursive: true });
}
const parity = process.env.RWB_STANDALONE_PARITY_FIXTURE === '1';
const managed = process.env.RWB_STANDALONE_MANAGED_FIXTURE === '1';
const hardware = process.env.RWB_STANDALONE_HARDWARE_FIXTURE === '1';
if (managed && (mode !== 'enabled' || parity)) throw new Error('Use the managed bench only in enabled mode.');
if (hardware && !managed) throw new Error('The hardware bench requires the managed fixture.');
const sketch = parity ? prepareParityFixture(sketchbook) : join(sketchbook, hardware ? 'HardwareProbe' : 'CompileProbe');
if (hardware) {
  mkdirSync(sketch);
  writeFileSync(join(sketch, 'HardwareProbe.ino'), [
    '// Dedicated Uno bench. Serial output only.',
    'void setup() { Serial.begin(115200); }',
    'void loop() { Serial.println("s07:42"); if (Serial.available()) Serial.write(Serial.read()); delay(250); }',
    '',
  ].join('\n'));
} else if (!parity) cpSync(join(root, 'packages/test-fixtures/compatibility/CompileProbe'), sketch, { recursive: true });
const managedPaths = {};
if (managed) {
  const targetId = randomUUID();
  writeFileSync(join(sketch, 'workbench.json'), JSON.stringify({
    schemaVersion: 1, projectId: randomUUID(), projectRevision: 1, name: 'Disposable standalone bench',
    sketches: [{ path: '.', targetId }], targets: [{ targetId, fqbn: 'arduino:avr:uno', options: {} }],
    components: [], nets: [], codeBindings: [], documents: [], extensions: {},
  }));
  const appPath = resolve(app);
  const candidateCli = app === '-'
    ? join(dirname(resolve(executable)), 'resources/app/lib/backend/resources/arduino-cli.exe')
    : join(appPath, '../arduino-ide-extension/lib/node/resources/arduino-cli.exe');
  if (!existsSync(candidateCli)) throw new Error('The managed fixture requires its packaged or pinned Arduino CLI.');
  managedPaths.RWB_SPIKE_PROJECT_ROOT = sketch;
  managedPaths.RWB_SPIKE_DATA_ROOT = join(fixture, 'workbench-data');
  managedPaths.RWB_SPIKE_ARDUINO_PATH = candidateCli;
  managedPaths.RWB_SPIKE_ARDUINO_CONFIG = join(config, 'arduino-cli.yaml');
  if (process.env.RWB_SPIKE_CODEX_PATH || process.env.RWB_SPIKE_OPENCODE_PATH) {
    managedPaths.RWB_SPIKE_PROVIDER_USERPROFILE = process.env.USERPROFILE;
    managedPaths.RWB_SPIKE_PROVIDER_APPDATA = process.env.APPDATA;
    managedPaths.RWB_SPIKE_PROVIDER_LOCALAPPDATA = process.env.LOCALAPPDATA;
  }
}
writeFileSync(join(config, 'arduino-cli.yaml'), `directories:
  data: ${JSON.stringify(data)}
  user: ${JSON.stringify(sketchbook)}
  downloads: ${JSON.stringify(join(data, 'staging'))}
`);
if (parity || process.env.RWB_STANDALONE_REVIEW_FIXTURE === '1') {
  writeFileSync(join(config, 'settings.json'), JSON.stringify({ 'files.autoSave': 'off' }));
}
const args = [
  ...(app === '-' ? [] : [resolve(app), '--plugins=local-dir:' + join(resolve(app), 'plugins')]),
  '--user-data-dir=' + join(fixture, 'electron'),
  '--electronUserData=' + join(fixture, 'electron'),
  ...(debugPort ? ['--remote-debugging-address=127.0.0.1', '--remote-debugging-port=' + debugPort] : []),
  sketch,
];
const child = spawn(resolve(executable), args, {
  cwd: app === '-' ? dirname(resolve(executable)) : resolve(app),
  stdio: 'inherit',
  env: {
    ...process.env,
    ...managedPaths,
    USERPROFILE: fixture,
    APPDATA: roaming,
    LOCALAPPDATA: local,
    THEIA_CONFIG_DIR: config,
    RWB_PACKAGED_PROFILE: fixture,
    RWB_SPIKE_ENABLED: mode === 'enabled' ? '1' : '0',
    RWB_SPIKE_NODE: process.execPath,
    RWB_SPIKE_CLIENT: client,
    RWB_SPIKE_COMPANION: companion,
  },
});
console.log('Arduino host fixture:', fixture, 'PID:', child.pid);
child.on('error', error => { console.error(error); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 1; });
