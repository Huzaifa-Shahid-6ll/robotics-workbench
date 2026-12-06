import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (name, base = import.meta.url) => JSON.parse(readFileSync(new URL(name, base), 'utf8'));
const { tasks } = read('./tasks.json');
const { screens } = read('./screen-coverage.json');
const { checks } = read('./verification.json');
const { groups } = read('./screenshots/manifest.json');
const { tasks: packets } = read('../../tasks/task-index.json');
const checkIds = new Set(checks.map(check => check.id));
const tasksById = new Map(tasks.map(task => [task.taskId, task]));
const { documents } = read('../../doc-manifest.json');
const docs = new Map(documents.map(entry => [entry.id, readFileSync(resolve(root, entry.path), 'utf8')]));
const checkedPaths = new Set();

function checkPath(path) {
  assert.ok(path && !isAbsolute(path) && !path.includes('\\') && !path.split('/').includes('..'), path);
  if (!checkedPaths.has(path)) assert.ok(existsSync(resolve(root, path)), `Missing path: ${path}`);
  checkedPaths.add(path);
}

function checkDependencies(id, parents = []) {
  assert.ok(!parents.includes(id), `Cycle: ${[...parents, id].join(' → ')}`);
  const task = tasksById.get(id);
  assert.ok(task, `Unknown task: ${id}`);
  for (const dependency of task.dependsOn) checkDependencies(dependency, [...parents, id]);
}

assert.equal(tasksById.size, tasks.length);
assert.equal(checkIds.size, checks.length);
for (const task of tasks) {
  assert.match(task.taskId, /^UI-\d{3}$/);
  assert.ok(['planned', 'ready', 'in-progress', 'review', 'done', 'blocked'].includes(task.status));
  assert.ok(task.packet.split('/').every(packet => packets.some(item => item.task_id === packet)));
  assert.ok(task.documents.every(id => docs.has(id)));
  assert.ok(task.requirements.every(id => task.documents.some(doc => docs.get(doc).includes(id))));
  assert.ok(task.acceptanceIds.every(id => docs.get(id.match(/D\d+/)?.[0])?.includes(id)));
  for (const file of [...task.writeScope, ...task.changedFiles]) checkPath(file);
  assert.ok(task.evidence.every(id => checkIds.has(id)));
  if (task.status === 'done') assert.ok(task.changedFiles.length && task.evidence.length);
  if (task.status === 'blocked') assert.ok(task.blockers.length);
  checkDependencies(task.taskId);
}
assert.deepEqual(screens.map(entry => entry.screen), Array.from({ length: 18 }, (_, index) => `S${String(index + 1).padStart(2, '0')}`));
for (const screen of screens) {
  assert.ok(tasksById.has(screen.task));
  assert.ok(['complete', 'partial', 'blocked'].includes(screen.coverage));
  checkPath(screen.implementation);
}
for (const check of checks) {
  assert.ok(['passed', 'failed', 'blocked', 'not-run'].includes(check.result));
  for (const path of check.evidence ?? []) checkPath(path);
}
for (const group of groups) {
  checkPath(group.result);
  for (const screenshot of group.screenshots) checkPath(`${group.directory}/${screenshot}`);
  for (const [file, digest] of Object.entries(group.bundleSha256 ?? {})) {
    const path = `${group.directory}/${file}`;
    checkPath(path);
    assert.equal(createHash('sha256').update(readFileSync(resolve(root, path))).digest('hex'), digest, path);
  }
}
console.log(`${tasks.length} tasks, ${screens.length} screens, ${checks.length} checks and ${groups.length} capture groups validated.`);
