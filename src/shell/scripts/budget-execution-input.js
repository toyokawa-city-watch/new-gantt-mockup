const budgetExecutionInput = (() => {
  const yen = value => {
    const text = String(value ?? '').trim();
    if (!text) return null;
    if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,4})?$/.test(text)) throw new Error('予定額は万円単位の数値で入力してください');
    const normalized = text.replace(/,/g, '');
    const [whole, fraction = ''] = normalized.replace(/^-/, '').split('.');
    const amount = Number(whole) * 10000 + Number(fraction.padEnd(4, '0'));
    return budgetReservations.money(normalized.startsWith('-') ? -amount : amount, { signed: true });
  };

  const separated = input => {
    const delimiter = input.match(/[,\t]/)?.[0] ?? ',';
    const rows = [];
    let columns = [], field = '', quoted = false, afterQuote = false;
    for (let index = 0; index <= input.length; index += 1) {
      const char = input[index] ?? '\n';
      if (quoted) {
        if (char !== '"') field += char;
        else if (input[index + 1] === '"') { field += '"'; index += 1; }
        else { quoted = false; afterQuote = true; }
        continue;
      }
      if (char === delimiter || char === '\n') {
        columns.push(field);
        field = '';
        afterQuote = false;
        if (char === '\n') { rows.push(columns); columns = []; }
        continue;
      }
      if (char === '"' && !field && !afterQuote) { quoted = true; continue; }
      if (char === '"' || afterQuote) throw new Error('引用符の後に区切り文字が必要です');
      field += char;
    }
    if (quoted) throw new Error('閉じていない引用符があります');
    return rows;
  };

  function parse(input, lineFor) {
    const rows = separated(input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'));
    const records = [], errors = [];
    rows.forEach((columns, index) => {
      if (columns.every(value => !value.trim()) || (index === 0 && columns[0].trim() === '予算明細ID')) return;
      const [lineId, name, vendor = '', pm = '', pa = '', memo = ''] = columns.map(value => value.trim());
      try {
        if (columns.length < 2 || columns.length > 6) throw new Error('列数が合いません');
        const card = lineFor(lineId);
        if (!card) throw new Error('予算明細IDを選択できません');
        if (!name) throw new Error('執行明細名を入力してください');
        if (pm && !budgetReservations.months(card.year).includes(pm)) throw new Error('予定年月が会計年度の範囲外です');
        records.push({ lineId, name, vendor, pm, pa: yen(pa), memo });
      } catch (error) {
        errors.push((index + 1) + '行目 ' + error.message);
      }
    });
    return { records, errors };
  }

  function enforceGroup(rows, message = '異なる予定年月の執行は1つの執行タスクへまとめられません。同じ月の執行だけを選択してください') {
    const month = rows[0]?.pm || '';
    if (rows.length > 1 && (!month || rows.some(row => row.pm !== month))) {
      throw new Error(message);
    }
  }

  function enforceChange(data, row, next) {
    if (row?.taskId == null || row.pm === next.pm) return;
    const mates = data.executions.filter(other => other.id !== row.id && other.taskId === row.taskId);
    enforceGroup([next, ...mates], '同じ執行タスクに別の月の明細があるため、この行の予定年月は変更できません');
  }

  return { parse, enforceGroup, enforceChange, yen };
})();
