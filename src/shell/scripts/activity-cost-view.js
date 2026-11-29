function mountActivityCostPanel({ dialog, closePanel, costs, source, scope, initialUid, projectName, canOpenWorkEntry, openWorkEntry, openPayment, esc, toast }) {
  const quantity = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 2 });
  const money = value => value == null ? '未算定' : quantity.format(typeof value === 'string' ? BigInt(value) : value) + '円';
  const hours = value => quantity.format(value) + '時間';
  const kindName = { plan: '予定', act: '実績' };
  const attribution = row => row.scopeType === 'group' ? row.scopeId : projectName(row.projectId);
  const basis = row => row.rate
    ? money(row.rate.yenPerHour) + '/時（' + row.rate.from + '〜' + (row.rate.through || '終了日なし') + '）'
    : row.status === 'overlap' ? '単価の適用期間が重複' : '適用単価なし';
  const costBasis = row => row.basis !== 'invoice' ? '給与の管理配賦'
    : row.kind === 'plan' ? '外注の予定'
    : row.invoices.some(invoice => invoice.counted) ? '確定請求を採用'
    : row.invoices.some(invoice => invoice.adoptedOn) ? '確定請求は関連する活動で計上' : '請求額は未確定・閲覧対象外';
  let from = scope?.from ?? '', to = scope?.to ?? '', kind = scope?.kind ?? 'all';
  const host = () => document.getElementById('hub-mask');

  function renderResults(target) {
    const view = costs.read(source, { ...scope, from, to, kind: kind === 'all' ? undefined : kind });
    const kinds = Object.keys(kindName).filter(value => kind === 'all' || kind === value);
    const rows = view.details.sort((a, b) => b.date.localeCompare(a.date));
    const totals = kinds.map(value => {
      const total = view.totals[value];
      return `<span>${kindName[value]} ${hours(total.hours)} · 標準換算 ${money(total.yen)}${total.uncosted ? '（未算定 ' + total.uncosted + '件）' : ''}</span>`;
    }).join('');
    const table = rows.length ? `<table class="htable"><thead><tr><th>日付・区分</th><th>作業者</th><th>帰属先・カテゴリ</th><th class="num">時間</th><th class="num">標準換算額</th><th>原価の根拠</th></tr></thead><tbody>${rows.map((row, index) =>
      `<tr><td>${esc(row.date)} · ${kindName[row.kind]}</td><td>${esc(row.user)}</td><td><button class="hlink" type="button" data-cost-row="${index}">${esc(attribution(row))} · ${esc(row.category || '未分類')}</button></td><td class="num">${hours(row.hours)}</td><td class="num">${money(row.yen)}</td><td>${costBasis(row)}</td></tr>`).join('')}</tbody></table>` : '<p class="hempty">この範囲に活動はありません</p>';
    const reconciliation = view.reconciliation && kinds.includes('act') ? `<div class="hsummary" data-cost-reconciliation>
      <span>給与の管理配賦 ${money(view.reconciliation.payrollAllocationYen)}（給与総額への追加 ${money(view.reconciliation.incrementToPayrollYen)}）</span>
      <span>外注の採用原価 ${money(view.reconciliation.invoiceYen)}（確定請求 ${view.reconciliation.invoiceCount}件）</span></div>` : '';
    target.innerHTML = view.recorded ? `<div class="hsummary">${totals}</div>${reconciliation}${table}`
      : '<p class="hempty">この版に活動原価の記録はありません</p>';
    target.querySelectorAll('[data-cost-row]').forEach(button => {
      button.onclick = () => detail(rows[Number(button.dataset.costRow)].uid);
    });
  }

  function render() {
    dialog('活動原価', `<div class="hrow"><label class="hfield">開始日<input type="date" id="cost-from" value="${esc(from)}"></label><label class="hfield">終了日<input type="date" id="cost-to" value="${esc(to)}"></label>
      <label class="hfield">区分<select id="cost-kind">${[['all', '予定と実績'], ...Object.entries(kindName)].map(([value, label]) => `<option value="${value}" ${value === kind ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
      ${source.type === 'live' && costs.rates().length ? '<button class="hbtn" type="button" id="cost-rates">管理用単価を設定</button>' : ''}</div><div id="cost-results"></div>`);
    const root = host();
    const start = root.querySelector('#cost-from'), end = root.querySelector('#cost-to'), select = root.querySelector('#cost-kind');
    const result = root.querySelector('#cost-results');
    const update = () => {
      from = start.value;
      to = end.value;
      kind = select.value;
      renderResults(result);
    };
    start.oninput = end.oninput = select.onchange = update;
    update();
    const settings = root.querySelector('#cost-rates');
    if (settings) settings.onclick = showRates;
  }

  function detail(uid) {
    const row = costs.detail(source, uid);
    if (!row) return render();
    dialog('活動原価の明細', `<dl><dt>活動ID</dt><dd>${esc(row.uid)}</dd><dt>活動日・区分</dt><dd>${esc(row.date)} · ${kindName[row.kind]}</dd>
      <dt>作業者・帰属先</dt><dd>${esc(row.user)} · ${esc(attribution(row))}</dd><dt>カテゴリ</dt><dd>${esc(row.category || '未分類')}</dd>
      <dt>標準換算額</dt><dd>${hours(row.hours)} × ${esc(basis(row))} ＝ ${money(row.yen)}</dd>
      <dt>原価の根拠</dt><dd>${costBasis(row)}
        ${row.basis === 'payroll' && row.kind === 'act' ? '（給与総額への追加 0円）' : ''}
        ${row.invoices.length ? `<ul>${row.invoices.map((invoice, index) => `<li>${esc(invoice.name ?? '請求明細')} · ${money(invoice.amount)}${invoice.adoptedOn ? ' · 計上日 ' + esc(invoice.adoptedOn) : ''}
          ${source.type === 'live' ? `<button class="hlink" type="button" data-cost-invoice="${index}">支払明細を開く #${invoice.issueId}</button>` : ''}</li>`).join('')}</ul>` : ''}</dd></dl>`,
      '<button class="hbtn" type="button" id="cost-back">一覧に戻る</button>' +
      (source.type === 'live' && canOpenWorkEntry(row.user) ? '<button class="hbtn primary" type="button" id="cost-entry">ホームで記録を開く</button>' : ''));
    host().querySelector('#cost-back').onclick = render;
    const entry = host().querySelector('#cost-entry');
    if (entry) entry.onclick = () => {
      if (!costs.detail(source, uid)) return render();
      closePanel();
      openWorkEntry(uid);
    };
    host().querySelectorAll('[data-cost-invoice]').forEach(button => {
      button.onclick = () => {
        const selected = row.invoices[Number(button.dataset.costInvoice)];
        const visible = costs.detail(source, uid)?.invoices.some(invoice =>
          invoice.issueId === selected.issueId && invoice.sourceId === selected.sourceId);
        if (!visible) return render();
        closePanel();
        openPayment(selected);
      };
    });
  }

  function showRates() {
    const rates = costs.rates();
    dialog('管理用単価', `<p class="hhelp">架空の標準単価です。開始日と終了日を含む期間に適用します。</p>
      <div class="hrow">${rates.map((rate, index) => `<button class="hbtn" type="button" data-cost-rate="${index}">${esc(rate.from)}〜${esc(rate.through)} · ${money(rate.yenPerHour)}/時</button>`).join('')}
      <button class="hbtn" type="button" id="cost-new-rate">単価を追加</button></div>`,
      '<button class="hbtn" type="button" id="cost-back">一覧に戻る</button>');
    host().querySelector('#cost-back').onclick = render;
    host().querySelector('#cost-new-rate').onclick = () => editRate();
    host().querySelectorAll('[data-cost-rate]').forEach(button => {
      button.onclick = () => editRate(rates[Number(button.dataset.costRate)]);
    });
  }

  function editRate(rate = {}) {
    dialog('適用期間と単価', `<form id="cost-edit"><div class="hrow"><label class="hfield">適用開始日<input type="date" name="from" required value="${esc(rate.from)}"></label>
      <label class="hfield">適用終了日（任意）<input type="date" name="through" value="${esc(rate.through)}"></label>
      <label class="hfield">標準単価（円/時）<input type="number" name="yen" min="1" step="1" required value="${esc(rate.yenPerHour)}"></label></div>
      <p id="cost-rate-error" role="alert"></p></form>`, '<button class="hbtn" type="button" id="cost-back">単価一覧に戻る</button><button class="hbtn primary" type="submit" form="cost-edit">単価を保存</button>');
    const root = host();
    root.querySelector('#cost-back').onclick = showRates;
    root.querySelector('#cost-edit').onsubmit = event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const error = costs.saveRate({ id: rate.id, from: form.get('from'), through: form.get('through'), yenPerHour: Number(form.get('yen')) });
      if (error) root.querySelector('#cost-rate-error').textContent = error;
      else { showRates(); toast('管理用単価を保存しました'); }
    };
  }

  if (initialUid) detail(initialUid);
  else render();
}
