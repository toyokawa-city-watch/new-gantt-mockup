import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const model = runInNewContext(readFileSync(new URL('../src/shell/scripts/blocking-relations.js', import.meta.url), 'utf8') + '\nblockingRelations', {
  todoIsClosed: status => status === '完了'
});
const edge = (from, to) => ({ type: 'blocks', from, to });
const rows = [{ id: 1, status: '進行中', done: 100 }, { id: 2, status: '新規' }, { id: 3, status: '完了' }];

test('old saves have no blockers and progress does not determine completion', () => {
  assert.equal(model.blockers(rows, undefined, 2).length, 0);
  assert.equal(model.blockers(rows, [edge(1, 2), edge(3, 2)], 2)[0].id, 1);
  assert.match(model.completionError(rows, [edge(1, 2)], 2), /#1/);
});

test('edges reject missing endpoints, loops, duplicates and transitive cycles', () => {
  const edges = [edge(1, 2), edge(2, 3)];
  for (const [from, to] of [[1, 9], [1, 1], [1, 2], [3, 1]]) {
    assert.ok(model.addError(rows, edges, from, to));
  }
  assert.equal(model.addError(rows, edges, 1, 3), '');
});

test('only the last blocker completing releases a target', () => {
  const before = rows.map(row => ({ ...row, status: '新規' }));
  const partial = before.map(row => row.id === 1 ? { ...row, status: '完了' } : row);
  const final = partial.map(row => row.id === 3 ? { ...row, status: '完了' } : row);
  const edges = [edge(1, 2), edge(3, 2)];
  assert.equal(model.released(before, partial, edges, edges).length, 0);
  assert.equal(model.released(partial, final, edges, edges)[0].id, 2);
  assert.equal(model.released(final, final, edges, edges).length, 0);
  assert.equal(model.released(partial, partial, edges, []).length, 0);
  assert.equal(model.released(before, partial, edges, [edge(1, 2)])[0].id, 2);
  assert.equal(model.released(before, final, edges, []).length, 0);
});
