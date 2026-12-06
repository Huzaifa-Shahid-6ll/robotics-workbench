import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const rows = read('standalone/arduino-parity.md').split(/\r?\n/)
  .filter(line => /^\| P\d{2} \|/.test(line))
  .map(line => line.split('|').slice(1, -1).map(cell => cell.trim()));

test('parity ledger covers the complete native inventory with bounded per-mode evidence', () => {
  const plan = [...read('Robotics-Standalone-Migration-Plan.md').matchAll(/^\| (P\d{2}) \| ([^|]+) \|/gm)]
    .map(([, id, area]) => [id, area.trim()])
    .filter(([id]) => Number(id.slice(1)) <= 23);
  assert.equal(plan.length, 23);
  assert.deepEqual(rows.map(row => row.slice(0, 2)), plan);
  for (const row of rows) {
    const [id, , destination, anchor, disposition, ...observations] = row;
    assert.equal(row.length, 9, id);
    assert.ok(destination, id);
    assert.match(anchor, /^`(?:browser|node)\/[\w./-]+\.(?:ts|tsx)#[^`]+`$/, id);
    assert.ok(!anchor.includes('..'), id);
    assert.ok(['Preserve', 'Wrap', 'Block effects'].includes(disposition), id);
    for (const observation of observations.slice(0, 3)) {
      assert.match(observation, /^(?:Pending\b|Gated\b|Observed .+S0[234])/, id);
    }
    assert.ok(observations[3], `${id} must specify its remaining check`);
  }
});

const checkout = process.env.RWB_ARDUINO_PARITY_CHECKOUT;
test('every native destination anchor exists at the pinned Arduino source commit',
  { skip: !checkout && 'Set RWB_ARDUINO_PARITY_CHECKOUT to the isolated Arduino checkout' }, () => {
    const { commit } = JSON.parse(read('standalone/upstream.json'));
    assert.match(commit, /^[a-f0-9]{40}$/);
    const git = (...args) => execFileSync('git', args, { cwd: checkout, encoding: 'utf8', windowsHide: true });
    assert.equal(git('rev-parse', 'HEAD').trim(), commit);
    for (const [id, , , anchor] of rows) {
      const [path, marker] = anchor.slice(1, -1).split('#');
      const source = git('show', `${commit}:arduino-ide-extension/src/${path}`);
      assert.ok(source.includes(marker), `${id}: ${anchor}`);
    }
  });
