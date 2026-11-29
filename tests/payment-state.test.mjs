import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/shell/scripts/payment-model.js', import.meta.url), 'utf8');
const blocking = readFileSync(new URL('../src/shell/scripts/blocking-relations.js', import.meta.url), 'utf8');
const { createStore } = runInNewContext(blocking + source + '\npaymentModel', {
  structuredClone,
  todoIsClosed: status => status === '完了'
});

function fixture() {
  let state = {
    rows: [{ id: 4, p: 2, v: 8, status: '進行中' }],
    people: [{ name: '担当' }], blockRelations: [],
    budgetCards: [{ id: 'a', name: '外注', projectId: 1, versionId: 7, amount: 3000000 }]
  };
  let fail = false;
  let manage = true;
  const store = createStore({
    state: () => state, canView: p => p <= 2, canManage: p => manage && p === 1,
    transact: (_label, change) => {
      const before = structuredClone(state);
      const value = change();
      if (fail) { state = before; return false; }
      return value;
    },
    insertIssue: fields => {
      const row = { id: 9, ...fields, status: '新規' };
      state.rows.push(row);
      return row;
    }
  });
  const create = () => store.create('a', 7, { who: '担当', due: '2026-11-30', inspection: '4' });
  const confirm = () => store.confirm(9, { inspectedOn: '2026-11-25', serviceMonth: '2026-11', paidOn: '2026-11-30' });
  return { store, create, confirm, state: () => state, fail: () => { fail = true; }, deny: () => { manage = false; },
    reload: () => { state = JSON.parse(JSON.stringify(state)); } };
}

test('one payment carries the card amount and original version through task movement and reload', () => {
  const f = fixture();
  assert.equal(f.create().id, 9);
  const ticket = f.state().rows.find(row => row.id === 9);
  assert.equal(ticket.who, '担当');
  assert.equal(ticket.d, '2026-11-30');
  ticket.v = 10;
  ticket.status = '完了';
  f.reload();
  assert.equal(f.store.read(9).versionId, 7);
  assert.equal(f.store.read(9).amount, 3000000);
  assert.equal(f.store.read(9).actual, null);
  assert.equal(f.store.pending(9)[0].id, 4);
  assert.throws(f.confirm, /未完了/);
  f.state().rows[0].status = '完了';
  f.confirm();
  f.reload();
  assert.equal(f.store.read(9).actual.amount, 3000000);
  assert.equal(f.store.read(9).actual.serviceMonth, '2026-11');
  assert.throws(f.confirm, /登録済み/);
});

test('invalid input, denied permission and persistence failure leave the payment and ticket unchanged', () => {
  const f = fixture();
  assert.throws(() => f.store.create('a', 7, { who: '担当', due: '2026-02-30' }), /期日/);
  f.deny();
  assert.throws(f.create, /権限/);
  const g = fixture();
  g.fail();
  assert.equal(g.create(), false);
  assert.equal(g.state().rows.length, 1);
  assert.equal(g.store.read(9), null);
});

test('removing a block releases the prerequisite and retains the related ticket link', () => {
  const f = fixture();
  f.create();
  assert.equal(f.store.pending(9).length, 1);
  f.state().blockRelations = [];
  assert.equal(f.store.pending(9).length, 0);
  assert.equal(f.store.read(9).references.inspection, 4);
});

test('an already linked ticket in a hidden project does not expose details or offer duplicate creation', () => {
  const f = fixture();
  assert.equal(f.store.canCreate('a'), true);
  f.create().p = 3;
  assert.equal(f.store.forCard('a'), null);
  assert.equal(f.store.canCreate('a'), false);
});
