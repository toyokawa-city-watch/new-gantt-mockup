import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/calendar/scripts/planning-cards.js', import.meta.url), 'utf8');
const { calendarRoutineTime, calendarCardSlots } = runInNewContext(source + '\n;({ calendarRoutineTime, calendarCardSlots })');
const plain = value => JSON.parse(JSON.stringify(value));

test('routine uses a free slot at or after the next quarter-hour and respects both record kinds', () => {
  const date = '2026-11-17';
  const records = [
    { date, kind: 'plan', s: 660, e: 705 },
    { date, kind: 'act', s: 615, e: 645 },
    { date, kind: 'plan', s: null, e: null },
    { date: '2026-11-16', kind: 'act', s: 510, e: 555 },
  ];
  assert.deepEqual(plain(calendarRoutineTime(records, { date, today: date, now: 640, minutes: 30 })), { start: 705, end: 735 });
  assert.deepEqual(plain(calendarRoutineTime(records, { date: '2026-11-16', today: date, now: 640, minutes: 30 })), { start: 555, end: 585 });
  assert.deepEqual(plain(calendarRoutineTime(records, { date: '2026-11-23', today: date, now: 640, minutes: 60 })), { start: 510, end: 570 });
  assert.equal(calendarRoutineTime([{ date, kind: 'plan', s: 645, e: 1200 }], { date, today: date, now: 640, minutes: 30 }), null);
});

test('overlapping calendar types receive distinct positions and do not narrow later cards', () => {
  const items = [
    { id: 'outlook', entry: { s: 540, e: 630 } },
    { id: 'actual', entry: { s: 555, e: 600 } },
    { id: 'plan', entry: { s: 600, e: 615 } },
    { id: 'later', entry: { s: 630, e: 690 } },
  ];
  const slots = calendarCardSlots(items);
  assert.deepEqual(plain(slots.map(({ id, lane, width }) => [id, lane, width])),
    [['outlook', 0, 2], ['actual', 1, 2], ['plan', 1, 2], ['later', 0, 1]]);
});
