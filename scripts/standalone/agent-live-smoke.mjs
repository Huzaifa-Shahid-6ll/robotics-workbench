import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { chromium, expect as playwrightExpect } from 'playwright/test';

const [port, directory, provider, model, mode] = process.argv.slice(2);
assert.ok(/^\d{4,5}$/.test(port) && Number(port) <= 65535 && directory && ['codex', 'opencode'].includes(provider) && model,
  'Supply the debug port, exact managed fixture directory, provider ID and authorized model.');
assert.ok(mode === undefined || mode === '--compile' || mode === '--expect-failure' || mode === '--resume');
const root = realpathSync(resolve('artifacts/standalone'));
const fixture = realpathSync(directory);
assert.match(relative(root, fixture), /^enabled-[A-Za-z0-9]+$/);
const sketch = realpathSync(join(fixture, 'sketchbook/CompileProbe/CompileProbe.ino'));
const sourceText = () => readFileSync(sketch, 'utf8');
const original = sourceText();
assert.match(original, /^\/\/ Synthetic compile-only compatibility fixture/);
const manifest = JSON.parse(readFileSync(join(fixture, 'sketchbook/CompileProbe/workbench.json'), 'utf8'));
assert.equal(manifest.name, 'Disposable standalone bench');
const marker = '// Standalone agent proposal proof';
assert.ok(!original.includes(marker));

const expect = playwrightExpect.configure({ timeout: 60_000 });
const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port, { timeout: 120_000 });
try {
  const page = browser.contexts().flatMap(context => context.pages()).find(candidate => /index\.html/.test(candidate.url()));
  assert.ok(page, 'The native Arduino renderer must be open.');
  await page.bringToFront();
  page.setDefaultTimeout(30_000);
  const sourceTab = page.locator('[id^="shell-tab-code-editor-opener"]').filter({ hasText: /^CompileProbe\.ino$/ }).first();
  const workbench = page.getByRole('region', { name: 'Arduino and companion status' });
  const panel = page.getByRole('region', { name: 'Robotics Agent' });
  const review = page.getByRole('region', { name: 'Sketch change review' });
  const showAgent = async () => {
    await sourceTab.waitFor({ timeout: 120_000 });
    if (!await workbench.isVisible()) await page.keyboard.press('Control+Alt+Shift+w');
    const open = workbench.getByRole('button', { name: 'Show agent', exact: true });
    await expect(open.or(panel)).toBeVisible();
    if (await open.isVisible()) await open.click();
    await expect(panel.getByText('Managed project revision 1')).toBeVisible();
  };
  await showAgent();
  const source = page.locator('.theia-editor[id^="code-editor-opener:file:"] .monaco-editor:visible .view-lines[role="presentation"]');
  const focusSource = async () => {
    await sourceTab.click();
    await source.click();
  };
  const draft = panel.getByLabel('Task draft');
  const prompt = mode === '--compile'
    ? 'Use Workbench project_snapshot to identify the selected manifest target. Call Workbench build_compile once with a new UUID requestId, expectedProjectRevision 1, and the exact sourceSnapshotId from supplied context. Check the returned operation with operation_get. Do not write source, upload, capture or invoke a shell.'
    : 'Read the saved CompileProbe.ino. Propose adding exactly one source comment: ' + marker +
      '. Preserve every other character, including newlines. Do not use any Workbench MCP tools or invoke a shell. Return the structured source proposal as instructed by Workbench.';
  if (mode !== '--resume') {
    await panel.getByRole('combobox', { name: 'Provider', exact: true }).selectOption(provider);
    await panel.getByLabel('Model', { exact: true }).fill(model);
    await panel.getByRole('button', { name: 'Check provider' }).click();
    await expect(panel.getByText(new RegExp('^' + provider + ' · ready'))).toBeVisible();
    await draft.fill(prompt);
    await page.reload();
    await showAgent();
    await expect(draft).toHaveValue(prompt);
    await expect(panel.getByLabel('Model', { exact: true })).toHaveValue(model);
    await panel.getByRole('button', { name: 'Send task' }).click();
  }
  const taskStatus = (states) => panel.getByText(new RegExp('^Task (' + states + ') · ' + provider + ' ·'));
  if (mode === '--expect-failure') {
    await expect(taskStatus('failed').or(panel.getByRole('alert'))).toBeVisible({ timeout: 180_000 });
    await expect(draft).toHaveValue(prompt);
    assert.equal(sourceText(), original);
    console.log(provider + ': live rejection retained the draft and original source bytes.');
  } else {
    await expect(taskStatus('succeeded|failed|cancelled|outcome-unknown')).toBeVisible({ timeout: 240_000 });
    await expect(taskStatus('succeeded')).toContainText(provider + ' · ' + model);
    await panel.getByText('Context and operation evidence').click();
    if (mode === '--compile') {
      await expect(panel.getByText(/^compile · succeeded · [0-9a-f-]{36}$/)).toBeVisible();
      assert.equal(sourceText(), original);
      console.log(provider + ': live provider-linked compiler receipt succeeded with unchanged source.');
    } else {
      await expect(panel.getByText('No Workbench operation receipt is linked to this task.')).toBeVisible();
      await focusSource();
      await panel.getByRole('button', { name: 'Stage proposal in native review' }).click();
      await expect(review.getByText(/Proposed edit/)).toBeVisible();
      assert.equal(sourceText(), original);
      await review.getByRole('button', { name: 'Compare retained change' }).click();
      await expect(page.locator('.monaco-diff-editor:visible')).toBeVisible();
      await review.getByRole('button', { name: 'Apply to editor' }).click();
      await focusSource();
      await expect(source).toContainText(marker);
      assert.equal(sourceText(), original);
      await page.keyboard.press('Control+s');
      await expect.poll(sourceText).toContain(marker);
      await page.keyboard.press('Control+z');
      await page.keyboard.press('Control+s');
      await expect.poll(sourceText).toBe(original);
      await review.getByRole('button', { name: 'End review' }).click();
      await page.reload();
      await showAgent();
      await expect(taskStatus('succeeded')).toBeVisible();
      console.log(provider + (mode === '--resume' ? ': retained live source proposal' : ': live source proposal and draft reload') +
        ', explicit S05 review/save/undo, retained task reload passed.');
    }
  }
} finally {
  await browser.close();
}
