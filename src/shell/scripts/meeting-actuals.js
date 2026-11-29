const meetingActuals = (() => {
  const label = '会議の参加実績';
  const marker = value => typeof value === 'string' ? value.trim() : '';
  const dateIsValid = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
  const validTime = (start, end) => Number.isInteger(start) && Number.isInteger(end) &&
    start >= 0 && end <= 1440 && start < end;
  const rejected = error => ({ ok: false, error });

  function prepare(input, people) {
    const { projectId, date, start, end } = input;
    const sourceId = marker(input.sourceId);
    const title = marker(input.title);
    const series = marker(input.series), occurrence = marker(input.occurrence);
    const participant = marker(input.participant);
    const mailbox = marker(input.mailbox) || participant;
    if (!sourceId || !title || !people.has(mailbox) || !dateIsValid(date) || !validTime(start, end) || !Number.isInteger(projectId)) return null;
    const resolved = !!(series && occurrence && people.has(participant));
    const sourceKey = JSON.stringify(['mail', mailbox, sourceId]);
    const key = resolved ? JSON.stringify(['meeting', series, occurrence, participant]) : sourceKey;
    return { key, sourceKey, sourceId, series, occurrence, participant, mailbox, title, projectId, date, start, end, resolved };
  }

  function createStore({ state, canViewProject, managedPeople, transact, normalize }) {
    const candidates = () => state().meetingCandidates ?? [];
    const decisions = () => state().meetingAttendance ?? {};
    const entryFor = candidate => state().entries.find(entry =>
      entry.uid === decisions()[candidate.key]?.uid && entry.user === candidate.participant && entry.kind === 'act');

    function importCandidates(input) {
      const people = new Set(state().people.map(person => person.name));
      const current = candidates();
      const next = new Map(current.map(candidate => [candidate.key, candidate]));
      for (const item of input) {
        const candidate = prepare(item, people);
        if (!candidate) continue;
        if (candidate.resolved) next.delete(candidate.sourceKey);
        else if ([...next.values()].some(previous => previous.resolved && previous.sourceKey === candidate.sourceKey)) continue;
        next.set(candidate.key, candidate);
      }
      const rows = [...next.values()];
      if (JSON.stringify(rows) === JSON.stringify(current)) return true;
      return transact('Outlookの会議候補を取り込む', () => {
        state().meetingCandidates = rows;
        return true;
      });
    }

    function list() {
      const allowed = new Set(managedPeople());
      return candidates().filter(candidate => allowed.has(candidate.resolved ? candidate.participant : candidate.mailbox) &&
        canViewProject(candidate.projectId)).map(candidate => {
        const decision = decisions()[candidate.key], entry = entryFor(candidate);
        const status = !candidate.resolved ? 'unresolved' : decision?.absent ? 'absent' : entry ? 'confirmed' : 'pending';
        const actual = entry ? { uid: entry.uid, date: entry.date, projectId: entry.p, start: entry.s, end: entry.e, hours: activityHours(entry) } : null;
        const viewActual = actual && (entry.scopeType === 'group' || canViewProject(actual.projectId));
        return { ...candidate, status, actual: viewActual ? actual : null,
          editable: status === 'pending' && candidate.participant === state().actor && candidate.date <= state().today };
      });
    }

    function confirm(key, input) {
      const current = state();
      const candidate = candidates().find(row => row.key === key);
      if (!candidate?.resolved || candidate.participant !== current.actor || !canViewProject(candidate.projectId)) {
        return rejected('この会議は確定できません');
      }
      if (decisions()[key]?.absent || entryFor(candidate)) return { ok: true };
      if (candidate.date > current.today) return rejected('開催日以降に参加実績を確定してください');
      const { absent, start, end } = input;
      if (!absent && (!validTime(start, end) || start % 15 || end % 15)) return rejected('開始・終了を15分刻みで入力してください');
      return transact(label + 'を確定', () => {
        let decision = { absent: true };
        if (!absent) {
          const uid = crypto.randomUUID();
          const entry = normalize({
            uid, kind: 'act', date: candidate.date, user: current.actor, p: candidate.projectId,
            scopeType: 'project', scopeId: String(candidate.projectId), cat: '打合せ・会議',
            t: candidate.title, granularity: 'time', s: start, e: end
          });
          current.entries = [...current.entries, entry];
          decision = { uid };
        }
        current.meetingAttendance = { ...decisions(), [key]: decision };
        return { ok: true };
      }) || rejected('ブラウザに保存できませんでした。空き容量を確認してください');
    }

    return { importCandidates, list, confirm };
  }

  return { createStore };
})();
