import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, relative, resolve } from 'node:path';
import { chromium, expect as playwrightExpect } from 'playwright/test';

const [port, directory, only] = process.argv.slice(2);
assert.ok(/^\d{4,5}$/.test(port) && Number(port) <= 65535 && directory,
  'Supply the loopback CDP port and disposable parity fixture directory from launch.mjs.');
assert.ok(!only || ['boards', 'libraries', 'index'].includes(only), 'Choose boards, libraries, or index.');
const fixture = realpathSync(directory);
assert.match(relative(realpathSync(resolve('artifacts/standalone')), fixture), /^(upstream|disabled|enabled)-[A-Za-z0-9]+$/);
const sketchbook = realpathSync(join(fixture, 'sketchbook'));
const data = realpathSync(join(fixture, 'AppData/Local/Arduino15'));
assert.equal(sketchbook, join(fixture, 'sketchbook'));
assert.equal(data, join(fixture, 'AppData/Local/Arduino15'));
const sketch = join(sketchbook, 'ParityProbe');
assert.equal(readFileSync(join(sketch, 'data/fixture.txt'), 'utf8'), 'TASK-S07 data sentinel. Never upload this fixture.\n');
const config = join(fixture, '.arduinoIDE/arduino-cli.yaml');
const readConfig = () => readFileSync(config, 'utf8');
const normalize = path => path.replaceAll('\\', '/').replace(/\/{2,}/g, '/').toLowerCase();
for (const [key, expected] of [['data', data], ['user', sketchbook]]) {
  const value = readConfig().match(new RegExp(`^\\s+${key}:\\s+(.+)$`, 'm'))?.[1].trim().replace(/^(['"])(.*)\1$/, '$2');
  assert.ok(value && normalize(value) === normalize(expected), `Disposable CLI ${key} path mismatch.`);
}
assert.ok(!existsSync(join(fixture, 'workbench-data')), 'Use an unbound native fixture.');

const expect = playwrightExpect.configure({ timeout: 120_000 });
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 30_000 });
const record = { evidenceClass: 'native-host', scenarios: {} };
const run = async (scenario, id, action) => {
  if (only && scenario !== only) return;
  const steps = [];
  try {
    await action(steps);
    record.scenarios[id] = { result: 'passed', steps };
  } catch (error) {
    record.scenarios[id] = { result: 'failed', steps, error: String(error).slice(0, 1200) };
    process.exitCode = 1;
  }
  console.log(id, JSON.stringify(record.scenarios[id]));
};
let indexServer;
try {
  const sketchLocations = new Set([sketch, join(sketch, 'ParityProbe.ino')].map(normalize));
  const page = browser.contexts().flatMap(context => context.pages()).find(candidate => {
    const { hash, pathname } = new URL(candidate.url());
    return pathname.endsWith('/index.html') && sketchLocations.has(normalize(decodeURIComponent(hash.slice(1)).replace(/^\//, '')));
  });
  assert.ok(page, 'Open the native renderer for this exact parity sketch before running the managers smoke.');
  record.host = new URL(page.url()).pathname;
  const openManager = async (id, name) => {
    const widget = page.locator(`#${id}`);
    if (!await widget.isVisible()) await page.locator(`#shell-tab-${id}`).click();
    await widget.locator('.search-bar').fill(name);
    const item = widget.locator('.component-list-item').filter({ has: page.getByText(name, { exact: true }) });
    await expect(item).toBeVisible();
    return item;
  };
  const install = async (item, version, dependencies) => {
    const picker = item.locator('select');
    if (await picker.inputValue() !== version) await picker.selectOption(version);
    await item.getByRole('button', { name: /^(Install|Update)$/i }).click();
    if (dependencies) await page.getByRole('button', { name: dependencies, exact: true }).click();
    await expect(item.locator('.installed-version')).toHaveAttribute('version', `${version} installed`);
  };
  const remove = async (item, name) => {
    await item.locator('.installed-version').click();
    const confirm = page.locator('.dialogBlock').filter({ hasText: `Do you want to uninstall ${name}?` });
    await confirm.getByRole('button', { name: 'Yes', exact: true }).click();
    await expect(item.locator('.installed-version')).toHaveCount(0);
  };
  const nativeCommand = async label => {
    await page.keyboard.press('Control+Shift+p');
    const input = page.locator('.quick-input-widget input:visible');
    await input.fill(`>${label}`);
    await expect(page.locator('.quick-input-list .monaco-list-row').filter({ hasText: label }).first()).toBeVisible();
    await page.keyboard.press('Enter');
  };
  const settings = page.locator('#arduino-settings-dialog-container');
  const additional = settings.locator('.flex-line').filter({ hasText: 'Additional boards manager URLs' }).locator('input');
  const openSettings = async () => {
    await nativeCommand('Open Preferences');
    await expect(additional).toBeVisible();
  };
  const saveSettings = async value => {
    await additional.fill(value);
    await settings.getByRole('button', { name: 'OK', exact: true }).click();
    await expect(settings).not.toBeVisible();
  };
  const withIndexServer = async action => {
    const routes = new Map();
    indexServer = createServer((request, response) => {
      const body = routes.get(request.url);
      response.writeHead(body === undefined ? 404 : 200).end(body);
    });
    await new Promise(resolve => indexServer.listen(0, '127.0.0.1', resolve));
    const endpoint = `http://127.0.0.1:${indexServer.address().port}`;
    await openSettings();
    const original = await additional.inputValue();
    const configure = async path => {
      if (!await settings.isVisible()) await openSettings();
      const url = endpoint + path;
      await saveSettings([original, url].filter(Boolean).join(','));
      await expect.poll(readConfig).toContain(url);
    };
    try {
      await action({ routes, endpoint, configure });
    } finally {
      if (!await settings.isVisible()) await openSettings();
      await saveSettings(original);
      await expect.poll(readConfig).not.toContain(endpoint);
      indexServer.close();
    }
  };

  await run('boards', 'P08-board-package-lifecycle', async steps => {
    const name = 'RWB Parity Boards';
    const core = join(data, 'packages/rwbparity/hardware/parity');
    const archiveRoot = mkdtempSync(join(fixture, 'rwb-board-archives-'));
    await withIndexServer(async ({ routes, endpoint, configure }) => {
      const platforms = ['1.0.0', '1.1.0'].map(version => {
        const folder = `rwb-parity-${version}`;
        const archiveFileName = `${folder}.tar.gz`;
        const archivePath = join(archiveRoot, archiveFileName);
        mkdirSync(join(archiveRoot, folder));
        writeFileSync(join(archiveRoot, folder, 'boards.txt'), 'parity.name=RWB Parity Board\n');
        writeFileSync(join(archiveRoot, folder, 'platform.txt'), `name=${name}\nversion=${version}\n`);
        execFileSync('tar.exe', ['-czf', archivePath, '-C', archiveRoot, folder]);
        assert.deepEqual(execFileSync('tar.exe', ['-tzf', archivePath], { encoding: 'utf8' }).trim().split(/\r?\n/).sort(),
          [`${folder}/`, `${folder}/boards.txt`, `${folder}/platform.txt`]);
        const archive = readFileSync(archivePath);
        routes.set(`/${archiveFileName}`, archive);
        return {
          name, architecture: 'parity', version, category: 'Contributed', boards: [{ name: 'RWB Parity Board' }],
          archiveFileName, url: `${endpoint}/${archiveFileName}`, size: String(archive.length),
          checksum: `SHA-256:${createHash('sha256').update(archive).digest('hex')}`, toolsDependencies: [],
        };
      });
      const path = '/package_rwbparity_index.json';
      routes.set(path, JSON.stringify({ packages: [{ name: 'rwbparity', maintainer: 'Robotics Workbench fixture', platforms, tools: [] }] }));
      await configure(path);
      await nativeCommand('Update Package Index');
      const item = await openManager('boards-list-widget', name);
      await expect(item.locator('.installed-version')).toHaveCount(0);
      for (const [operation, version] of [['install', '1.0.0'], ['update', '1.1.0'], ['downgrade', '1.0.0']]) {
        await install(item, version);
        assert.equal(readFileSync(join(core, version, 'platform.txt'), 'utf8'), `name=${name}\nversion=${version}\n`);
        steps.push(`${operation}: loopback package ${version}, with installed platform.txt in fixture`);
      }
      await remove(item, name);
      assert.ok(!existsSync(join(core, '1.0.0', 'platform.txt')));
      steps.push('remove: loopback package 1.0.0; fixture platform.txt removed');
    });
  });

  await run('libraries', 'P09-library-versions-and-dependencies', async steps => {
    const name = 'Adafruit AHTX0';
    const item = await openManager('library-list-widget', name);
    const libraryRoot = join(sketchbook, 'libraries');
    const properties = () => readFileSync(join(libraryRoot, 'Adafruit_AHTX0', 'library.properties'), 'utf8');
    await expect(item.locator('.installed-version')).toHaveCount(0);
    await install(item, '2.0.5', 'Install without dependencies');
    assert.match(properties(), /^version=2\.0\.5\s*$/m);
    steps.push(`${name} 2.0.5 installed without dependencies through native prompt`);
    await install(item, '2.0.6', 'Install All');
    assert.match(properties(), /^version=2\.0\.6\s*$/m);
    assert.ok(existsSync(join(libraryRoot, 'Adafruit_BusIO', 'library.properties')));
    steps.push(`${name} 2.0.6 installed with dependencies through native prompt; BusIO present`);
    await remove(item, name);
    assert.ok(!existsSync(join(libraryRoot, 'Adafruit_AHTX0', 'library.properties')));
    steps.push(`${name} removed through native confirmation`);
  });

  await run('index', 'P08-third-party-index-recovery', async steps => {
    const valid = '{"packages":[]}';
    const bad = '/package_rwb_failure_index.json';
    const good = '/package_rwb_recovery_index.json';
    await withIndexServer(async ({ routes, configure }) => {
      const requests = [];
      indexServer.on('request', request => requests.push(request.url));
      routes.set(good, valid);
      await configure(bad);
      await nativeCommand('Update Package Index');
      await expect.poll(() => requests).toContain(bad);
      steps.push('Native Preferences persisted a loopback URL and native package refresh received HTTP 404');
      await configure(good);
      await nativeCommand('Update Package Index');
      await expect.poll(() => requests).toContain(good);
      const cached = join(data, good.slice(1));
      await expect.poll(() => existsSync(cached) && readFileSync(cached, 'utf8')).toBe(valid);
      steps.push('Corrected index URL in Preferences; native refresh fetched and stored valid fixture bytes');
    });
    steps.push('Restored the prior additional URLs in disposable Preferences');
  });
} finally {
  indexServer?.close();
  const suffix = only ? `-${only}` : '';
  writeFileSync(join(fixture, `parity-managers-smoke${suffix}.json`), JSON.stringify(record, null, 2));
  await browser.close();
}
