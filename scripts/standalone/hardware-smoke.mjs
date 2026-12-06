import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { chromium, expect as playwrightExpect } from 'playwright/test';

const [debugPort, directory, targetPort, authorization] = process.argv.slice(2);
assert.ok(/^\d{4,5}$/.test(debugPort) && Number(debugPort) <= 65535 && directory);
assert.ok(/^COM[1-9]\d*$/.test(targetPort), 'Pass the independently identified Uno port.');
const monitorOnly = authorization === '--monitor-only';
assert.ok(!authorization || monitorOnly || authorization === '--authorized-uno-firmware-replacement');
const fixture = realpathSync(directory);
assert.match(relative(realpathSync(resolve('artifacts/standalone')), fixture), /^enabled-[A-Za-z0-9]+$/);
const sketch = realpathSync(join(fixture, 'sketchbook/HardwareProbe'));
assert.match(readFileSync(join(sketch, 'HardwareProbe.ino'), 'utf8'), /^\/\/ Dedicated Uno bench. Serial output only\./);
const manifest = JSON.parse(readFileSync(join(sketch, 'workbench.json'), 'utf8'));
assert.equal(manifest.targets[0].fqbn, 'arduino:avr:uno');
const expect = playwrightExpect.configure({ timeout: 90_000 });
const browser = await chromium.connectOverCDP('http://127.0.0.1:' + debugPort, { timeout: 120_000 });
const evidence = { evidenceClass: 'native-host', projectId: manifest.projectId, port: targetPort, checks: [] };
const evidencePath = join(fixture, monitorOnly ? 'hardware-monitor-smoke.json' : 'hardware-smoke.json');
function verifyUsbIdentity() {
  const expected = process.env.RWB_AUTHORIZED_UNO_INSTANCE_ID;
  assert.match(expected ?? '', /^USB\\VID_2341&PID_0043\\[0-9A-Z]+$/i, 'Supply the dedicated Uno USB identity.');
  const ports = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    'ConvertTo-Json -InputObject @(Get-PnpDevice -PresentOnly -Class Ports | Select-Object FriendlyName,InstanceId,Status) -Compress',
  ], { encoding: 'utf8' }));
  assert.ok(ports.some(item => item.Status === 'OK' && item.InstanceId.toUpperCase() === expected.toUpperCase() &&
    item.FriendlyName.endsWith(`(${targetPort})`)), 'The currently connected USB identity does not match the authorized bench.');
}
try {
  const page = browser.contexts().flatMap(context => context.pages()).find(candidate => /index\.html/.test(candidate.url()));
  assert.ok(page);
  await page.bringToFront();
  await expect.poll(() => decodeURIComponent(new URL(page.url()).hash.slice(1)).replace(/^\//, '').replaceAll('\\', '/').toLowerCase())
    .toBe(sketch.replaceAll('\\', '/').toLowerCase());
  const transcript = () => page.locator('body').ariaSnapshot();
  const board = new RegExp('Arduino Uno on ' + targetPort + '(?![0-9])', 'i');
  if (!board.test(await transcript())) {
    const selection = page.locator('.arduino-boards-dropdown-item--label').filter({ hasText: new RegExp('Arduino Uno\\s*' + targetPort + '$', 'i') });
    if (!await selection.isVisible()) await page.locator('.arduino-boards-toolbar-item-container').click();
    await selection.click();
  }
  await expect.poll(transcript).toMatch(board);
  if (!monitorOnly) {
    const compile = /Managed compile ([0-9a-f-]{36}) succeeded\. Build ([0-9a-f-]{36}), artifact SHA-256 ([0-9a-f]{64})/;
    const visibleAttempt = await transcript();
    if (!compile.test(visibleAttempt) && !visibleAttempt.includes('Compiling sketch...')) {
      await page.locator('#arduino-verify-sketch--toolbar').click();
    }
    await expect.poll(transcript, { timeout: 360_000 }).toMatch(compile);
    const [, compileOperationId, buildId, artifactSha256] = (await transcript()).match(compile);
    evidence.checks.push({ type: 'native-verify', compileOperationId, buildId, artifactSha256 });
  }

  if (authorization && !monitorOnly) {
    await page.locator('#arduino-upload-sketch--toolbar').click();
    const confirm = page.getByRole('button', { name: 'Upload exact artifact', exact: true });
    await expect(confirm).toBeVisible({ timeout: 360_000 });
    const uploadHash = new RegExp('Replace firmware on arduino:avr:uno at ' + targetPort + '\\? Artifact SHA-256 ([0-9a-f]{64})');
    await expect.poll(transcript).toMatch(uploadHash);
    const [, confirmedSha256] = (await transcript()).match(uploadHash);
    verifyUsbIdentity();
    await confirm.click();
    const upload = new RegExp('Uploader reported success for ' + targetPort + ', SHA-256 ' + confirmedSha256 + '\\. Operation ([0-9a-f-]{36})');
    await expect.poll(transcript, { timeout: 240_000 }).toMatch(upload);
    const [, uploadOperationId] = (await transcript()).match(upload);
    evidence.checks.push({ type: 'native-upload', uploadOperationId, artifactSha256: confirmedSha256, verification: 'uploader-reported-only' });
  }

  if (authorization) {
    if (monitorOnly) verifyUsbIdentity();
    const monitor = page.locator('.serial-monitor:visible');
    if (!await monitor.isVisible()) await page.locator('#toggle-serial-monitor').click();
    const baud = monitor.locator('.arduino-select__control').filter({ hasText: /\d+ baud/ });
    await expect(baud).toBeVisible();
    if (!(await baud.innerText()).includes('115200 baud')) {
      await baud.click();
      await monitor.getByRole('option', { name: '115200 baud', exact: true }).click();
    }
    const output = monitor.locator('.body');
    await expect(output).toContainText('s07:42');
    evidence.checks.push({ type: 'native-serial-monitor', observed: 's07:42', baud: 115200 });
    if (monitorOnly) {
      const send = monitor.getByRole('textbox');
      await send.fill('~');
      await send.press('Enter');
      await expect(output).toContainText('~');
      evidence.checks.push({ type: 'native-serial-send', observed: 'probe echoed the sent byte' });
    }
  }
} finally {
  writeFileSync(evidencePath, JSON.stringify(evidence, null, 2));
  await browser.close();
}
console.log('Native hardware evidence:', evidencePath);
