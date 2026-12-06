import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { chromium, expect as playwrightExpect } from 'playwright/test';

const expect = playwrightExpect.configure({ timeout: 30_000 });

const [port, directory] = process.argv.slice(2);
assert.ok(/^\d{4,5}$/.test(port) && Number(port) <= 65535 && directory,
  'Supply the loopback debug port and exact enabled fixture directory from launch.mjs.');
const root = realpathSync(resolve('artifacts/standalone'));
const fixture = realpathSync(directory);
const child = relative(root, fixture);
assert.match(child, /^enabled-[A-Za-z0-9]+$/);
const sketch = realpathSync(join(fixture, 'sketchbook/CompileProbe/CompileProbe.ino'));
const sourcePath = relative(fixture, sketch);
assert.ok(!isAbsolute(sourcePath) && !sourcePath.startsWith('..' + sep) && sourcePath === join('sketchbook', 'CompileProbe', 'CompileProbe.ino'));
assert.equal(JSON.parse(readFileSync(join(fixture, '.arduinoIDE/settings.json'), 'utf8'))['files.autoSave'], 'off');
const read = () => readFileSync(sketch, 'utf8');
const base = read();
assert.match(base, /^\/\/ Synthetic compile-only compatibility fixture/);
const changed = base.replace('void setup()', 'void Setup()');
const changedAgain = base.replace('void loop()', 'void Loop()');
assert.notEqual(changed, base);
assert.notEqual(changedAgain, base);
assert.equal(Buffer.byteLength(changed), Buffer.byteLength(base));
const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port, { timeout: 120_000 });
try {
  const pages = browser.contexts().flatMap(context => context.pages());
  const page = pages.find(candidate => /index\.html/.test(candidate.url()));
  assert.ok(page, 'The native Arduino workbench renderer must be open.');
  page.setDefaultTimeout(30_000);
  const review = page.getByRole('region', { name: 'Sketch change review' });
  const button = name => review.getByRole('button', { name, exact: true });
  const start = async () => {
    await button('Start review of active source tab').click();
    await expect(button('Inspect saved change')).toBeVisible();
  };
  const end = () => button('End review').click();
  const sourceTab = page.locator('[id^="shell-tab-code-editor-opener"]').filter({ hasText: /^CompileProbe\.ino$/ }).first();
  const source = page.locator('.theia-editor[id^="code-editor-opener:file:"] .monaco-editor:visible .view-lines[role="presentation"]');
  const selectSource = async () => {
    await sourceTab.click();
    await source.click();
  };
  await sourceTab.waitFor({ timeout: 120_000 });
  const activeRoot = decodeURIComponent(new URL(page.url()).hash.slice(1)).replace(/^\//, '');
  assert.equal(activeRoot.toLowerCase(), dirname(sketch).replaceAll('\\', '/').toLowerCase(),
    'The renderer must be displaying the exact disposable sketch.');
  if (!await review.isVisible()) {
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+Shift+p');
    const palette = page.locator('.quick-input-widget input:visible');
    await palette.fill('>Robotics Workbench');
    await page.locator('.quick-input-list .monaco-list-row').filter({ hasText: 'Robotics Workbench' }).first().waitFor();
    await page.keyboard.press('Enter');
  }
  await expect(review).toBeVisible({ timeout: 30_000 });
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
  assert.equal(read(), base);
  await button('Apply to editor').click();
  await selectSource();
  await expect(source).toContainText('Setup');
  assert.equal(read(), base);
  const key = createHash('sha256').update(sketch.toLowerCase()).digest('hex');
  const competitor = createServer();
  competitor.listen('\\\\.\\pipe\\robotics-workbench-document-' + key);
  await once(competitor, 'listening');
  try {
    await page.keyboard.press('Control+s');
    await expect(page.getByText('Another workbench save is in progress.', { exact: false }).first()).toBeVisible();
    assert.equal(read(), base);
    await expect(source).toContainText('Setup');
  } finally {
    await new Promise(resolve => competitor.close(resolve));
  }
  await page.keyboard.press('Control+s');
  await expect.poll(read).toBe(changed);
  await page.keyboard.press('Control+z');
  await expect(source).toContainText('setup');
  await page.keyboard.press('Control+s');
  await expect.poll(read).toBe(base);
  await end();
  console.log('Proposed-only actions, native read-only diff, competing-process refusal, guarded save and one-step undo passed.');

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
  writeFileSync(sketch, changedAgain);
  await confirm.click();
  await expect(review.getByRole('status')).toContainText('Source conflict');
  assert.equal(read(), changedAgain);
  await end();
  console.log('Observed saved actions and an external write during revert confirmation passed.');

  await selectSource();
  await expect(source).toContainText('Loop');
  await start();
  await selectSource();
  await page.keyboard.press('Control+Home');
  await page.keyboard.insertText('// editor-only draft\n');
  await expect(source).toContainText('editor-only draft');
  writeFileSync(sketch, base);
  await page.keyboard.press('Control+s');
  await expect(page.getByText('Sketch save stopped.', { exact: false }).first()).toBeVisible();
  assert.equal(read(), base);
  await expect(source).toContainText('editor-only draft');
  await button('Compare saved file').click();
  await expect(diff).toBeVisible();
  console.log('Native Ctrl+S preserved both the dirty draft and same-size external write.');
  await selectSource();
  await page.locator('.theia-editor[id^="code-editor-opener:file:"] .monaco-editor:visible textarea').first().focus();
  await page.keyboard.press('Control+z');
  await expect(source).not.toContainText('editor-only draft');
  await end();
  await expect(button('Start review of active source tab')).toBeVisible();
  assert.equal(read(), base);
  console.log('Reconciled the disposable fixture to its original bytes and released review.');
} finally {
  await browser.close();
}
