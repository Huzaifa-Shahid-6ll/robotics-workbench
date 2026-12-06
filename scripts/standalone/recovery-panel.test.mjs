import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { delimiter, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../../', import.meta.url));
const edge = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

test('native recovery renderer through the window service and save-picker boundaries', {
  skip: !existsSync(edge) && 'Edge or PLAYWRIGHT_CHROMIUM_EXECUTABLE is required.',
}, async t => {
  const { build } = require('esbuild');
  const { chromium, expect } = require('playwright/test');
  const bundle = await build({
    absWorkingDir: root,
    stdin: { loader: 'tsx', resolveDir: root, contents: `
      import * as React from 'react';
      import { createRoot } from 'react-dom/client';
      import { RoboticsRecoveryPanel } from './standalone/host/robotics-recovery-panel';
      const root = createRoot(document.querySelector('main'));
      const service = { request: value => window.recoveryRequest(value) };
      window.mountProject = projectId => root.render(<RoboticsRecoveryPanel service={service} projectId={projectId}
        pickDiagnosticDestination={() => window.pickDestination()} onReconnect={() => window.reconnected()} />);
    ` },
    alias: { '@theia/core/shared/react': 'react' },
    nodePaths: process.env.NODE_PATH?.split(delimiter),
    bundle: true, platform: 'browser', format: 'iife', outfile: 'recovery-fixture.js', write: false,
    plugins: [{ name: 'standalone-staged-stylesheet', setup(builder) {
      builder.onResolve({ filter: /\/src\/browser\/robotics-recovery\.css$/ }, () =>
        ({ path: join(root, 'standalone/host/robotics-recovery.css') }));
    } }],
  });
  const browser = await chromium.launch({ executablePath: edge, headless: true, args: ['--disable-background-networking'] });
  t.after(() => browser.close());

  async function fixture(t) {
    const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
    t.after(() => page.close());
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    t.after(() => assert.deepEqual(errors, []));
    const now = '2026-12-06T07:00:00.000Z';
    const project = randomUUID();
    const otherProject = randomUUID();
    const receipt = {
      projectId: project, expectedProjectRevision: 2, requestId: randomUUID(), operationId: randomUUID(),
      kind: 'upload', status: 'outcome-unknown', createdAt: now, finishedAt: now,
      artifactCount: 0, deviceId: randomUUID(), sourceSnapshotId: randomUUID(), firmwareArtifactSha256: 'a'.repeat(64), artifacts: [],
    };
    const device = { deviceId: receipt.deviceId, observationId: randomUUID(), observedAt: now, transportPath: 'COM17' };
    const redacted = '{"summary":"<script>local diagnostic</script>","token":"[REDACTED]"}';
    const diagnostic = {
      schemaVersion: 1, previewId: randomUUID(), projectId: project, projectRevision: 3, createdAt: now,
      bundleSha256: createHash('sha256').update(redacted).digest('hex'), byteLength: Buffer.byteLength(redacted), text: redacted,
    };
    const requests = [];
    const uploadTokens = [];
    const exportTokens = [];
    let selected = project;
    let reconnects = 0;
    let picks = 0;
    let picker = async () => undefined;
    let acknowledge = async () => ({});
    let exportArchive = async () => ({});
    const reply = (kind, data) => ({ schemaVersion: 1, kind, ...data });

    await page.exposeFunction('recoveryRequest', async request => {
      requests.push(request);
      assert.equal(request.schemaVersion, 1);
      if (request.action !== 'setup' && request.action !== 'reconnect') assert.equal(request.projectId, selected);
      switch (request.action) {
        case 'setup':
        case 'reconnect':
          return reply('setup', { setup: { projectId: selected, companion: 'ready', tools: [
            { id: 'codex', executablePath: 'C:/Work Bench/codex.exe', state: 'present', observedAt: now, version: null, authentication: 'unverified' },
          ] } });
        case 'history':
          return reply('history', { history: { projectId: selected, projectRevision: 3, operations: selected === project ? [receipt] : [],
            storage: { quarantined: 1, missing: 0, corrupt: 0 }, nextCursor: null, notice: 'History from retained evidence.' } });
        case 'receipt':
          assert.equal(request.operationId, receipt.operationId);
          return reply('receipt', { receipt });
        case 'prepare-acknowledgement': {
          assert.equal(request.operationId, receipt.operationId);
          const token = randomUUID();
          uploadTokens.push(token);
          return reply('acknowledgement-review', { token, projectRevision: 3, receipt, device });
        }
        case 'acknowledge': return acknowledge(request, reply);
        case 'diagnostics-preview': {
          const token = randomUUID();
          exportTokens.push(token);
          return reply('diagnostics-preview', { token, preview: diagnostic });
        }
        case 'diagnostics-export': return exportArchive(request, reply);
        default: throw new Error(`Unexpected fixture action ${request.action}`);
      }
    });
    await page.exposeFunction('pickDestination', () => { picks++; return picker(); });
    await page.exposeFunction('reconnected', () => { reconnects++; });
    await page.setContent('<main class="rw-spike"></main>');
    await page.addStyleTag({ path: 'standalone/host/robotics-widget.css' });
    await page.addStyleTag({ content: bundle.outputFiles.find(file => file.path.endsWith('.css')).text });
    await page.addScriptTag({ content: bundle.outputFiles.find(file => file.path.endsWith('.js')).text });
    const mount = id => { selected = id; return page.evaluate(value => window.mountProject(value), id); };
    await mount(project);
    const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
    await expect(button('Preview redacted diagnostics')).toBeEnabled();
    return { page, project, otherProject, receipt, device, diagnostic, button, mount, requests, uploadTokens, exportTokens,
      picks: () => picks, reconnects: () => reconnects, picker: fn => { picker = fn; },
      acknowledge: fn => { acknowledge = fn; }, exportArchive: fn => { exportArchive = fn; } };
  }

  await t.test('setup is read only until explicit reconnect', async t => {
    const f = await fixture(t);
    assert.deepEqual(f.requests.map(request => request.action), ['setup', 'history']);
    assert.equal(f.reconnects(), 0);
    await f.page.getByText('Codex · Executable present', { exact: true }).press('Enter');
    await expect(f.page.getByText('Authentication', { exact: true })).toBeVisible();
    await expect(f.page.getByText('C:/Work Bench/codex.exe')).toBeVisible();
    await f.button('Reconnect companion').press('Enter');
    await expect.poll(f.reconnects).toBe(1);
    await expect.poll(() => f.requests.map(request => request.action)).toEqual(['setup', 'history', 'reconnect', 'history']);
  });

  await t.test('acknowledgment requires a current device, a note and one explicit submission per review', async t => {
    const f = await fixture(t);
    f.acknowledge(async (_request, reply) => reply('error', { error: {
      code: 'OUTCOME_UNKNOWN', message: 'Inspect retained evidence.', next: 'review-history',
    } }));
    await f.button(/Inspect Upload receipt/).press('Enter');
    await expect(f.page.getByRole('heading', { name: 'Retained receipt' })).toBeFocused();
    await expect(f.page.getByText(f.receipt.firmwareArtifactSha256)).toBeVisible();
    assert.equal(f.uploadTokens.length, 0);
    await f.button('Review current device for acknowledgment').press('Enter');
    await expect(f.page.getByRole('heading', { name: 'Review stopped uploader' })).toBeFocused();
    await expect(f.page.getByText('COM17')).toBeVisible();
    const note = f.page.getByRole('textbox', { name: 'How did you confirm the uploader stopped?' });
    const confirm = f.page.getByRole('checkbox', { name: /confirmed the uploader process stopped/ });
    const submit = f.button('Acknowledge stopped uploader');
    await expect(submit).toBeDisabled();
    await confirm.check();
    await note.fill('   ');
    await expect(submit).toBeDisabled();
    await note.fill('  Uploader process exited.  ');
    await submit.evaluate(el => { el.click(); el.click(); });
    await expect(f.page.getByRole('alert')).toContainText('Acknowledgment outcome unknown');
    await expect(submit).toHaveCount(0);
    assert.deepEqual(f.requests.filter(request => request.action === 'acknowledge'), [{
      schemaVersion: 1, action: 'acknowledge', projectId: f.project, token: f.uploadTokens[0],
      confirmed: true, note: 'Uploader process exited.',
    }]);

    f.acknowledge(async (_request, reply) => reply('acknowledged', { result: {
      operationId: f.receipt.operationId, deviceId: f.device.deviceId, observationId: f.device.observationId,
      acknowledged: true, firmwareState: 'unknown',
    } }));
    await f.button('Review current device for acknowledgment').press('Enter');
    assert.notEqual(f.uploadTokens[1], f.uploadTokens[0]);
    await expect(confirm).not.toBeChecked();
    await expect(note).toHaveValue('  Uploader process exited.  ');
    await confirm.check();
    await submit.press('Enter');
    await expect(f.page.getByRole('status')).toContainText('Uploader acknowledgment recorded. The upload outcome and firmware state remain unknown.');
    assert.equal(f.requests.filter(request => request.action === 'acknowledge').length, 2);
  });

  await t.test('diagnostic export uses the reviewed preview once and drops a picker from a prior project', async t => {
    const f = await fixture(t);
    await f.button('Preview redacted diagnostics').click();
    await expect(f.page.getByRole('textbox', { name: 'Redacted JSON preview' })).toHaveValue(f.diagnostic.text);
    assert.equal(f.picks(), 0);
    const save = f.button('Choose destination and export reviewed JSON');
    await save.evaluate(el => { el.click(); el.click(); });
    await expect(f.page.getByRole('status')).toContainText('Save cancelled');
    assert.equal(f.picks(), 1);
    assert.equal(f.requests.filter(request => request.action === 'diagnostics-export').length, 0);

    const destination = 'C:/Work Bench/diagnostic.json';
    f.picker(async () => destination);
    f.exportArchive(async () => { throw new Error('Lost export reply'); });
    await save.click();
    await expect(f.page.getByRole('alert')).toContainText(`Export outcome unknown. Check ${destination}`);
    await expect(save).toHaveCount(0);
    assert.deepEqual(f.requests.filter(request => request.action === 'diagnostics-export'), [{
      schemaVersion: 1, action: 'diagnostics-export', projectId: f.project, token: f.exportTokens[0], confirmed: true, destination,
    }]);

    await f.button('Preview redacted diagnostics').click();
    f.exportArchive(async (_request, reply) => reply('diagnostics-exported', { result: {
      previewId: f.diagnostic.previewId, bundleSha256: f.diagnostic.bundleSha256, byteLength: f.diagnostic.byteLength, destination,
    } }));
    await save.click();
    await expect(f.page.getByRole('status')).toContainText('Reviewed diagnostics exported.');
    const exports = f.requests.filter(request => request.action === 'diagnostics-export');
    assert.equal(exports.length, 2);
    assert.equal(exports[1].token, f.exportTokens[1]);
    assert.notEqual(exports[1].token, exports[0].token);

    await f.button('Preview redacted diagnostics').click();
    await f.page.evaluate(() => {
      window.pickDestination = () => new Promise(resolve => { window.finishFixturePicker = resolve; });
    });
    await save.click();
    await f.page.waitForFunction(() => typeof window.finishFixturePicker === 'function');
    await f.mount(f.otherProject);
    await expect(f.page.getByText('No retained operations.')).toBeVisible();
    await f.page.evaluate(async value => {
      window.finishFixturePicker(value);
      await new Promise(resolve => requestAnimationFrame(resolve));
    }, destination);
    await expect(save).toHaveCount(0);
    assert.equal(f.requests.filter(request => request.action === 'diagnostics-export').length, 2);
    const wide = await f.page.locator('main').evaluate(el => el.scrollWidth > el.clientWidth);
    assert.equal(wide, false);
  });
});
