const paymentAllocation = (() => {
  function yen(value) {
    const input = String(value ?? '').trim();
    const amount = Number(input);
    if (!/^\d+$/.test(input) || !Number.isSafeInteger(amount)) throw new Error('金額を0以上の円整数で入力してください');
    return amount;
  }

  function total(values) {
    const amount = values.reduce((sum, value) => sum + value, 0);
    if (!Number.isSafeInteger(amount)) throw new Error('合計が入力可能な金額の上限を超えています');
    return amount;
  }

  function day(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return false;
    const parsed = new Date(value + 'T00:00:00Z');
    return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value;
  }

  function preparePlan(input, previous, cards, origin, allowed) {
    if (!Array.isArray(input) || !input.length) throw new Error('支払回を追加してください');
    const ids = new Set();
    const used = new Map();
    const savedAmounts = new Map();
    for (const stage of previous) {
      for (const line of stage.lines) savedAmounts.set(line.cardId, total([savedAmounts.get(line.cardId) ?? 0, line.amount]));
    }
    const result = input.map(fields => {
      const id = fields.id;
      const name = String(fields.name ?? '').trim();
      if (!/^[\w-]{1,80}$/.test(id ?? '') || ids.has(id) || !name || name.length > 100) throw new Error('支払回の名称と識別子を確認してください');
      ids.add(id);
      const amount = yen(fields.amount);
      if (!amount || !day(fields.paidOn) || !day(fields.serviceMonth + '-01')) throw new Error('支払総額・役務月・支払予定日を入力してください');
      const old = previous.find(stage => stage.id === id);
      const chosen = new Set();
      const lines = fields.lines.map(raw => {
        const card = cards.find(item => item.id === raw.cardId);
        if (!card || !allowed(card)) throw new Error('カードを配分する権限を確認してください');
        if (chosen.has(card.id)) throw new Error('1回の支払では同じカードを1行にまとめてください');
        chosen.add(card.id);
        const amount = yen(raw.amount);
        if (!amount) throw new Error('配分の金額を入力してください');
        const held = old?.lines.find(line => line.cardId === card.id);
        used.set(card.id, total([used.get(card.id) ?? 0, amount]));
        const { projectId, versionId, name } = held ?? card;
        return { id: id + ':' + card.id, cardId: card.id, projectId, versionId, name, amount };
      });
      const assigned = total(lines.map(line => line.amount));
      if (assigned > amount) throw new Error('明細の合計が支払総額を超えています');
      const stage = {
        id, name, amount, serviceMonth: fields.serviceMonth, paidOn: fields.paidOn,
        lines, unallocated: amount - assigned, events: old?.events ?? []
      };
      if (old?.events.length && JSON.stringify(stage) !== JSON.stringify(old)) throw new Error('確定履歴がある支払回は実績の訂正・返金・取消を使用してください');
      return stage;
    });
    if (previous.some(stage => stage.events.length && !ids.has(stage.id))) throw new Error('確定履歴がある支払回は削除できません');
    if (!used.has(origin)) throw new Error('元の予算カードを明細に含めてください');
    for (const [id, amount] of used) {
      const limit = Math.max(cards.find(card => card.id === id).amount ?? 0, savedAmounts.get(id) ?? 0);
      if (amount > limit) throw new Error('カードへの配分合計が直接見込額または保存済み配分を超えています');
    }
    total(result.map(stage => stage.amount));
    return result;
  }

  function balance(stage) {
    let amounts = stage.lines.map(() => 0);
    let active = null;
    let movements = [];
    for (const event of stage.events) {
      if (event.kind === 'cancel') {
        amounts = stage.lines.map(() => 0);
        active = null;
        movements = [];
      } else if (event.kind === 'refund') {
        amounts = amounts.map((amount, index) => amount - event.amounts[index]);
        movements.push({ ...event, amount: -total(event.amounts) });
      } else {
        const refunds = event.kind === 'correct' ? movements.slice(1) : [];
        amounts = event.amounts.map((amount, index) =>
          amount - total(refunds.map(refund => refund.amounts[index])));
        active = event;
        movements = [{ ...event, amount: total([...event.amounts, stage.unallocated]) }, ...refunds];
      }
    }
    return { amounts, active, movements };
  }

  function applyEvent(stage, input, actor) {
    const { kind, operationId } = input;
    if (!['confirm', 'correct', 'cancel', 'refund'].includes(kind) || !/^[\w-]{1,80}$/.test(operationId ?? '')) throw new Error('操作IDを確認してください');
    const reason = String(input.reason ?? '').trim();
    if (kind !== 'confirm' && (!reason || reason.length > 300)) throw new Error('変更理由を300文字以内で入力してください');
    const dates = kind === 'cancel' ? {} : { inspectedOn: input.inspectedOn, serviceMonth: input.serviceMonth, paidOn: input.paidOn };
    if (kind !== 'cancel' && (!day(dates.inspectedOn) || !day(dates.serviceMonth + '-01') || !day(dates.paidOn))) {
      throw new Error('検収日・役務月・支払日を正しく入力してください');
    }
    const amounts = kind === 'confirm' ? stage.lines.map(line => line.amount) : kind === 'cancel' ? [] : input.amounts?.map(yen);
    if (!amounts || (kind !== 'cancel' && amounts.length !== stage.lines.length)) throw new Error('全明細の金額を入力してください');
    const event = { kind, operationId, reason, ...dates, amounts, by: actor };
    const recorded = stage.events.find(item => item.operationId === operationId);
    if (recorded) {
      const { sourceId, ...previous } = recorded;
      if (JSON.stringify(previous) !== JSON.stringify(event)) throw new Error('同じ操作IDが異なる操作に使われています');
      return stage;
    }
    const current = balance(stage);
    if (kind === 'confirm' ? current.active : !current.active) throw new Error('支払回の実績状態が変わりました');
    if (kind === 'correct' && amounts.some((amount, index) =>
      amount > stage.lines[index].amount || amount < current.active.amounts[index] - current.amounts[index]
    )) throw new Error('訂正額は返金済みの額以上、配分予定額以下で入力してください');
    if (kind === 'refund' && (!total(amounts) || amounts.some((amount, index) => amount > current.amounts[index]))) {
      throw new Error('返金額を明細の純額の範囲で入力してください');
    }
    return { ...stage, events: [...stage.events, { ...event, sourceId: current.active?.operationId ?? null }] };
  }

  function rollup(stages, { basis = 'service', month = '' } = {}) {
    const matches = item => !month || month === (basis === 'payment' ? item.paidOn.slice(0, 7) : item.serviceMonth);
    let actual = 0, remaining = 0, unallocated = 0;
    for (const stage of stages) {
      const { active, movements } = balance(stage);
      actual += total(movements.filter(matches).map(movement => movement.amount));
      if (!active && matches(stage)) remaining += stage.amount;
      if (matches(active ?? stage)) unallocated += stage.unallocated;
    }
    return { actual, remaining, landing: total([actual, remaining]), unallocated };
  }

  function reconcile(stage, uses, references = []) {
    const { active, amounts } = balance(stage);
    if (!active) throw new Error('確定実績のある支払回を選択してください');
    const payment = total([...amounts, stage.unallocated]);
    const sources = new Map(stage.lines.map((line, index) => [
      line.id, { ...line, actual: amounts[index], assigned: 0, unassigned: amounts[index] }
    ]));
    const byUse = new Map();
    const totals = { asset: 0, expense: 0 };
    for (const use of uses) {
      if (typeof use.id !== 'string' || !use.id.trim() || byUse.has(use.id)) throw new Error('用途IDを確認してください');
      if (use.kind !== 'asset' && use.kind !== 'expense') throw new Error('用途は資産または経費を指定してください');
      const source = sources.get(use.allocationId);
      if (!source) throw new Error('配賦元の明細が見つかりません');
      const amount = yen(use.amount);
      if (!amount || amount > source.unassigned) throw new Error('元明細の未配賦額の範囲で配賦してください');
      source.assigned += amount;
      source.unassigned -= amount;
      totals[use.kind] += amount;
      byUse.set(use.id, use.allocationId);
    }
    const resolved = new Map();
    for (const { id, useId } of references) {
      if (typeof id !== 'string' || !id.trim() || resolved.has(id) || !byUse.has(useId)) throw new Error('参照IDと対応する用途を確認してください');
      resolved.set(id, { useId, allocationId: byUse.get(useId) });
    }
    const assigned = total([totals.asset, totals.expense]);
    return {
      payment, ...totals, assigned, unassigned: payment - assigned,
      sources: Object.fromEntries(sources), references: Object.fromEntries(resolved)
    };
  }

  return { preparePlan, balance, applyEvent, rollup, reconcile };
})();
