import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { arch, release } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { chromium, expect as playwrightExpect } from 'playwright/test';

const expect = playwrightExpect.configure({ timeout: 20_000 });
const [port, directory] = process.argv.slice(2);
assert.ok(/^\d{4,5}$/.test(port) && Number(port) <= 65535 && directory,
  'Supply the loopback debug port and the exact enabled or disabled fixture directory from launch.mjs.');
const fixture = realpathSync(directory);
assert.match(relative(realpathSync(resolve('artifacts/standalone')), fixture), /^(enabled|disabled)-[A-Za-z0-9]+$/);
const sketch = realpathSync(join(fixture, 'sketchbook', 'CompileProbe'));
assert.equal(relative(fixture, sketch), join('sketchbook', 'CompileProbe'));
const sourcePath = join(sketch, 'CompileProbe.ino');
assert.equal(realpathSync(sourcePath), sourcePath);
const source = readFileSync(sourcePath);
assert.match(source.toString('utf8'), /^\/\/ Synthetic compile-only compatibility fixture/);
const evidence = join(fixture, 'shell-evidence');
mkdirSync(evidence, { recursive: true });
const record = { checks: [], captures: [], environment: { platform: process.platform, release: release(), arch: arch() }, limitations: [
  'Automated keyboard, computed styles, Chromium viewport emulation and native Electron zoom.',
  'Board selection uses the native Arduino dialog. The harness opens no serial monitor and starts no upload.',
  'Accessibility tree and keyboard checks do not establish Windows Narrator speech or physical display scaling.',
] };

const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port, { timeout: 120_000 });
try {
  const page = browser.contexts().flatMap(context => context.pages()).find(candidate => /index\.html/.test(candidate.url()));
  assert.ok(page, 'Open the isolated Arduino IDE renderer.');
  record.environment.display = await page.evaluate(() => ({
    width: screen.width, height: screen.height, availableWidth: screen.availWidth, availableHeight: screen.availHeight,
  }));
  await expect.poll(() => decodeURIComponent(new URL(page.url()).hash.slice(1))
    .replace(/^\/([a-z]:)/i, '$1').replaceAll('\\', '/').toLowerCase(), { timeout: 120_000 })
    .toBe(sketch.replaceAll('\\', '/').toLowerCase());
  const pane = page.locator('.rw-spike');
  const widget = page.locator('#robotics-workbench-status');
  const activities = pane.getByRole('tablist', { name: 'Workbench activities' });
  const tab = name => activities.getByRole('tab', { name, exact: true });
  const action = name => pane.getByRole('button', { name, exact: true });
  const sourceTab = page.locator('[id^="shell-tab-code-editor-opener"]').filter({ hasText: /^CompileProbe\.ino$/ }).first();
  await expect(sourceTab).toBeVisible({ timeout: 120_000 });
  await expect(page.locator('.theia-preload')).toBeHidden({ timeout: 120_000 });
  const search = page.getByPlaceholder('Search board');
  if (await search.isVisible()) await page.keyboard.press('Escape');
  if (await pane.isVisible()) {
    await page.keyboard.press('Control+Alt+Shift+w');
    await expect(pane).toBeHidden();
  }
  await page.keyboard.press('Control+Alt+Shift+w');
  await expect(pane).toBeVisible();
  await expect(widget).toBeFocused();
  if (await tab('Code').getAttribute('aria-selected') !== 'true') {
    await activities.locator('[aria-selected="true"]').focus();
    await page.keyboard.press('Home');
    await widget.focus();
  }
  await expect(tab('Code')).toHaveAttribute('aria-selected', 'true');
  await expect(tab('Code')).toHaveAttribute('tabindex', '0');
  await expect(tab('Hardware')).toHaveAttribute('tabindex', '-1');
  await page.keyboard.press('Tab');
  await expect(tab('Code')).toBeFocused();
  await expect(action('Focus sketch editor')).toBeEnabled();
  await page.keyboard.press('Tab');
  await expect(action('Focus sketch editor')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('.theia-editor')))).toBe(true);
  await page.keyboard.press('Control+Alt+Shift+w');
  await expect(pane).toBeHidden();
  await page.keyboard.press('Control+Alt+Shift+w');
  await expect(pane).toBeVisible();
  await expect(widget).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(tab('Code')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(tab('Hardware')).toBeFocused();
  await expect(tab('Hardware')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Tab');
  await expect(action('Choose board and port')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(search).toBeVisible();
  record.environment.boardSearchAutoFocused = await search.evaluate(element => element === document.activeElement);
  if (!record.environment.boardSearchAutoFocused) await page.keyboard.press('Tab');
  await expect(search).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(search).toBeHidden();
  await expect(action('Choose board and port')).toBeFocused();
  await page.keyboard.press('Enter');
  await search.fill('Arduino Uno');
  await page.locator('#select-board-dialog-container').getByText(/^Arduino Uno$/i).first().click();
  await page.getByRole('button', { name: 'OK', exact: true }).last().click();
  await expect(pane.getByText('arduino:avr:uno', { exact: true })).toBeVisible();
  record.checks.push('Workbench keyboard toggle, roving tabs, editor focus, native board dialog entry and Escape focus return. Selected Uno through the native dialog.');

  await tab('Hardware').focus();
  await page.keyboard.press('ArrowRight');
  await expect(tab('Test')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(action('Open Arduino Output')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#shell-tab-outputView').or(page.getByRole('tab', { name: 'Output', exact: true })).first()).toBeVisible();
  await tab('Test').focus();
  await page.keyboard.press('End');
  await expect(tab('Artifacts')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(action('Export compiled binary')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => readdirSync(sketch, { recursive: true }).filter(name => name.endsWith('.hex')).length,
    { timeout: 90_000 }).toBeGreaterThan(0);
  await expect(action('Verify sketch')).toBeEnabled({ timeout: 120_000 });
  await expect(pane.getByRole('status').filter({ hasText: /Compiled/ })).toBeVisible();
  assert.deepEqual(readFileSync(sourcePath), source);
  record.checks.push('Native Arduino Output, actual compiled artifact export, and preserved copied sketch bytes.');
  record.artifacts = readdirSync(sketch, { recursive: true }).filter(name => name.endsWith('.hex')).map(name =>
    ({ name, sha256: createHash('sha256').update(readFileSync(join(sketch, name))).digest('hex') }));

  if (await action('Collapse left sidebar').isVisible()) await action('Collapse left sidebar').click();
  await expect(action('Expand left sidebar')).toBeVisible();
  await action('Expand left sidebar').focus();
  await page.keyboard.press('Space');
  await expect(action('Collapse left sidebar')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(action('Expand left sidebar')).toBeVisible();
  record.checks.push('Left native sidebar expanded and collapsed by keyboard while the sketch stayed open.');

  const changeTheme = async (label, value) => {
    await page.keyboard.press('Control+,');
    const select = page.locator('select:visible').filter({ has: page.locator('option', { hasText: /^Dark High Contrast$/ }) }).first();
    await select.selectOption({ label });
    await page.getByRole('button', { name: 'OK', exact: true }).last().click();
    await expect(pane).toHaveAttribute('data-rw-theme', value);
  };
  const session = await page.context().newCDPSession(page);
  const sizes = [
    { width: 1366, height: 768, zoom: 1 },
    { width: 1366, height: 768, zoom: 1.25 },
    { width: 1366, height: 768, zoom: 1.5 },
    { width: 1280, height: 720, zoom: 1.5 },
    { width: 1920, height: 1080, zoom: 1 },
  ];
  const nativeZoom = factor => page.evaluate(level => window.electronTheiaCore.setZoomLevel(level),
    Math.log(factor) / Math.log(1.2));
  const metrics = () => page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio }));
  for (const zoom of [1, 1.25, 1.5]) {
    await nativeZoom(zoom);
    await expect.poll(() => page.evaluate(() => window.electronTheiaCore.getZoomLevel()))
      .toBeCloseTo(Math.log(zoom) / Math.log(1.2), 1);
    (record.environment.nativeZoom ??= []).push({ zoom, ...await metrics() });
    await action('Export compiled binary').scrollIntoViewIfNeeded();
    await expect(action('Export compiled binary')).toBeInViewport();
  }
  await nativeZoom(1);
  for (const [theme, label] of [['dark', 'Dark'], ['light', 'Light'], ['contrast', 'Dark High Contrast']]) {
    await session.send('Emulation.clearDeviceMetricsOverride');
    await changeTheme(label, theme);
    for (const size of sizes) {
      await session.send('Emulation.setDeviceMetricsOverride', {
        mobile: false, deviceScaleFactor: size.zoom,
        width: Math.round(size.width / size.zoom), height: Math.round(size.height / size.zoom),
      });
      for (const [activity, name] of [
        ['Code', 'Focus sketch editor'], ['Hardware', 'Choose board and port'],
        ['Test', 'Open Arduino Output'], ['Artifacts', 'Export compiled binary'],
      ]) {
        await tab(activity).click();
        const control = action(name);
        await control.scrollIntoViewIfNeeded();
        await expect(control).toBeInViewport();
        await expect(control).toBeEnabled();
        await expect(pane.getByRole('button', { name: 'Verify sketch', exact: true })).toBeEnabled();
        assert.equal(await pane.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
      }
      await page.keyboard.press('Tab');
      await expect(action('Export compiled binary')).toBeFocused();
      const contrast = await sampleContrast(pane);
      const file = `${theme}-${size.width}x${size.height}-${Math.round(size.zoom * 100)}.png`;
      await page.screenshot({ path: join(evidence, file) });
      record.captures.push({ theme, ...size, actual: await metrics(), file, contrast });
      console.log('Checked', file);
    }
  }
  await session.send('Emulation.clearDeviceMetricsOverride');
  const followSystem = action('Follow system theme');
  await page.emulateMedia({ colorScheme: 'dark' });
  await followSystem.click();
  await expect(followSystem).toHaveAttribute('aria-pressed', 'true');
  await expect(pane).toHaveAttribute('data-rw-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(pane).toHaveAttribute('data-rw-theme', 'light');
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(pane).toHaveAttribute('data-rw-theme', 'contrast');
  await page.emulateMedia({ forcedColors: 'none' });
  await changeTheme('Dark', 'dark');
  await expect(followSystem).toHaveAttribute('aria-pressed', 'false');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(pane).toHaveAttribute('data-rw-theme', 'dark');
  await changeTheme('Dark High Contrast', 'contrast');
  record.checks.push('Follow System updated the native theme across dark, light and forced colors. Explicit Arduino Preferences theme selection returned to manual mode.');
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await tab('Artifacts').focus();
  await page.keyboard.press('Tab');
  await expect(action('Export compiled binary')).toBeFocused();
  assert.equal(await pane.evaluate(el => getComputedStyle(el).scrollBehavior), 'auto');
  const contrast = await sampleContrast(pane);
  await page.screenshot({ path: join(evidence, 'forced-colors-reduced-motion.png') });
  record.captures.push({ file: 'forced-colors-reduced-motion.png', ...await metrics(), contrast });
  await page.emulateMedia({ colorScheme: 'no-preference', forcedColors: 'none', reducedMotion: 'no-preference' });
  record.checks.push('Three native themes, three native zoom settings, 15 emulated layout cases, visible keyboard focus, selected and control contrast, and forced colors with reduced motion.');
  record.accessibilityTree = await pane.ariaSnapshot();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(pane).toBeVisible({ timeout: 60_000 });
  await expect(tab('Artifacts')).toHaveAttribute('aria-selected', 'true');
  await expect(action('Expand left sidebar')).toBeVisible();
  await expect(sourceTab).toBeVisible();
  assert.deepEqual(readFileSync(sourcePath), source);
  record.checks.push('Native reload restored the Workbench pane, selected activity, collapsed left sidebar, and sketch tab.');
  console.log(JSON.stringify(record.checks, null, 2));
} catch (error) {
  record.failure = String(error);
  throw error;
} finally {
  writeFileSync(join(evidence, 'result.json'), JSON.stringify(record, null, 2));
  await browser.close();
}

async function sampleContrast(pane) {
  const values = await pane.evaluate(el => {
    const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number);
    const luminance = value => rgb(value).map(channel => channel / 255)
      .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
      .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
    const ratio = (a, b) => {
      const values = [luminance(a), luminance(b)].sort((a, b) => b - a);
      return (values[0] + 0.05) / (values[1] + 0.05);
    };
    const background = getComputedStyle(el).backgroundColor;
    const action = getComputedStyle(document.activeElement);
    const selected = getComputedStyle(el.querySelector('[aria-selected="true"][role="tab"]'));
    return {
      body: ratio(getComputedStyle(el).color, background),
      action: ratio(action.color, action.backgroundColor),
      selected: ratio(selected.color, selected.backgroundColor),
      controlBorder: ratio(action.borderTopColor, background),
      focus: ratio(action.outlineColor, background),
      focusWidth: parseFloat(action.outlineWidth),
    };
  });
  for (const role of ['body', 'action', 'selected']) assert.ok(values[role] >= 4.5, JSON.stringify(values));
  for (const role of ['controlBorder', 'focus']) assert.ok(values[role] >= 3, JSON.stringify(values));
  assert.ok(values.focusWidth >= 2, JSON.stringify(values));
  return values;
}
