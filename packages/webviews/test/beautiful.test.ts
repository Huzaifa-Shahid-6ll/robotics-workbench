import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EvidenceCards, EvidenceCode, ObservedTools, RetainedLoading } from '../src/ui/beautiful/live';

test('Beautiful UI evidence uses supplied facts immediately and escapes untrusted text', () => {
  const html = renderToStaticMarkup(createElement(EvidenceCards, { title: 'Retained controller', body: '<img src=x onerror="alert(1)">', source: 'snapshot://source-4' }));
  assert.ok(html.includes('Retained controller'));
  assert.ok(html.includes('snapshot://source-4'));
  assert.ok(html.includes('&lt;img'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('Vendor onboarding'));
  assert.ok(!html.includes('opacity:0'));
});

test('Beautiful UI tool chips render all observed activities without a simulated sequence', () => {
  const activities = Array.from({ length: 8 }, (_, index) => ({ id: String(index), title: `Observed file ${index}`, summary: `Retained detail ${index}` }));
  const html = renderToStaticMarkup(createElement(ObservedTools, { activities }));
  for (const item of activities) assert.ok(html.includes(item.title));
  assert.ok(!html.includes('npm run freeze'));
  assert.ok(!html.includes('ChurnSchedule'));
});

test('Beautiful UI code renders exact supplied content rather than the demo code', () => {
  const html = renderToStaticMarkup(createElement(EvidenceCode, { filename: 'receipt.json', value: '{"status":"outcome-unknown","text":"<script>"}' }));
  assert.ok(html.includes('receipt.json'));
  assert.ok(html.includes('outcome-unknown'));
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('churnBatch'));
});

test('Live loading announces its label without a changing demo timer', () => {
  const html = renderToStaticMarkup(createElement(RetainedLoading, { label: 'Refreshing retained state…' }));
  assert.ok(html.includes('role="status"'));
  assert.ok(html.includes('Refreshing retained state…'));
  assert.ok(!html.includes('0.0s'));
  assert.ok(!html.includes('tabular-nums'));
});
