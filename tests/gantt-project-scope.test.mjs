import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = new URL('../src/gantt/scripts/project-scope.js', import.meta.url);
const model = () => runInNewContext(readFileSync(source, 'utf8') + '\n({ ganttProjectCatalog, ganttProjectSelection })');
const catalog = [
  {id: 10, name: '総務課', organizingFolder: true},
  {id: 11, name: '定例', parent: 10, dept: '総務課', members: ['青木'], managers: ['青木']},
  {id: 12, name: '他部署の支援', dept: '財政課', members: ['青木']},
  {id: 13, name: '非公開の整理棚', organizingFolder: true},
  {id: 14, name: '見える案件', parent: 13, dept: '財政課'},
  {id: 15, name: '非公開の案件', parent: 10, dept: '総務課'},
];
const person = {name: '青木', dept: '総務課'};
const canView = id => id !== 13 && id !== 15;

test('selects current projects by scope and follows new monthly projects', () => {
  const {ganttProjectCatalog, ganttProjectSelection} = model();
  const original = ganttProjectCatalog(catalog, canView);
  const selected = (projects, scope, ids = [], actor = person) => {
    const result = ganttProjectSelection(projects, actor, scope, ids);
    return [result.scope, ...result.ids];
  };
  assert.deepEqual(selected(original, 'mine'), ['mine', 11]);
  assert.deepEqual(selected(original, 'all'), ['all', 11, 12, 14]);
  assert.deepEqual(selected(original, 'member'), ['member', 11, 12]);
  assert.deepEqual(selected(original, 'managed'), ['managed', 11]);
  assert.deepEqual(selected(original, 'mine', [], {...person, dept: ''}), ['member', 11, 12]);
  assert.deepEqual(selected(original, 'custom', [12, 15]), ['custom', 12]);
  const revised = ganttProjectCatalog([...catalog, {id: 16, name: '2026年12月（定例）', parent: 10, dept: '総務課'}], canView);
  assert.deepEqual(selected(revised, 'mine'), ['mine', 11, 16]);
  assert.deepEqual(selected(revised, 'custom', [11]), ['custom', 11]);
});

test('keeps visible folder names and removes inaccessible ancestry', () => {
  const {ganttProjectCatalog} = model();
  const projects = ganttProjectCatalog(catalog, canView);
  assert.deepEqual(Array.from(projects, project => project.id), [10, 11, 12, 14]);
  assert.deepEqual(Array.from(projects.find(project => project.id === 11).folderIds), [10]);
  assert.equal(projects.find(project => project.id === 14).parent, null);
  assert.equal(projects.find(project => project.id === 14).path, '見える案件');
});
