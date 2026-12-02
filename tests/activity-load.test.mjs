import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/shell/scripts/activity-model.js', import.meta.url), 'utf8');
const { activityLoadSummary, activityConcentration } = runInNewContext(source + '\n({activityLoadSummary, activityConcentration})');

test('adds recorded routine hours and detects days above 7.75 hours', () => {
  const load = activityLoadSummary([
    {date:'2026-11-16', duration:6},
    {date:'2026-11-16', duration:2, id:100},
    {date:'2026-11-17', s:540, e:1005},
    {date:'2026-11-17', duration:-1},
  ]);
  assert.equal(load.routine, 13.75);
  assert.equal(load.total, 15.75);
  assert.equal(load.routineRatio, 13.75 / 15.75);
  assert.deepEqual([...load.longDays], ['2026-11-16']);
  assert.equal(load.highRoutine, true);
  assert.equal(activityLoadSummary([]).routineRatio, 0);
});

test('detects concentration starting at 3 hours and 70 percent', () => {
  assert.equal(activityConcentration([2.5, 0]), null);
  assert.equal(activityConcentration([6, 4]), null);
  const concentrated = activityConcentration([3, 7]);
  assert.equal(concentrated.index, 1);
  assert.equal(concentrated.ratio, 0.7);
  assert.equal(activityConcentration([54 / 60, 1 / 60 + 2 / 60 + 123 / 60]).index, 1);
});
