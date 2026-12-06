import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { auditContrast } from './contrast.mjs';

const root = resolve('artifacts/ui-components');
await mkdir(root, { recursive: true });
const documentQa = await readFile('scripts/ui/documents-qa.mjs', 'utf8');
const theme = documentQa.match(/const theme = `([\s\S]*?)`;/)?.[1];
assert.ok(theme, 'Reuse the existing host-theme fixtures');
await build({ entryPoints: ['packages/webviews/src/workbench.css'], bundle: true, outfile: join(root, 'controls.css') });
await writeFile(join(root, 'theme.css'), theme);
const fixtureLayout = `body{padding:24px}main{max-width:1100px;margin:auto;display:grid;gap:16px}.specimens{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.specimen{display:grid;align-content:start;gap:12px;min-width:0;border:1px solid var(--workbench-divider);border-radius:6px;padding:16px}.wide{grid-column:1/-1}.table-scroll{overflow:auto}table{border-collapse:collapse;width:100%}td,th{padding:8px;text-align:start;border-bottom:1px solid var(--workbench-divider)}.specimen .notice{margin:0}.fields{display:grid;gap:12px}header{display:flex;gap:16px;justify-content:space-between;align-items:start}header p{margin-top:8px}a{color:var(--vscode-textLink-foreground)}@media(max-width:600px){body{padding:12px}.specimens{grid-template-columns:minmax(0,1fr)}header{display:block}}`;
const html = `<!doctype html><html lang="en" data-theme="dark"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Robotics · Component system</title><link rel="stylesheet" href="controls.css"><link rel="stylesheet" href="theme.css"><style>${fixtureLayout}</style><main>
<header><div><h1>Robotics Workbench / Components</h1><p class="meta">Shared controls · Arc source recipes · host theme tokens</p></div><span class="chip">Design fixture · no hardware access</span></header>
<div class="specimens">
<section class="specimen"><h2>Actions</h2><p class="meta">Primary, secondary, unavailable and busy</p><div class="actions"><button class="primary" id="primary">Verify sketch</button><button>Inspect receipt</button><button disabled title="Connect an observed board first">Upload unavailable</button><button aria-busy="true" disabled>Compiling…</button></div><button class="link-button">Open source evidence →</button><p class="meta">An unavailable action retains its label and reason.</p></section>
<section class="specimen"><h2>Evidence & operation states</h2><div class="chips"><span class="status">◷ Queued</span><span class="status">◌ Running</span><span class="status">✓ Succeeded</span><span class="status status-failed">× Failed</span><span class="status status-outcome-unknown">! Outcome unknown</span></div><div class="chips"><span class="chip">Proposed · not applied</span><span class="chip">Historical source</span><span class="chip">Physical wiring unverified</span></div><p class="meta">Status always includes text; no color-only outcomes.</p></section>
<section class="specimen"><h2>Fields</h2><div class="fields"><label>Project name<input value="Greenhouse Rover"></label><label>Board<select><option>Arduino Uno · arduino:avr:uno</option><option>Board not selected</option></select></label><label>Sample interval (ms)<input value="-10" aria-invalid="true" aria-describedby="interval-error"></label><p id="interval-error" class="error-text">Enter a positive interval. Your draft is preserved.</p><label>Retained source<input readonly value="main.ino · revision 4"></label></div></section>
<section class="specimen"><h2>Context & disclosure</h2><details open><summary>3 identified sources</summary><p>main.ino · saved source snapshot</p><p class="meta">Board reference · intended connections · recorded run</p></details><label>Ask about this project<textarea placeholder="Describe the next change or investigation…"></textarea></label><div class="row"><span class="chip">Read-only</span><button class="primary">Send task</button></div><div class="notice">No physical observation is attached to this fixture.</div></section>
<section class="specimen wide"><h2>Navigation & records</h2><nav class="tabs" aria-label="Specimen views"><button aria-current="page">Components</button><button>Connections</button><button>Canvas</button></nav><div class="table-scroll"><table><thead><tr><th scope="col">Component</th><th scope="col">Identity</th><th scope="col">Evidence</th></tr></thead><tbody><tr><th scope="row">Soil moisture sensor</th><td>sensor-01 · A0</td><td><span class="chip">Intended connection</span></td></tr><tr><th scope="row">Pump driver</th><td>driver-01 · D9</td><td><span class="chip">Configuration required</span></td></tr></tbody></table></div></section>
<section class="specimen wide"><div class="empty"><h2>No matching recording</h2><p>Select a retained run to inspect its exact samples and build identity.</p><button>Choose recorded run</button></div></section>
</div><p class="meta">Source: <a href="https://uiarc.dev/">Arc</a> · Agent patterns: <a href="https://www.beautifului.dev/">Beautiful UI</a> · Table references: <a href="https://reui.io/">ReUI</a> / <a href="https://www.boardui.com/">BoardUI</a></p></main></html>`;
await writeFile(join(root, 'index.html'), html);
const tokens = await readFile('Robotics-Standalone-Design-Pack/tokens/design-tokens.css', 'utf8');
const standalone = await readFile('standalone/host/robotics-widget.css', 'utf8');
await writeFile(join(root, 'standalone.html'), `<!doctype html><html lang="en" data-theme="dark"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Standalone component fixture</title><style>body{margin:0}${tokens}${standalone}</style><button id="native">Native host fixture control</button><section class="rw-spike" data-rw-theme="dark"><h2>Robotics Workbench</h2><nav class="rw-shell"><div class="rw-shell-tabs"><button role="tab" aria-selected="true">Code</button><button role="tab" aria-selected="false">Hardware</button><button role="tab" aria-selected="false">Test</button><button role="tab" aria-selected="false">Artifacts</button></div></nav><dl><dt>Sketch</dt><dd>Greenhouse Rover</dd><dt>Board</dt><dd>arduino:avr:uno</dd><dt>Companion</dt><dd>Not connected · fixture</dd></dl><div class="rw-spike-actions"><button>Verify sketch</button><button disabled>Upload unavailable</button></div><section class="rw-agent"><h3>Workbench agent</h3><form><label>Provider<select><option>Codex</option></select></label><label>Task<textarea placeholder="Investigate the sensor…"></textarea></label><button type="button">Send task</button></form><div aria-label="Task transcript"><p><strong>User</strong><br>Inspect intended wiring.</p><p><strong>Agent</strong><br>The recorded source identifies A0. Physical wiring remains unverified.</p></div><details><summary>Context and operation evidence</summary><p>Saved source · revision 4</p></details></section></section></html>`);

const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const report = { status: 'running', evidenceClass: 'synthetic-browser-ui', checks: [], screenshots: [], contrast: [], limitations: ['Standalone is a CSS fixture, not a packaged native host test.', 'Preview controls use simulated data; no provider or hardware operation is performed.'] };
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
try {
  await page.goto(pathToFileURL(join(root, 'index.html')).href);
  for (const mode of ['dark', 'light', 'contrast']) {
    await page.evaluate(mode => { document.documentElement.dataset.theme = mode; }, mode);
    report.contrast.push(await auditContrast(page, mode, 'shared-controls'));
    await page.getByRole('button', { name: 'Verify sketch', exact: true }).focus();
    assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid');
    const name = `controls-${mode}.png`;
    await page.screenshot({ path: join(root, name), fullPage: true }); report.screenshots.push(name);
  }
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await page.getByLabel('Project name').fill('Retained draft');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await page.locator('#primary').evaluate(e => getComputedStyle(e).transitionDuration), '0s');
  for (const width of [320, 440, 1366]) {
    await page.setViewportSize({ width, height: 768 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Shared controls overflow at ${width}`);
  }
  await page.emulateMedia({ forcedColors: 'active' });
  assert.equal(await page.getByLabel('Project name').inputValue(), 'Retained draft');
  await page.screenshot({ path: join(root, 'controls-forced-colors.png'), fullPage: true });
  report.screenshots.push('controls-forced-colors.png');
  report.checks.push('Shared controls: three themes, keyboard focus, readable disabled/error text, retained input, 320/440/1366px, reduced motion and forced colors');
  await page.emulateMedia({ forcedColors: 'none', reducedMotion: 'reduce' });
  await page.goto(pathToFileURL(join(root, 'standalone.html')).href);
  assert.equal(await page.locator('#native').evaluate(e => getComputedStyle(e).minHeight), '0px', 'Standalone styles must stay inside the robotics widget');
  for (const mode of ['dark', 'light']) {
    await page.evaluate(mode => { document.documentElement.dataset.theme = mode; document.querySelector('.rw-spike').dataset.rwTheme = mode; }, mode);
    report.contrast.push(await auditContrast(page, mode, 'standalone-controls'));
  }
  await page.setViewportSize({ width: 440, height: 768 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: join(root, 'standalone-controls.png'), fullPage: true }); report.screenshots.push('standalone-controls.png');
  report.checks.push('Standalone scoped controls: dark/light, narrow layout and host-control isolation');
  for (const file of ['Robotics-Design-Preview.html', 'Robotics-Standalone-Design-Pack/Robotics-Design-Preview.html']) {
    await page.goto(pathToFileURL(resolve(file)).href);
    await page.setViewportSize({ width: 1366, height: 768 });
    for (const screen of ['code', 'wiring', 'experiments', 'review']) {
      await page.locator(`.nav[data-screen="${screen}"]`).click();
      assert.equal(await page.locator(`#${screen}`).evaluate(e => e.classList.contains('active')), true);
      const name = `${file.includes('/') ? 'pack' : 'root'}-${screen}.png`;
      await page.screenshot({ path: join(root, name), fullPage: true }); report.screenshots.push(name);
    }
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
    assert.equal(await page.locator('.button').first().evaluate(e => getComputedStyle(e).fontWeight), '500', 'Preview loads the component recipes');
  }
  report.checks.push('Both design previews: all four workspaces, source-linked styles and live theme switching');
  assert.deepEqual(errors, []);
  report.status = 'passed';
} catch (error) {
  report.status = 'failed'; report.error = String(error.stack ?? error); process.exitCode = 1;
  await page.screenshot({ path: join(root, 'failure.png'), fullPage: true });
} finally {
  await browser.close();
  await writeFile(join(root, 'result.json'), JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify({ status: report.status, checks: report.checks, error: report.error, screenshots: report.screenshots.length }));
