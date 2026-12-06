import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { chromium, expect as playwrightExpect } from 'playwright/test';

const [port, directory, packaged] = process.argv.slice(2);
assert.ok(/^\d{4,5}$/.test(port) && Number(port) <= 65535 && directory,
  'Supply the loopback CDP port and parity fixture directory from launch.mjs.');
const fixture = realpathSync(directory);
assert.match(relative(realpathSync(resolve('artifacts/standalone')), fixture), /^(upstream|disabled|enabled)-[A-Za-z0-9]+$/);
const sketch = join(fixture, 'sketchbook/ParityProbe');
const sentinel = 'TASK-S07 data sentinel. Never upload this fixture.\n';
const sourceFile = join(sketch, 'ParityProbe.ino');
const original = readFileSync(sourceFile);
assert.equal(readFileSync(join(sketch, 'data/fixture.txt'), 'utf8'), sentinel);
const expect = playwrightExpect.configure({ timeout: 90_000 });
const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port, { timeout: 120_000 });
const steps = [];
const evidence = join(fixture, 'parity-smoke.json');
try {
  const page = browser.contexts().flatMap(context => context.pages()).find(candidate => /index\.html/.test(candidate.url()));
  assert.ok(page, 'Open the native Arduino renderer before running parity.');
  await page.bringToFront();
  await expect.poll(() => {
    const path = decodeURIComponent(new URL(page.url()).hash.slice(1)).replace(/^\//, '').replaceAll('\\', '/').toLowerCase();
    const expected = sketch.replaceAll('\\', '/').toLowerCase();
    return path === expected || path === expected + '/parityprobe.ino';
  }).toBe(true);
  for (const name of ['ParityProbe.ino', 'Secondary.ino', 'probe.h', 'probe.cpp']) {
    await expect(page.locator('[id^="shell-tab-code-editor-opener"]').filter({ hasText: name }).first()).toBeAttached();
  }
  steps.push({ id: 'P02', observed: 'native sketch, sibling INO, header and C++ tabs' });
  if (packaged === '--packaged') {
    await page.keyboard.press('Control+Shift+p');
    await page.locator('.quick-input-widget input:visible').fill('>Check for Arduino IDE Updates');
    await page.locator('.quick-input-list .monaco-list-row').filter({ hasText: 'Check for Arduino IDE Updates' }).first().waitFor();
    await page.keyboard.press('Enter');
    await expect(page.getByText(/Robotics Workbench uses manual updates/).first()).toBeVisible();
    steps.push({ id: 'P23', observed: 'packaged manual update policy shown in the native command' });
  }

  const selectBoard = async () => {
    const picker = page.locator('.arduino-boards-toolbar-item-container');
    await expect(picker).toBeVisible();
    if (!/Arduino Uno/i.test(await picker.innerText())) {
      await picker.click();
      const other = page.getByText(/^Select other board and port/i).last();
      await other.click();
      const dialog = page.locator('#select-board-dialog-container');
      await dialog.getByPlaceholder('Search board').fill('Arduino Uno');
      await dialog.getByText(/^Arduino Uno$/i).first().click();
      await page.getByRole('button', { name: 'OK', exact: true }).last().click();
    }
    await expect(picker).toContainText(/Arduino Uno/i);
    await page.keyboard.press('Escape');
  };
  await selectBoard();
  steps.push({ id: 'P06', observed: await page.locator('.arduino-boards-toolbar-item-container').innerText() });
  const transcript = () => page.locator('body').ariaSnapshot();
  const primary = page.locator('[id^="shell-tab-code-editor-opener"]').filter({ hasText: 'ParityProbe.ino' }).first();
  const sourceEditor = page.locator('.theia-editor[id*="/ParityProbe.ino:"] .monaco-editor:visible');
  const focusSource = async () => {
    if (!/p-mod-current/.test(await primary.getAttribute('class'))) await primary.click();
    await sourceEditor.locator('textarea').focus();
    await expect(sourceEditor.locator('textarea')).toBeFocused();
  };
  await focusSource();
  await page.locator('#arduino-verify-sketch--toolbar').click();
  const compileOutput = /Sketch uses \d+ bytes[^.]*\./;
  await expect.poll(transcript).toMatch(compileOutput);
  steps.push({ id: 'P10', observed: (await transcript()).match(compileOutput)[0] });

  await focusSource();
  await page.keyboard.press('Control+End');
  await page.keyboard.insertText('int parity_error = PARITY_MISSING_SYMBOL;');
  await page.keyboard.press('Control+s');
  await expect.poll(() => readFileSync(sourceFile, 'utf8')).toContain('PARITY_MISSING_SYMBOL');
  await page.locator('#arduino-verify-sketch--toolbar').click();
  const diagnostic = /PARITY_MISSING_SYMBOL.{0,16}was not declared/;
  await expect.poll(transcript).toMatch(diagnostic);
  steps.push({ id: 'P04', observed: (await transcript()).match(diagnostic)[0] });
  await focusSource();
  const sourceLines = sourceEditor.locator('.view-lines');
  // Monaco can split a typed statement into multiple undo groups.
  for (let attempt = 0; attempt < 5 && (await sourceLines.textContent()).includes('parity_error'); attempt++) {
    await page.keyboard.press('Control+z');
  }
  await expect(sourceLines).not.toContainText('parity_error');
  await page.keyboard.press('Control+s');
  await expect.poll(() => readFileSync(sourceFile).equals(original)).toBe(true);
  steps.push({ id: 'P03', observed: 'native edit, save, undo and exact source restoration' });

  await page.keyboard.press('Control+Alt+s');
  const build = join(sketch, 'build');
  const findExports = () => {
    try {
      return readdirSync(build, { recursive: true }).filter(file => /\.hex$/.test(file));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return [];
    }
  };
  await expect.poll(findExports).not.toHaveLength(0);
  steps.push({ id: 'P11', observed: 'native Export Compiled Binary', exports: Object.fromEntries(findExports().map(file => [
    file, createHash('sha256').update(readFileSync(join(build, file))).digest('hex'),
  ])) });
  assert.equal(readFileSync(join(sketch, 'data/fixture.txt'), 'utf8'), sentinel);
} finally {
  writeFileSync(evidence, JSON.stringify({ evidenceClass: 'native-host', url: 'loopback', steps }, null, 2));
  await browser.close();
}
console.log('Native parity evidence:', evidence);
