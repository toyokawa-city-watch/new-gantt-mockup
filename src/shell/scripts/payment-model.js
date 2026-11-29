const paymentModel = (() => {
  const stages = [
    ['quote', '見積'], ['order', '発注'], ['delivery', '納品'], ['inspection', '検収']
  ];

  function date(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return false;
    const day = new Date(value + 'T00:00:00Z');
    return Number.isFinite(+day) && day.toISOString().slice(0, 10) === value;
  }

  function createStore({ state, canView, canManage, transact, insertIssue, activityForLink }) {
    const row = id => state().rows.find(item => item.id === Number(id));
    const records = () => state().payments ?? [];
    const card = id => state().budgetCards?.find(item => item.id === id);
    const forCard = id => records().find(item => item.cardId === id ||
      item.allocations?.some(stage => stage.lines.some(line => line.cardId === id)));
    const visible = item => !!item && canView(item.p);
    const get = id => {
      if (!visible(row(id))) return null;
      const payment = records().find(item => item.issueId === Number(id));
      return payment && canView(payment.projectId) ? payment : null;
    };
    const writable = id => {
      const payment = get(id);
      return !!payment && canManage(payment.projectId) && canView(row(id).p);
    };
    const pendingRows = id => {
      if (!get(id)) return [];
      return blockingRelations.blockers(state().rows, state().blockRelations, Number(id));
    };

    function create(cardId, versionId, fields) {
      const source = card(cardId);
      if (!source || source.versionId !== versionId || !canManage(source.projectId)) throw new Error('予算カードと操作権限を確認してください');
      if (!Number.isSafeInteger(source.amount) || source.amount <= 0) throw new Error('予算カードに支払額を入力してください');
      if (forCard(cardId)) throw new Error('このカードには支払チケットが登録済みです');
      if (!state().people.some(person => person.name === fields.who)) throw new Error('担当者を選択してください');
      if (!date(fields.due)) throw new Error('期日を正しい日付で入力してください');
      const references = {};
      for (const [key] of stages) {
        if (!fields[key]) continue;
        const related = row(fields[key]);
        if (!visible(related)) throw new Error('閲覧できる関連タスクを選択してください');
        references[key] = related.id;
      }
      return transact('支払チケットを作成', () => {
        const issue = insertIssue({ p: source.projectId, v: source.versionId, subject: '支払：' + source.name, who: fields.who, d: fields.due });
        if (!issue) return false;
        const payment = {
          issueId: issue.id, cardId, projectId: source.projectId, versionId: source.versionId,
          name: source.name, amount: source.amount, references, decisionUrl: source.decisionUrl ?? '', actual: null
        };
        state().payments = [...records(), payment];
        const prerequisites = [...new Set(Object.values(references))];
        state().blockRelations = [...state().blockRelations, ...prerequisites.map(from => ({ type: 'blocks', from, to: issue.id }))];
        return issue;
      });
    }

    function confirm(id, { inspectedOn, serviceMonth, paidOn }) {
      if (!writable(id)) throw new Error('実績を登録する権限がありません');
      const payment = get(id);
      if (payment.allocations) throw new Error('支払回ごとに実績を登録してください');
      if (payment.actual) throw new Error('実績は登録済みです');
      if (pendingRows(id).length) throw new Error('未完了の前提を確認してください');
      if (!date(inspectedOn) || !date(serviceMonth + '-01') || !date(paidOn)) throw new Error('検収日・役務月・支払日を入力してください');
      return transact('支払実績を登録', () => {
        payment.actual = { amount: payment.amount, inspectedOn, serviceMonth, paidOn, by: state().actor };
        return true;
      });
    }

    const allocationAllowed = (payment, access) => (payment.allocations ?? []).every(stage =>
      stage.lines.every(line => access(line.projectId) && access(card(line.cardId)?.projectId)));
    const allocationWritable = payment => !!payment && !payment.actual && writable(payment.issueId) &&
      allocationAllowed(payment, canManage);

    function allocationCards(id) {
      const payment = get(id);
      if (!allocationWritable(payment)) return [];
      return state().budgetCards.filter(item => canManage(item.projectId) &&
        (!forCard(item.id) || forCard(item.id) === payment))
        .map(({ id, name, versionId, amount }) => ({ id, name, versionId, amount }));
    }

    function saveAllocations(id, input, expected) {
      const payment = get(id);
      if (!allocationWritable(payment)) throw new Error('配分を編集する権限がありません');
      const previous = payment.allocations ?? [];
      if (JSON.stringify(previous) !== expected) throw new Error('配分が更新されました。画面を開き直してください');
      const plan = paymentAllocation.preparePlan(input, previous, state().budgetCards, payment.cardId,
        item => canManage(item.projectId) && (!forCard(item.id) || forCard(item.id) === payment));
      return transact('支払配分を保存', () => {
        payment.allocations = plan;
        return true;
      });
    }

    function linkExisting(id, fields, expectedCards, expectedIssue) {
      const issue = row(id);
      if (!visible(issue) || !canManage(issue.p)) throw new Error('支払タスクの権限を確認してください');
      if (expectedIssue && (issue.p !== expectedIssue.p || issue.v !== expectedIssue.v || issue.d !== expectedIssue.d)) {
        throw new Error('支払タスクが更新されました。画面を開き直してください');
      }
      if (records().some(item => item.issueId === issue.id)) throw new Error('このチケットには支払が登録済みです');
      if (!Array.isArray(fields.lines) || !fields.lines.length) throw new Error('予算カードを選択してください');
      const origin = card(fields.lines?.[0]?.cardId);
      if (!origin || !canManage(origin.projectId)) throw new Error('予算カードを選択してください');
      const amount = fields.lines.reduce((sum, line) => {
        const source = card(line.cardId);
        if (!source || !canManage(source.projectId) || forCard(line.cardId)) throw new Error('予算カードの帰属・権限・既存支払を確認してください');
        if (expectedCards && JSON.stringify(source) !== expectedCards[line.cardId]) throw new Error('予算カードが更新されました');
        const yen = Number(line.amount);
        if (!/^\d+$/.test(String(line.amount)) || !Number.isSafeInteger(yen) || yen <= 0 || !Number.isSafeInteger(sum + yen)) {
          throw new Error('今回の支払予定額を正の円整数で入力してください');
        }
        return sum + yen;
      }, 0);
      const stageName = fields.name || String(issue.subject || '支払予定').slice(0, 100);
      const plan = paymentAllocation.preparePlan([{ id: 'existing-' + issue.id, name: stageName, amount,
        serviceMonth: fields.serviceMonth, paidOn: fields.paidOn, lines: fields.lines }], [], state().budgetCards, origin.id,
      item => canManage(item.projectId) && !forCard(item.id));
      const payment = {
        issueId: issue.id, projectId: issue.p, versionId: origin.versionId, cardId: origin.id, name: origin.name,
        amount, decisionUrl: origin.decisionUrl ?? '', references: {}, actual: null, allocations: plan
      };
      return transact('既存チケットに支払配分を登録', () => {
        state().payments = [...records(), payment];
        return true;
      });
    }

    function allocationEvent(id, stageId, input, expected) {
      const payment = get(id);
      if (!allocationWritable(payment)) throw new Error('配分実績を編集する権限がありません');
      const stage = payment.allocations?.find(item => item.id === stageId);
      if (!stage) throw new Error('支払回が見つかりません');
      if (!stage.events.some(event => event.operationId === input.operationId)) {
        if (JSON.stringify(stage) !== expected) throw new Error('支払回が更新されました。画面を開き直してください');
        if (input.kind === 'confirm' && pendingRows(id).length) throw new Error('未完了の前提を確認してください');
      }
      const result = paymentAllocation.applyEvent(stage, input, state().actor);
      if (result === stage) return true;
      return transact('支払配分の実績を保存', () => {
        payment.allocations = payment.allocations.map(item => item === stage ? result : item);
        return true;
      });
    }

    function read(id) {
      const payment = get(id);
      if (!payment) return null;
      const result = structuredClone(payment);
      delete result.activityLinks;
      result.references = Object.fromEntries(Object.entries(payment.references).filter(([, target]) => visible(row(target))));
      if (payment.allocations && !allocationAllowed(payment, canView)) result.allocations = null;
      return result;
    }

    function capture() {
      return records().flatMap(payment => {
        const result = read(payment.issueId);
        if (!result || result.allocations === null || !canView(card(payment.cardId)?.projectId)) return [];
        const requiredProjects = new Set([payment.projectId, card(payment.cardId).projectId]);
        for (const stage of payment.allocations ?? []) for (const line of stage.lines) {
          requiredProjects.add(line.projectId);
          requiredProjects.add(card(line.cardId).projectId);
        }
        return [{ ...result, requiredProjects: [...requiredProjects] }];
      });
    }

    function readCapture(entries) {
      return entries?.filter(payment => gateCaptured(payment)).map(payment => ({
        ...structuredClone(payment), references: Object.fromEntries(Object.entries(payment.references ?? {})
          .filter(([, target]) => visible(row(target))))
      }));
    }

    function gateCaptured(payment) {
      return visible(row(payment.issueId)) && (payment.requiredProjects ?? [payment.projectId]).every(canView);
    }

    function costSources(id) {
      const payment = get(id);
      if (!payment) return [];
      const common = { issueId: payment.issueId, requiredProjectIds: [payment.projectId] };
      if (!payment.allocations) {
        return [{ ...common, sourceId: 'single', projectId: payment.projectId, name: payment.name,
          amount: payment.actual?.amount ?? null }];
      }
      if (!allocationAllowed(payment, canView)) return [];
      const projects = new Set([payment.projectId]);
      for (const stage of payment.allocations) {
        for (const line of stage.lines) {
          projects.add(line.projectId);
          projects.add(card(line.cardId).projectId);
        }
      }
      return payment.allocations.flatMap(stage => {
        const { active, amounts } = paymentAllocation.balance(stage);
        return stage.lines.map((line, index) => ({ ...common, requiredProjectIds: [...projects], sourceId: line.id, projectId: line.projectId,
          name: stage.name + ' ／ ' + line.name, amount: active ? amounts[index] : null }));
      });
    }

    function linkActivity(id, sourceId, activityUid) {
      const payment = get(id), source = costSources(id).find(invoice => invoice.sourceId === sourceId);
      if (!writable(id) || !source || !canManage(source.projectId)) throw new Error('照合する支払明細と操作権限を確認してください');
      const activity = activityUid ? activityForLink(source.projectId, activityUid) : null;
      if (activityUid && !activity) throw new Error('同じ案件で閲覧できる活動IDを選択してください');
      const links = payment.activityLinks ?? [];
      if ((links.find(link => link.sourceId === sourceId)?.activityUid ?? '') === activityUid) return true;
      return transact('外注請求を活動に紐づける', () => {
        payment.activityLinks = links.filter(link => link.sourceId !== sourceId);
        if (activity) payment.activityLinks.push({ sourceId, activityUid, activityUser: activity.user, projectId: source.projectId });
        return true;
      });
    }

    return {
      create, confirm, read, capture, readCapture, linkExisting, writable, allocationCards, saveAllocations, allocationEvent,
      costSources, linkActivity,
      linkedActivity: (id, sourceId) => {
        const payment = get(id), link = payment?.activityLinks?.find(item => item.sourceId === sourceId);
        return { linked: !!link, uid: link && activityForLink(link.projectId, link.activityUid) ? link.activityUid : null };
      },
      forCard: id => read(forCard(id)?.issueId),
      canCreate: id => {
        const source = card(id);
        return !!source && canManage(source.projectId) && source.amount > 0 && !forCard(id);
      },
      pending: id => pendingRows(id).map(item => visible(item) ? { id: item.id, subject: item.subject } : null)
    };
  }

  return { createStore, stages };
})();
