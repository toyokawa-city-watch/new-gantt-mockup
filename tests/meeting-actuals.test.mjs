import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = name => readFileSync(new URL('../src/shell/scripts/' + name + '.js', import.meta.url), 'utf8');
const { meetings, costs } = runInNewContext(
  ['activity-model', 'activity-reconciliation', 'activity-cost', 'meeting-actuals'].map(script).join('\n') +
    '\n({ meetings: meetingActuals, costs: activityCost })', { structuredClone, crypto }
);
const event = { series: 'series', occurrence: 'first', projectId: 1, title: '定例', date: '2026-11-10', start: 540, end: 600 };
const invite = (participant, suffix = participant, fields = {}) => ({ ...event, sourceId: 'mail-' + suffix, participant, ...fields });

function setup() {
  let state = {
    actor: 'manager', today: '2026-11-17', rows: [], entries: [], activityModel: { catalog: [] },
    people: [{ name: 'manager' }, { name: 'late' }, { name: 'absent' }, { name: 'third' }]
  };
  let disk = true;
  const meeting = meetings.createStore({
    state: () => state, canViewProject: id => id === 1, managedPeople: () => state.actor === 'manager' ? ['manager', 'late', 'absent'] : [state.actor],
    transact: (_label, change) => {
      if (!disk) return false;
      return change();
    },
    normalize: entry => entry
  });
  return { get state() { return state; }, meeting, reload() { state = JSON.parse(JSON.stringify(state)); }, fail() { disk = false; } };
}

test('3 invitations produce 1.5 actual hours and 6,000 yen across repeated imports and a reload', () => {
  const fixture = setup(), { meeting } = fixture;
  const input = [invite('manager'), invite('late'), invite('absent')];
  assert.equal(meeting.importCandidates(input), true);
  const rows = meeting.list();
  assert.equal(rows.length, 3);
  const key = participant => rows.find(row => row.participant === participant).key;
  assert.equal(meeting.confirm(key('late'), { start: 570, end: 600 }).ok, false);
  assert.equal(meeting.confirm(key('manager'), { start: 540, end: 600 }).ok, true);
  fixture.state.actor = 'late';
  assert.equal(meeting.list().length, 1);
  assert.equal(meeting.confirm(key('late'), { start: 570, end: 600 }).ok, true);
  fixture.state.actor = 'absent';
  assert.equal(meeting.confirm(key('absent'), { absent: true }).ok, true);
  fixture.reload();
  fixture.state.actor = 'manager';
  assert.equal(meeting.importCandidates([
    ...input.map(row => ({ ...row, sourceId: row.sourceId + '-repeat', start: 555, end: 615 })),
    invite('manager', 'next', { occurrence: 'next', date: '2026-11-17' })
  ]), true);
  assert.equal(meeting.list().length, 4);
  assert.equal(meeting.list().find(row => row.key === key('manager')).start, 555);
  assert.equal(meeting.list().find(row => row.key === key('manager')).actual.start, 540);
  assert.equal(meeting.list().find(row => row.key === key('absent')).status, 'absent');
  assert.equal(meeting.confirm(key('manager'), { start: 555, end: 615 }).ok, true);
  const cost = costs.createStore({
    state: () => fixture.state, managedPeople: () => ['manager', 'late', 'absent'], canViewProject: id => id === 1
  });
  const { details, totals } = cost.read({ type: 'live' }, { projectId: 1 });
  assert.equal(details.length, 2);
  assert.equal(totals.act.hours, 1.5);
  assert.equal(totals.act.yen, 6000);
});

test('identical titles and times without occurrence IDs remain separate unresolved candidates', () => {
  const { meeting } = setup();
  const first = invite('manager', 'a', { occurrence: '' });
  const second = invite('manager', 'b', { occurrence: '' });
  assert.equal(meeting.importCandidates([first, second, first]), true);
  assert.equal(meeting.list().length, 2);
  for (const row of meeting.list()) {
    assert.equal(row.status, 'unresolved');
    assert.equal(meeting.confirm(row.key, { start: 540, end: 600 }).ok, false);
  }
  assert.equal(meeting.importCandidates([{ ...first, occurrence: 'verified' }, second]), true);
  assert.deepEqual(Array.from(meeting.list(), row => row.status).sort(), ['pending', 'unresolved']);
});

test('rejects future, hidden and invalid confirmations and leaves existing state on failed saves', () => {
  const fixture = setup(), { meeting } = fixture;
  meeting.importCandidates([invite('manager'), invite('manager', 'future', { occurrence: 'future', date: '2026-11-18' }),
    invite('manager', 'hidden', { occurrence: 'hidden', projectId: 2 }), invite('third')]);
  assert.equal(meeting.list().length, 2);
  const byOccurrence = id => meeting.list().find(row => row.occurrence === id).key;
  assert.equal(meeting.confirm(byOccurrence('future'), { absent: true }).ok, false);
  assert.equal(meeting.confirm(byOccurrence('first'), { start: 540, end: 530 }).ok, false);
  fixture.fail();
  assert.equal(meeting.confirm(byOccurrence('first'), { start: 540, end: 630 }).ok, false);
  assert.equal(fixture.state.entries.length, 0);
  assert.equal(meeting.importCandidates([invite('manager', 'duplicate', { start: 555 })]), false);
  assert.equal(meeting.list().find(row => row.occurrence === 'first').start, 540);
});

test('uses the calendar time boundary and preserves a single actual when an entry changes kind', () => {
  const fixture = setup(), { meeting } = fixture;
  meeting.importCandidates([invite('manager', 'today', { date: fixture.state.today })]);
  const [row] = meeting.list();
  assert.equal(meeting.confirm(row.key, { start: 540, end: 660 }).ok, false);
  assert.equal(meeting.confirm(row.key, { start: 540, end: 630 }).ok, true);
  const [entry] = fixture.state.entries;
  entry.kind = 'plan';
  assert.equal(meeting.list()[0].status, 'scheduled');
  assert.equal(meeting.confirm(row.key, { start: 540, end: 630 }).ok, true);
  assert.equal(fixture.state.entries.length, 1);
  const copy = { ...entry, uid: 'copy', sourceUid: entry.uid, kind: 'act' };
  assert.equal(meeting.canSaveEntries([entry, copy]), true);
  assert.equal(meeting.canSaveEntries([{ ...entry, kind: 'act' }, copy]), false);
  fixture.state.entries.push(copy);
  assert.equal(meeting.list()[0].actual.uid, 'copy');
});
