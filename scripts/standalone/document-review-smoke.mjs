import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect as playwrightExpect } from 'playwright/test';

const expect = playwrightExpect.configure({ timeout: 30_000 });

const [port, directory, mode, ...extra] = process.argv.slice(2);
assert.ok(/^\d{4,5}$/.test(port) && Number(port) <= 65535 && directory &&
  (mode === undefined || mode === '--scope') && extra.length === 0,
  'Supply the loopback debug port and exact enabled fixture directory from launch.mjs, optionally followed by --scope.');
const root = realpathSync(resolve('artifacts/standalone'));
const fixture = realpathSync(directory);
const child = relative(root, fixture);
assert.match(child, /^enabled-[A-Za-z0-9]+$/);
const sketch = realpathSync(join(fixture, 'sketchbook/CompileProbe/CompileProbe.ino'));
const sourcePath = relative(fixture, sketch);
assert.ok(!isAbsolute(sourcePath) && !sourcePath.startsWith('..' + sep) && sourcePath === join('sketchbook', 'CompileProbe', 'CompileProbe.ino'));
assert.equal(JSON.parse(readFileSync(join(fixture, '.arduinoIDE/settings.json'), 'utf8'))['files.autoSave'], 'off');
const read = () => readFileSync(sketch);
const original = readFileSync(new URL('../../packages/test-fixtures/compatibility/CompileProbe/CompileProbe.ino', import.meta.url));
assert.deepEqual(read(), original, 'Use a fresh launcher copy of the synthetic sketch.');
const base = original.toString('utf8');
const changed = base.replace('void setup()', 'void Setup()');
const changedAgain = base.replace('void loop()', 'void Loop()');
assert.notEqual(changed, base);
assert.notEqual(changedAgain, base);
assert.equal(Buffer.byteLength(changed), Buffer.byteLength(base));
assert.equal(Buffer.byteLength(changedAgain), Buffer.byteLength(base));
const expectDisk = text => assert.deepEqual(read(), Buffer.from(text));
const waitForDisk = text => expect.poll(read).toEqual(Buffer.from(text));
const activeRoot = page => decodeURIComponent(new URL(page.url()).hash.slice(1)).replace(/^\//, '').toLowerCase();
const expectedRoot = dirname(sketch).replaceAll('\\', '/').toLowerCase();
const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port, { timeout: 120_000 });
try {
  const findFixturePage = () => browser.contexts().flatMap(context => context.pages())
    .find(candidate => /index\.html/.test(candidate.url()) && activeRoot(candidate) === expectedRoot);
  await expect.poll(() => Boolean(findFixturePage()), {
    timeout: 120_000, message: 'The native renderer must display the exact disposable sketch.',
  }).toBe(true);
  const page = findFixturePage();
  assert.ok(page, 'The disposable sketch renderer closed before smoke started.');
  page.setDefaultTimeout(30_000);
  const review = page.getByRole('region', { name: 'Sketch change review' });
  const button = name => review.getByRole('button', { name, exact: true });
  const start = async () => {
    await button('Start review of active source tab').click();
    await expect(button('Inspect saved change')).toBeVisible();
  };
  const end = () => button('End review').click();
  const sourceTab = page.locator('[id^="shell-tab-code-editor-opener"]').filter({ hasText: /^CompileProbe\.ino$/ });
  const editor = page.locator('.theia-editor[id^="code-editor-opener:file:"][id*="/CompileProbe.ino"] .monaco-editor:visible');
  const source = editor.locator('.view-lines[role="presentation"]');
  const expectSourceFocus = (target = editor) => expect.poll(() => target.evaluate(node => node.contains(document.activeElement)), {
    message: 'The native keyboard input must be in the fixture source editor.',
  }).toBe(true);
  const selectSource = async () => {
    await sourceTab.click();
    await source.click();
    await expectSourceFocus();
  };
  const pressInSource = async (key, target) => {
    await expectSourceFocus(target);
    await page.keyboard.press(key);
  };
  const showReview = async () => {
    if (!await review.isVisible()) {
      await page.keyboard.press('Escape');
      await page.keyboard.press('Control+Shift+p');
      const palette = page.locator('.quick-input-widget input:visible');
      await palette.fill('>Robotics Workbench');
      await page.locator('.quick-input-list .monaco-list-row').filter({ hasText: 'Robotics Workbench' }).first().waitFor();
      await page.keyboard.press('Enter');
    }
    await expect(review).toBeVisible();
  };
  await sourceTab.waitFor({ timeout: 120_000 });
  await showReview();
  await selectSource();
  await start();
  await review.getByLabel('Proposed source').fill(changed);
  await button('Stage proposal').click();
  await expect(button('Keep saved change')).toHaveCount(0);
  await button('Compare retained change').click();
  const diff = page.locator('.monaco-diff-editor:visible');
  await expect(diff).toBeVisible();
  await diff.locator('.modified .view-lines[role="presentation"]').click();
  await page.keyboard.insertText('diff-must-stay-read-only');
  await expect(diff).not.toContainText('diff-must-stay-read-only');
  expectDisk(base);
  await button('Apply to editor').click();
  await selectSource();
  await expect(source).toContainText('Setup');
  expectDisk(base);
  const key = createHash('sha256').update(sketch.toLowerCase()).digest('hex');
  const competitor = createServer();
  competitor.listen('\\\\.\\pipe\\robotics-workbench-document-' + key);
  await once(competitor, 'listening');
  try {
    await pressInSource('Control+s');
    await expect(page.getByText('Another workbench save is in progress.', { exact: false }).first()).toBeVisible();
    expectDisk(base);
    await expect(source).toContainText('Setup');
  } finally {
    await new Promise(resolve => competitor.close(resolve));
  }
  await pressInSource('Control+s');
  await waitForDisk(changed);
  await pressInSource('Control+z');
  await expect(source).toContainText('setup');
  await pressInSource('Control+s');
  await waitForDisk(base);
  await end();
  await expect(button('Start review of active source tab')).toBeVisible();
  console.log('Proposed-only actions, native read-only diff, competing-process refusal, guarded save and one-step undo passed.');

  // Use the known native save point before the first external reload. A watcher reload is not a save point.
  await selectSource();
  await start();
  await selectSource();
  await pressInSource('Control+Home');
  await page.keyboard.insertText('// editor-only draft ');
  await expect(source).toContainText('editor-only draft');
  writeFileSync(sketch, changedAgain);
  await pressInSource('Control+s');
  await expect(page.getByText('Sketch save stopped. The editor draft and the saved file need reconciliation.', { exact: false }).first()).toBeVisible();
  expectDisk(changedAgain);
  await expect(source).toContainText('editor-only draft');
  await button('Compare saved file').click();
  await expect(diff.locator('.modified .view-lines')).toContainText('Loop');
  await selectSource();
  await pressInSource('Control+z');
  await expect(source).not.toContainText('editor-only draft');
  expectDisk(changedAgain);
  await end();
  await expect(button('Start review of active source tab')).toBeVisible();
  await selectSource();
  await expect(source).toContainText('Loop');
  expectDisk(changedAgain);
  console.log('Guarded Save preserved both versions. One native Undo and End review reconciled to the external bytes.');

  await selectSource();
  await start();
  writeFileSync(sketch, changed);
  await expect(source).toContainText('Setup');
  await button('Inspect saved change').click();
  await expect(button('Apply to editor')).toHaveCount(0);
  await expect(button('Keep saved change')).toBeVisible();
  await button('Review and revert').click();
  const confirm = page.getByRole('button', { name: 'Revert into editor', exact: true });
  await expect(confirm).toBeVisible();
  writeFileSync(sketch, original);
  await confirm.click();
  await expect(review.getByRole('status')).toContainText('Source conflict');
  expectDisk(base);
  await end();
  await expect(button('Start review of active source tab')).toBeVisible();
  await selectSource();
  await expect(source).toContainText('void setup()');
  await expect(source).toContainText('void loop()');
  expectDisk(base);
  console.log('Observed saved actions and external write during revert confirmation passed. Original fixture SHA-256:',
    createHash('sha256').update(read()).digest('hex'));

  if (mode === '--scope') {
    // Use the pinned host's real editor and workspace entry points. The picker would normalize the requested alias.
    const open = (action, uri) => page.evaluate(async ({ action, uri }) => {
      const container = window.theia?.container;
      if (!container?._bindingDictionary) throw new Error('The pinned renderer does not expose its fixture service registry.');
      const service = name => {
        let token;
        container._bindingDictionary.traverse(key => {
          if (typeof key === 'function' && key.name === name) token = key;
        });
        if (!token) throw new Error(`Missing native service: ${name}`);
        return container.get(token);
      };
      if (action === 'editor') {
        await service('CommandRegistry').executeCommand('arduino-ensure-opened', uri, true,
          { mode: 'activate', preview: false, counter: 0 });
      } else {
        const workspace = service('WorkspaceService');
        const URI = workspace.workspace.resource.constructor;
        workspace.open(new URI(uri), { preserveWindow: true });
      }
    }, { action, uri });

    await start();
    await review.getByLabel('Proposed source').fill(changed);
    await button('Stage proposal').click();
    const aliasName = 'Compileprobe.ino';
    const aliasPath = join(dirname(sketch), aliasName);
    assert.deepEqual(readFileSync(aliasPath), original);
    await open('editor', pathToFileURL(aliasPath).href);
    const alias = page.locator('.theia-editor[id^="code-editor-opener:file:"][id*="/Compileprobe.ino"] .monaco-editor:visible');
    const aliasSource = alias.locator('.view-lines[role="presentation"]');
    await expect(aliasSource).toContainText('void setup()');
    await button('Apply to editor').click();
    await expect(review.getByRole('status')).toContainText('without URI aliases');
    await aliasSource.click();
    await pressInSource('Control+Home', alias);
    await page.keyboard.insertText('// alias-only draft ');
    await expect(aliasSource).toContainText('alias-only draft');
    await pressInSource('Control+s', alias);
    await expect(page.getByText('Close the URI alias and use the original sketch editor.', { exact: false }).first()).toBeVisible();
    expectDisk(base);
    await expect(aliasSource).toContainText('alias-only draft');
    await pressInSource('Control+z', alias);
    await expect(aliasSource).not.toContainText('alias-only draft');
    console.log('A distinct case-alias model blocked reviewed Apply and Save. The alias draft survived Save refusal and original bytes were preserved.');

    const other = mkdtempSync(join(fixture, 'sketchbook', 'ReviewScopeProbe_'));
    const otherFile = join(other, basename(other) + '.ino');
    writeFileSync(otherFile, '// Synthetic S05 workspace switch fixture.\nvoid setup() {}\nvoid loop() {}\n', { flag: 'wx' });
    const otherBytes = readFileSync(otherFile);
    const switchTo = async target => {
      await open('workspace', pathToFileURL(target).href);
      await expect.poll(() => activeRoot(page)).toBe(target.replaceAll('\\', '/').toLowerCase());
      await page.locator('[id^="shell-tab-code-editor-opener"]').filter({ hasText: `${basename(target)}.ino` })
        .waitFor({ timeout: 120_000 });
      await showReview();
      await expect(button('Start review of active source tab')).toBeVisible();
      expectDisk(base);
      assert.deepEqual(readFileSync(otherFile), otherBytes);
    };
    await switchTo(other);
    await page.locator('[id^="shell-tab-code-editor-opener"]').filter({ hasText: `${basename(other)}.ino` }).click();
    await start();
    await end();
    await expect(button('Start review of active source tab')).toBeVisible();
    await switchTo(dirname(sketch));
    await selectSource();
    await expect(source).toContainText('void setup()');
    console.log('The staged proposal was absent after switching away and back in the same window. Both sketches kept their exact bytes.',
      otherFile, createHash('sha256').update(otherBytes).digest('hex'));
  }
} finally {
  await browser.close();
}
