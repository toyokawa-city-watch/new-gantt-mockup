function createBudgetExecutionStore({ state, canEdit, privateLine, task, canEditProject, insertIssue, transact, trialActive = () => false }) {
  const live = () => state().reservationBudget;
  const trial = () => state().reservationTrials?.[state().actor];
  const nextId = () => 'E-' + crypto.randomUUID();
  const trialFields = ['pm', 'pa', 'memo'];
  const editableFields = ['name', 'vendor', 'pm', 'pa', 'am', 'aa', 'memo'];
  const confirmedFields = ['am', 'aa', 'memo'];
  const isCompleted = row => row.excluded || budgetReservations.execution(row,task).confirmed;
  const sourceKey = row => row.sourceId || (row.routineMonth && row.lineId + ':' + row.routineMonth);
  const projectFields = row => Object.fromEntries((row.sourceFields ?? trialFields)
    .filter(field=>Object.hasOwn(row,field)).map(field=>[field,row[field]]));

  function changesFor(executions) {
    const baseline = new Map(live().executions.map(row => [row.id,row]));
    const additions = [], edits = {};
    for (const row of executions) {
      const base = baseline.get(row.id);
      if (!base) additions.push(row);
      else if (!isCompleted(base)) {
        const fields = trialFields.filter(field => (base[field] ?? null) !== (row[field] ?? null));
        if (fields.length) edits[row.id] = Object.fromEntries(fields.map(field => [field,row[field]]));
      }
    }
    return { additions, edits };
  }

  function trialChanges() {
    const saved = trial();
    if (!saved) return { additions:[], edits:{}, history:[] };
    if (!saved.executions) return saved;
    const known = new Set(live().executions.map(row=>row.id));
    const additions = saved.executions.filter(row=>!known.has(row.id) && row.taskId == null && !row.adjustment);
    const patches = {};
    for (const entry of saved.history ?? []) {
      if (known.has(entry.id) && trialFields.includes(entry.field)) (patches[entry.id] ??= {})[entry.field] = entry.after;
    }
    for (const row of saved.executions) {
      const base = live().executions.find(entry=>entry.id===row.id);
      if (base && !isCompleted(base) && (row.memo ?? '') !== (base.memo ?? '')) (patches[row.id] ??= {}).memo=row.memo ?? '';
    }
    return { additions, edits:patches, history:saved.history ?? [] };
  }

  function data(mode) {
    const source = live();
    if (mode !== 'trial') return source;
    const { additions, edits, history } = trialChanges();
    const byOrigin = new Map(additions.filter(sourceKey).map(row=>[sourceKey(row),row]));
    const byId = new Map(additions.map(row=>[row.id,row]));
    const materialized = new Set(source.executions.filter(row=>!row.excluded).map(sourceKey).filter(Boolean));
    const executions = source.executions.map(row => {
      const inferred = byOrigin.get(sourceKey(row));
      return isCompleted(row) ? { ...row } : {
        ...row, ...(inferred && projectFields(inferred)), ...edits[row.id],
      };
    });
    const timeline = history.map(entry=>{
      const addition = byId.get(entry.id);
      return addition && !entry.sourceId ? {...entry,sourceId:sourceKey(addition),lineId:addition.lineId} : {...entry};
    });
    return { ...source, executions:[...executions,...structuredClone(additions.filter(row=>!materialized.has(sourceKey(row))))],
      history:timeline };
  }

  function context(source, lineId) {
    const line = source.lines.find(record => record.id === lineId);
    if (!line || privateLine(line, source)) return null;
    const card = source.cards.find(record => record.id === line.cardId);
    return card && canEdit(card.dept) ? { line, card } : null;
  }

  function commit(mode, label, change) {
    if (!['live', 'trial'].includes(mode) || !canEdit()) throw new Error('執行を編集する権限がありません');
    const result = transact(label, () => {
      const source = data(mode);
      const changed = change(source);
      budgetReservations.report(source, { task });
      if (mode === 'trial') {
        const trials = state().reservationTrials ??= {};
        const previous = trialChanges();
        const next = changesFor(source.executions);
        for (const row of live().executions) {
          if (!isCompleted(row)) continue;
          const inferred = sourceKey(row) && previous.additions.find(candidate=>sourceKey(candidate)===sourceKey(row));
          if (inferred || previous.edits[row.id]) next.edits[row.id] = {
            ...(inferred && projectFields(inferred)), ...previous.edits[row.id],
          };
        }
        trials[state().actor] = { ...next, history:source.history };
      }
      return changed;
    });
    if (!result) throw new Error('執行を保存できませんでした');
    return result;
  }

  function savedOrInferred(source, id) {
    const entry = source.executions.find(row => row.id === id);
    return entry ?? budgetReservations.report(source, { task }).executions.find(row => row.id === id && row.inferred);
  }

  function editableRow(source, id) {
    const row = savedOrInferred(source, id);
    const info = context(source, row?.lineId);
    if (!info || row.excluded) {
      throw new Error('この執行を編集できません');
    }
    return { row, ...info, execution:budgetReservations.execution(row, task, info.card.year) };
  }

  function persist(source, row, fields) {
    const existing = source.executions.find(record => record.id === row.id);
    const initial = { id:nextId(), lineId:row.lineId, name:row.name, vendor:row.vendor, pm:row.pm, pa:row.pa,
      routineMonth:row.pm, sourceId:row.id };
    return budgetReservations.put(source, 'executions', { ...(existing ? { id:row.id } : initial), ...fields });
  }

  function change(id, field, raw, mode) {
    if (!(mode === 'trial' ? trialFields : editableFields).includes(field)) throw new Error('変更できない項目です');
    return commit(mode, '執行の編集', source => {
      const { row, execution, card } = editableRow(source, id);
      if (execution.confirmed && (mode !== 'live' || budgetReservations.isLocked(source, execution) ||
          row.adjustment === 'red' || (row.adjustment === 'black' && field === 'am') ||
          !confirmedFields.includes(field))) throw new Error('この執行を編集できません');
      const value = field === 'pa' || field === 'aa' ? budgetExecutionInput.yen(raw) : String(raw ?? '').trim();
      if (field === 'am' && (value || execution.confirmed)) budgetReservations.checkOpenMonth(source, value, card.year);
      if (field === 'aa' && execution.confirmed && value == null) throw new Error('執行額を入力してください');
      if (field === 'am' && row.taskId == null && !execution.confirmed) throw new Error('先に執行タスクを設定してください');
      const next = { ...row, [field]:value };
      if (mode === 'live') budgetExecutionInput.enforceChange(source, row, next);
      const fields = field === 'am' ? { am:value, amExplicit:Boolean(value), frozenMonth:false } : { [field]:value };
      if (mode === 'trial' && (row.inferred || row.sourceFields)) fields.sourceFields = [...new Set([...(row.sourceFields ?? []),field])];
      const result = persist(source, row, fields);
      if (['pa','pm','am','aa','memo'].includes(field)) budgetReservations.recordHistory(source, state().actor, {
        id:result.id, field, before:row[field] ?? null, after:result[field] ?? null,
        sourceId:sourceKey(result),lineId:result.lineId,
      });
      return result.id;
    });
  }

  function add(lineId, mode) {
    return commit(mode, '執行の追加', source => {
      const info = context(source, lineId);
      if (!info) throw new Error('登録できる予算明細を選択してください');
      return budgetReservations.put(source, 'executions', {
        id:nextId(), lineId, name:info.line.name + ' の執行予定', vendor:info.line.vendor ?? '',
        pm:'', pa:null, aa:null, taskId:null, memo:'',
      }).id;
    });
  }

  function importRows(input, mode, lineIds) {
    const source = data(mode);
    const parsed = budgetExecutionInput.parse(input, lineId =>
      (!lineIds || lineIds.has(lineId)) ? context(source, lineId)?.card : null);
    if (!parsed.records.length) return { count:0, errors:parsed.errors };
    return commit(mode, '執行の一括登録', target => {
      for (const row of parsed.records) {
        budgetReservations.put(target, 'executions', { ...row, id:nextId(), aa:null, taskId:null });
      }
      return { count:parsed.records.length, errors:parsed.errors };
    });
  }

  function validDate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) return false;
    const value = new Date(date + 'T00:00:00Z');
    return !Number.isNaN(value.getTime()) && value.toISOString().slice(0, 10) === date;
  }

  function bundle(ids, fields, mode) {
    if (mode !== 'live' || trialActive()) throw new Error('タスク作成は本登録で実行してください');
    const selection = [...new Set(ids)];
    if (!selection.length) throw new Error('執行を選択してください');
    return commit(mode, '執行タスクの作成・ひも付け', source => {
      const entries = selection.map(id => editableRow(source, id));
      if (entries.some(entry => entry.execution.confirmed)) throw new Error('未確定の執行を選択してください');
      const rows = entries.map(entry => entry.row);
      budgetExecutionInput.enforceGroup(rows);
      const projects = new Set(entries.map(entry => entry.line.projectId));
      const current = state();
      const actor = current.people.find(person => person.name === current.actor);
      const candidate = projects.size === 1 && current.projects.find(project => project.id === projects.values().next().value);
      const routine = current.projects.filter(project => project.parent && project.dept === actor.dept && canEditProject(project.id));
      const project = candidate || routine.find(project => /月次|定例|定常|日常/.test(project.name)) || routine[0];
      if (!project || !canEditProject(project.id)) throw new Error('作成できる所属部署のプロジェクトがありません');
      const units = new Set(entries.map(entry => entry.line.versionId ?? null));
      const v = units.size === 1 && candidate ? units.values().next().value : null;
      const subject = String(fields.name ?? '').trim() || (rows.length === 1 ? rows[0].name + 'の確認' : '');
      const who = fields.who || actor.name;
      const assignee = current.people.find(person => person.name === who);
      const due = fields.due || (rows.length === 1 && (rows[0].pm ? rows[0].pm + '-25' : current.today));
      if (!subject || !assignee || !validDate(due)) throw new Error('タスク名・担当者・期日を入力してください');
      if (project.public !== true && !project.members?.includes(who) && !project.managers?.includes(who) &&
          (project.public === false || project.dept !== assignee.dept)) throw new Error('登録先を閲覧できる担当者を選択してください');
      const issue = insertIssue({ p:project.id, v, subject, who, d:due, status:'進行中', tracker:'施工・検査' });
      if (!issue) throw new Error('執行タスクを作成できませんでした');
      for (const row of rows) persist(source, row, { taskId:issue.id });
      return issue.id;
    });
  }

  function correct(id, reason, mode) {
    if (mode !== 'live' || trialActive()) throw new Error('赤黒訂正は本登録で実行してください');
    const memo = String(reason ?? '').trim();
    if (!memo) throw new Error('訂正理由を入力してください');
    return commit(mode, '執行の赤黒訂正', source => {
      const { row, execution, card } = editableRow(source, id);
      if (!budgetReservations.isLocked(source, execution) || row.adjustment || row.aa == null) {
        throw new Error('月次締済みの執行を選択してください');
      }
      if (source.executions.some(entry => entry.correctionOf === id)) throw new Error('起票済みの赤黒訂正を確認してください');
      const months = budgetReservations.months(card.year);
      const currentMonth = state().today.slice(0,7);
      const am = months.includes(currentMonth) && currentMonth > source.closedUntil
        ? currentMonth : months.find(month => month > source.closedUntil);
      budgetReservations.checkOpenMonth(source, am, card.year);
      const pair = [['red','赤',-1], ['black','黒',1]].map(([adjustment, label, sign]) =>
        budgetReservations.put(source, 'executions', {
          id:nextId(), lineId:row.lineId, vendor:row.vendor, name:'【' + label + '】' + row.name,
          am, pm:am, aa:row.aa * sign, pa:row.aa * sign, memo, adjustment, correctionOf:id,
          matched:row.matched,
        }).id);
      budgetReservations.recordHistory(source, state().actor, { id, field:'赤黒訂正', before:null, after:memo });
      return pair;
    });
  }

  return { data, change, add, importRows, bundle, correct };
}
