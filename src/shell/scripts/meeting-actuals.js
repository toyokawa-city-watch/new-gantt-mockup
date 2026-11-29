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

  function linkedEntries(entries, uid) {
    if (!uid) return [];
    const bySource = new Map(), original = entries.find(entry => entry.uid === uid);
    for (const entry of entries) {
      if (!entry.sourceUid) continue;
      if (!bySource.has(entry.sourceUid)) bySource.set(entry.sourceUid, []);
      bySource.get(entry.sourceUid).push(entry);
    }
    const visited = new Set([uid]), matches = original ? [original] : [];
    for (const id of visited) {
      for (const entry of bySource.get(id) ?? []) {
        if (!entry.uid || visited.has(entry.uid)) continue;
        visited.add(entry.uid);
        matches.push(entry);
      }
    }
    return matches;
  }

  function createStore({ state, canViewProject, managedPeople, transact, normalize }) {
    const candidates = () => state().meetingCandidates ?? [];
    const decisions = () => state().meetingAttendance ?? {};
    function entryFor(candidate) {
      const uid = decisions()[candidate.key]?.uid;
      if (!uid) return undefined;
      const entries = linkedEntries(state().entries.filter(entry => entry.user === candidate.participant), uid);
      return entries.find(entry => entry.kind === 'act') ?? entries[0];
    }
    const canSaveEntries = entries => Object.values(decisions()).every(({ uid }) =>
      linkedEntries(entries, uid).filter(entry => entry.kind === 'act').length <= 1);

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
        const status = !candidate.resolved ? 'unresolved' : decision?.absent ? 'absent' : !entry ? 'pending'
          : entry.kind === 'act' ? 'confirmed' : 'scheduled';
        const entryVisible = entry && (entry.scopeType === 'group' || canViewProject(entry.p));
        const actual = status === 'confirmed' && entryVisible ? {
          uid: entry.uid, date: entry.date, projectId: entry.p, start: entry.s, end: entry.e, hours: activityHours(entry)
        } : null;
        return { ...candidate, status, actual, entryUid: entryVisible ? entry.uid : null,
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
      if (!absent && candidate.date === current.today && end > ACTIVITY_DEMO_NOW) return rejected('現在より前の参加時間を入力してください');
      return transact(label + 'を確定', () => {
        let decision = { absent: true };
        if (!absent) {
          const uid = decisions()[key]?.uid ?? crypto.randomUUID();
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

    return { importCandidates, list, confirm, canSaveEntries };
  }

  return { createStore };
})();
