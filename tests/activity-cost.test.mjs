import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = name => readFileSync(new URL('../src/shell/scripts/' + name + '.js', import.meta.url), 'utf8');
const model = runInNewContext(script('activity-model') + script('activity-cost') + '\nactivityCost', { structuredClone });
const rate = { id: 'oct', from: '2026-10-01', through: '2026-10-31', yenPerHour: 4000 };
const entry = { uid: 'actual', kind: 'act', date: '2026-10-26', user: 'worker', scopeType: 'project', scopeId: '1', p: 1, cat: '資料作成', s: 600, e: 690 };

test('applies inclusive dates, detects overlapping rate periods and preserves uncosted hours', () => {
  assert.equal(model.rateError({ ...rate, id: 'overlap', from: '2026-10-31', through: '' }, [rate]), '単価の適用期間が重複しています');
  assert.equal(model.rateError({ ...rate, id: 'next', from: '2026-11-01', through: '' }, [rate]), null);
  assert.equal(model.rateError({ ...rate, from: '2026-02-30' }, []), '単価の適用期間を入力してください');
  assert.equal(model.calculate(entry, [rate]).yen, 6000);
  assert.equal(model.calculate({ ...entry, date: '2026-10-31' }, [rate]).yen, 6000);
  assert.equal(model.calculate({ ...entry, date: '2026-11-01' }, [rate]).yen, null);
  assert.equal(model.calculate({ ...entry, date: '2026-11-01' }, [rate]).hours, 1.5);
  assert.equal(model.calculate(entry, [rate, { ...rate, id: 'overlap' }]).status, 'overlap');
});

test('shares actor-filtered details, planned and actual totals, and frozen values across a JSON round trip', () => {
  let state = {
    activityRates: [rate],
    entries: [entry, { ...entry, uid: 'plan', kind: 'plan' }, { ...entry, uid: 'other', user: 'other' },
      { ...entry, uid: 'private', p: 2, scopeId: '2' }, { ...entry, uid: 'missing', date: '2026-11-01' }],
    rows: [], drafts: [], histories: []
  };
  let people = ['worker'];
  let manager = false;
  let saves = true;
  const live = { type: 'live' };
  const store = model.createStore({
    state: () => state, managedPeople: () => people, canViewProject: id => +id === 1,
    canManageRates: () => manager, checkpoint() {}, notify: () => saves
  });
  assert.deepEqual(JSON.parse(JSON.stringify(store.read(live).totals)), {
    plan: { hours: 1.5, yen: 6000, uncosted: 0 },
    act: { hours: 3, yen: 6000, uncosted: 1 }
  });
  assert.equal(store.detail(live, 'private'), undefined);
  assert.equal(store.detail(live, 'other'), undefined);
  assert.equal(store.saveRate({ ...rate, yenPerHour: 5000 }), '単価を管理する権限がありません');
  state.histories.push({ id: 'fixed', activityCosts: store.capture(live) });
  manager = true;
  people = ['worker', 'other'];
  saves = false;
  assert.ok(store.saveRate({ ...rate, yenPerHour: 5000 }));
  assert.equal(store.detail(live, 'actual').yen, 6000);
  saves = true;
  assert.equal(store.saveRate({ ...rate, yenPerHour: 5000 }), null);
  state = JSON.parse(JSON.stringify(state));
  assert.equal(store.detail(live, 'actual').yen, 7500);
  assert.equal(store.detail({ type: 'history', id: 'fixed' }, 'actual').yen, 6000);
  assert.equal(store.detail({ type: 'history', id: 'fixed' }, 'other'), undefined);
  assert.equal(store.read({ type: 'history', id: 'old' }).recorded, false);
});
