import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { buildBeautiful } from './build-beautiful.mjs';
import { startBeautifulServer } from './serve-beautiful.mjs';
import { auditContrast } from './contrast.mjs';

await buildBeautiful({ catalog: true });
const root = resolve('artifacts/beautiful-ui/qa');
await mkdir(root, { recursive: true });
await build({ entryPoints: ['packages/webviews/src/ui/beautiful/lib/meta.ts'], platform: 'node', format: 'cjs', outfile: join(root, 'meta.cjs') });
const { META } = createRequire(import.meta.url)(join(root, 'meta.cjs'));
assert.equal(META.length, 21);
assert.equal(new Set(META.map(item => item.id)).size, 21);
const server = await startBeautifulServer(0);
const url = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 900 }, reducedMotion: 'reduce' });
const report = { status: 'running', evidenceClass: 'synthetic-browser-ui', components: [], checks: [], contrast: [], screenshots: [], errors: [] };
page.on('pageerror', error => report.errors.push(String(error)));
const select = async id => {
  await page.locator(`[data-component="${id}"]`).click();
  await page.locator(`[data-component-preview="${id}"]`).waitFor();
};
try {
  await page.goto(url);
  assert.equal(await page.locator('[data-component]').count(), 21);
  for (const theme of ['light', 'dark']) {
    await page.getByLabel('Theme', { exact: true }).selectOption(theme);
    for (const item of META) {
      await select(item.id);
      assert.equal(await page.getByRole('alert').count(), 0, `${item.id} failed to render`);
      assert.ok(await page.locator('[data-component-preview]').evaluate(e => e.children.length > 0));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${item.id} causes page overflow`);
      const filename = `${item.id}-${theme}.png`;
      await page.screenshot({ path: join(root, filename), fullPage: true }); report.screenshots.push(filename);
      if (theme === 'light') report.components.push(item.id);
    }
  }
  report.checks.push('All 21 components render in light and dark without page overflow or render-boundary errors');
  const isolation = await page.evaluate(() => {
    const plain = document.createElement('button'), decorated = document.createElement('button');
    decorated.className = 'fixed p-20 rounded-full flex';
    document.body.append(plain, decorated);
    const a = getComputedStyle(plain), b = getComputedStyle(decorated);
    const same = ['position', 'paddingTop', 'borderRadius', 'display'].every(name => a[name] === b[name]);
    plain.remove(); decorated.remove(); return same;
  });
  assert.equal(isolation, true, 'Vendor reset/utilities must not restyle controls outside their scope');
  report.checks.push('Compiled vendor styles are isolated from unrelated host controls');

  await select('search');
  await page.getByLabel('Search flavors', { exact: true }).fill('no-such-flavor');
  await page.getByText('No results found', { exact: true }).waitFor();
  await page.getByLabel('Search flavors', { exact: true }).fill('summer');
  await page.getByRole('button', { name: 'Forecast summer demand', exact: true }).waitFor();
  await select('filter-table');
  await page.getByRole('button', { name: /^Completed/ }).click();
  await page.getByText('Order waffle cones', { exact: true }).waitFor();
  assert.equal(await page.getByText('Restock mango sorbet', { exact: true }).isHidden(), true);
  report.checks.push('Search no-match/recovery and status table filtering work interactively');

  await select('code-block');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('fixture clipboard denied')) } }));
  await page.getByRole('button', { name: 'Copy code', exact: true }).click();
  await page.getByText('Clipboard unavailable. Select and copy the text manually.', { exact: true }).waitFor();
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => { window.__copied = value; } } }));
  await page.getByRole('button', { name: 'Copy code', exact: true }).click();
  await page.getByText('Copied', { exact: true }).waitFor();
  assert.ok((await page.evaluate(() => window.__copied)).includes('churnBatch'));
  report.checks.push('Code copy denial is handled without an unhandled rejection and success copies exact content');

  await select('agent-screen');
  const open = page.getByRole('button', { name: 'Open', exact: true });
  await open.focus(); await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog'); await dialog.waitFor();
  for (let index = 0; index < 12; index++) {
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => !!document.activeElement?.closest('dialog')), 'Screen preview focus escapes the modal');
  }
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await open.evaluate(e => document.activeElement === e), true);
  report.checks.push('Screen preview opens by keyboard, traps focus using a native dialog, closes with Escape and restores focus');

  for (const theme of ['light', 'dark']) {
    await page.getByLabel('Theme', { exact: true }).selectOption(theme);
    await select('context-cards');
    report.contrast.push(await auditContrast(page, theme, 'beautiful-catalog-controls'));
  }
  await page.setViewportSize({ width: 360, height: 768 });
  for (const id of ['approval-card', 'records-table', 'prompt-bar', 'flowchart', 'selection-actions']) {
    await select(id);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Narrow catalog overflows: ${id}`);
  }
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await select('context-cards');
  await page.screenshot({ path: join(root, 'narrow-forced-colors.png'), fullPage: true }); report.screenshots.push('narrow-forced-colors.png');
  assert.ok(await page.locator('.beautiful-ui').first().evaluate(e => [...e.querySelectorAll('*')].every(node => getComputedStyle(node).animationName === 'none')));
  report.checks.push('Narrow 360px layouts, forced colors and reduced-motion CSS');
  assert.equal((await fetch(url + '/../../package.json')).status, 404);
  assert.equal((await fetch(url + '/not-a-file')).status, 404);
  assert.deepEqual(report.errors, []);
  report.status = 'passed';
} catch (error) {
  report.status = 'failed'; report.error = String(error.stack ?? error); process.exitCode = 1;
  await page.screenshot({ path: join(root, 'failure.png'), fullPage: true }).catch(() => {});
} finally {
  await browser.close(); await new Promise(resolve => server.close(resolve));
  await writeFile(join(root, 'result.json'), JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify({ status: report.status, components: report.components.length, checks: report.checks, error: report.error, screenshots: report.screenshots.length }));
