// The caller supplies the displayed entry and edit permission. The view does
// not need to know whether entries came from mock storage or a Redmine API.
function renderPlanningCard({id, title, hours, actual, editable, project, status, blockReason}, escape) {
  return `<button type="button" draggable="${editable}" class="v59-chip ${actual ? 'actual' : ''}"
    data-v59-entry="${escape(id)}" title="${escape(title)}・${escape(hours)}h／ダブルクリックで編集${blockReason?'／'+escape(blockReason):''}">
    <span data-lab-title>${blockReason?'<span aria-label="'+escape(blockReason)+'">🔒</span> ':''}${escape(title)}</span><b data-lab-detail="card-time">${escape(hours)}h</b>
    ${project?`<span class="lab-card-meta" data-lab-detail="card-project">${escape(project)}</span>`:''}
    ${status?`<span class="lab-card-meta" data-lab-detail="card-status">${escape(status)}</span>`:''}</button>`;
}

function measurePlanningHeaders(calendar, week, scroller) {
  if (!calendar || !week || !scroller.clientWidth) return;
  calendar.style.setProperty('--v70-week-height', week.offsetHeight + 'px');
  calendar.style.setProperty('--v60-day-height', 'auto');
  const buckets = calendar.querySelectorAll('.v59-day > [data-v59-drop]');
  const height = Math.max(62, ...Array.from(buckets, bucket => bucket.scrollHeight + 1));
  calendar.style.setProperty('--v60-day-height', height + 'px');
}

function planningDropTime({y, top, minutes, start, end, step, pixelsPerMinute, snap}) {
  const from = snap(start + (y - top) / pixelsPerMinute, Math.max(start, end - step));
  return {start:from, end:Math.min(end, from + minutes)};
}

function calendarRoutineTime(entries, { date, today, now, minutes, open = 510, close = 1200, step = 15 }) {
  const blocks = entries.filter(entry => entry.date === date && entry.s != null && entry.e > entry.s);
  const lastActual = Math.max(0, ...blocks.filter(entry => entry.kind === 'act').map(entry => entry.e));
  const anchor = date === today ? now : lastActual;
  const first = anchor >= open && anchor < close ? Math.ceil(anchor / step) * step : open;
  for (let start = first; start + minutes <= close; start += step) {
    const end = start + minutes;
    if (blocks.every(entry => entry.e <= start || entry.s >= end)) return { start, end };
  }
  return null;
}

function calendarCardSlots(items) {
  const sorted = items.toSorted((left, right) => left.entry.s - right.entry.s || right.entry.e - left.entry.e);
  const result = [];
  let local = [];
  let laneEnds = [];
  let end = 0;
  function finishGroup() {
    for (const item of local) result.push({ ...item, width: laneEnds.length });
    local = [];
    laneEnds = [];
  }
  for (const item of sorted) {
    if (item.entry.s >= end) finishGroup();
    const available = laneEnds.findIndex(laneEnd => laneEnd <= item.entry.s);
    const lane = available < 0 ? laneEnds.length : available;
    local.push({ ...item, lane });
    laneEnds[lane] = item.entry.e;
    end = Math.max(end, item.entry.e);
  }
  finishGroup();
  return result;
}
