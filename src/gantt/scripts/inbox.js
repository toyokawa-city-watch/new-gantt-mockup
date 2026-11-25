
(function () {
  'use strict';
  const Hub = window.parent?.MockHub;
  if (!Hub?.inbox || document.getElementById('niList')) return;
  const ganttHost = document.getElementById('npane');
  const isGantt = !!ganttHost;
  const layout = isGantt ? ganttHost.parentElement : document.querySelector('#modernView > main');
  if (!layout) return;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeColor = value => /^#[0-9a-f]{3,8}$/i.test(String(value || '')) ? value : '#7a8fa8';
  const clampWidth = value => Math.round(Math.max(260, Math.min(440, Number(value) || 310)));
  const recipientName = value => typeof value === 'string' ? value : value?.name || Hub.who();
  const byId = id => host.querySelector('#' + id);
  document.body.classList.add(isGantt ? 'ng-inbox-gantt' : 'ng-inbox-calendar');
  layout.classList.add('ng-inbox-layout');

  const host = ganttHost || document.createElement('aside');
  host.classList.add('ng-inbox-host');
  if (!ganttHost) host.id = 'calendarInbox';
  host.setAttribute('aria-labelledby', 'niTitle');
  host.innerHTML = `
    <section class="ni-shell">
      <header class="ni-head">
        <button type="button" class="ni-toggle" id="niToggle" aria-controls="niBody" aria-expanded="true" aria-label="コメントペインを折り畳む" title="コメントペインを折り畳む"><svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><rect x="2" y="3" width="16" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="12" y="3.8" width="5.2" height="12.4" rx="1.8" fill="currentColor"/><line x1="12" y1="3.5" x2="12" y2="16.5" stroke="currentColor" stroke-width="1.5"/></svg></button>
        <h2 id="niTitle">コメント・通知</h2>
        <span class="ni-unread num" id="niUnread" hidden></span>
      </header>
      <div class="ni-body" id="niBody">
        <div class="ni-recipient">
          <strong id="niRecipient">自分宛</strong>
          <span>担当・依頼・ウォッチ・自分への宛先</span>
        </div>
        <div class="ni-controls">
          <div class="ni-tabs" role="tablist" aria-label="通知の種類">
            <button type="button" role="tab" data-ni-type="all" class="on" aria-selected="true" aria-controls="niList">すべて<span class="ni-count num" id="niAllCount">0</span></button>
            <button type="button" role="tab" data-ni-type="comments" aria-selected="false" aria-controls="niList" tabindex="-1">コメント<span class="ni-count num" id="niCommentCount">0</span></button>
            <button type="button" role="tab" data-ni-type="updates" aria-selected="false" aria-controls="niList" tabindex="-1">更新<span class="ni-count num" id="niUpdateCount">0</span></button>
          </div>
          <label class="ni-unread-filter"><input type="checkbox" id="niOnlyUnread" checked>未読のみ表示</label>
        </div>
        <div class="ni-list" id="niList" role="list" aria-label="自分宛の通知"></div>
        <footer class="ni-footer">
          <div class="ni-page-meta"><span id="niRange" class="num" aria-live="polite"></span><label for="niPageSize">表示件数<select id="niPageSize"><option value="20">20件</option><option value="50">50件</option></select></label></div>
          <nav class="ni-pagination" aria-label="通知のページ"><button type="button" id="niPrev">前へ</button><span class="num" id="niPage"></span><button type="button" id="niNext">次へ</button></nav>
        </footer>
      </div>
    </section>`;

  const resizer = document.createElement('div');
  resizer.className = 'ni-resizer';
  resizer.tabIndex = 0;
  resizer.setAttribute('role', 'separator');
  resizer.setAttribute('aria-label', 'コメントペインの幅を調整');
  resizer.setAttribute('aria-orientation', 'vertical');
  resizer.setAttribute('aria-valuemin', '260');
  resizer.setAttribute('aria-valuemax', '440');
  if (isGantt) host.prepend(resizer);
  else layout.append(resizer, host);

  const list = byId('niList');
  let sequence = 0, lastListKey = '', lastLayoutKey = '', lastResult = null, resizing = null;
  let resizeFrame = null;
  function applyLayout(view) {
    const collapsed = !!view.collapsed, width = clampWidth(view.width), key = `${collapsed}|${width}`;
    layout.style.setProperty('--ni-width', (collapsed ? 44 : width) + 'px');
    layout.classList.toggle('ni-collapsed', collapsed);
    host.classList.toggle('ni-collapsed', collapsed);
    resizer.setAttribute('aria-valuenow', String(width));
    resizer.setAttribute('aria-disabled', String(collapsed));
    resizer.tabIndex = collapsed ? -1 : 0;
    const toggle = byId('niToggle'), label = collapsed ? 'コメントペインを展開する' : 'コメントペインを折り畳む';
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.setAttribute('aria-label', label); toggle.title = label;
    if (isGantt && key !== lastLayoutKey && resizeFrame === null) {
      resizeFrame = requestAnimationFrame(() => { resizeFrame = null; window.dispatchEvent(new Event('resize')); });
    }
    lastLayoutKey = key;
  }
  function cardHtml(item) {
    const title = `#${item.issueId} ${item.issueTitle || ''}`;
    const by = String(item.by || '利用者');
    const time = String(item.timeLabel || '');
    const shortTime = /^\d{4}[-/]/.test(time) ? time.slice(5) : time;
    const reasons = Array.isArray(item.reasons) ? item.reasons.join('・') : '';
    return `<article class="ni-card-wrap" role="listitem"><button type="button" class="ni-card${item.unread ? ' unread' : ''}" data-ni-open="${esc(item.key)}" data-ni-issue="${esc(item.issueId)}" aria-label="${item.unread ? '未読、' : ''}${esc(title)} の単票を開く">
      <span class="ni-card-meta">${item.unread ? '<span class="ni-dot" title="未読"></span>' : ''}<span class="ni-ticket" title="${esc(title)}">${esc(title)}</span><span class="ni-time num" title="${esc(time)}">${esc(shortTime)}</span></span>
      <span class="ni-who"><i aria-hidden="true">${esc(by.slice(0,1))}</i><b>${esc(by)}</b><span class="ni-action">${esc(item.action || (item.type === 'updates' ? '更新' : 'コメント'))}</span></span>
      ${item.excerpt ? `<span class="ni-excerpt">${esc(item.excerpt)}</span>` : ''}
      <span class="ni-card-foot"><span class="ni-project"><i style="background:${safeColor(item.projectColor)}"></i><span>${esc(item.projectName || '')}</span></span>${reasons ? `<span class="ni-reason" title="受信理由：${esc(reasons)}">${esc(reasons)}</span>` : ''}</span>
    </button></article>`;
  }
  async function render() {
    const mine = ++sequence, view = Hub.inbox.getView();
    applyLayout(view);
    const response = await Hub.inbox.query(view);
    if (mine !== sequence) return;
    lastResult = response;
    const name = recipientName(response.recipient), kind = view.type || 'all';
    const page = Number(response.page) || 1, pages = Math.max(1, Number(response.pages) || 1);
    const counts = response.counts || {}, total = Number(response.total) || 0;
    const unread = Number(response.unreadTotal) || 0;
    byId('niRecipient').textContent = `${name} 宛`;
    byId('niUnread').textContent = String(unread);
    byId('niUnread').hidden = !unread;
    byId('niUnread').title = `自分宛の未読 ${unread}件`;
    byId('niAllCount').textContent = String(counts.all || 0);
    byId('niCommentCount').textContent = String(counts.comments || 0);
    byId('niUpdateCount').textContent = String(counts.updates || 0);
    byId('niOnlyUnread').checked = !!view.unreadOnly;
    byId('niPageSize').value = String(response.pageSize || view.pageSize || 20);
    host.querySelectorAll('[data-ni-type]').forEach(button => {
      const active = button.dataset.niType === kind;
      button.classList.toggle('on', active);
      button.setAttribute('aria-selected', String(active)); button.tabIndex = active ? 0 : -1;
    });
    const key = `${name}|${kind}|${view.unreadOnly}|${page}|${response.pageSize || view.pageSize}`;
    const scroll = list.scrollTop;
    const items = Array.isArray(response.items) ? response.items : [];
    const empty = view.unreadOnly ? '未読の通知はありません。' : '自分宛の通知はありません。';
    list.innerHTML = items.length ? items.map(cardHtml).join('') : `<p class="ni-empty">${empty}</p>`;
    list.scrollTop = lastListKey === key ? scroll : 0;
    lastListKey = key;
    list.setAttribute('aria-label', `${name} 宛の${kind === 'comments' ? 'コメント' : kind === 'updates' ? '更新通知' : '通知'}${view.unreadOnly ? '・未読のみ' : ''}`);
    const start = total ? Number(response.rangeStart) || ((page - 1) * (Number(response.pageSize) || 20) + 1) : 0;
    const end = total ? Number(response.rangeEnd) || (start + items.length - 1) : 0;
    byId('niRange').textContent = total ? `${start}–${end} / ${total}件` : '0件';
    byId('niPage').textContent = `${page} / ${pages} ページ`;
    byId('niPrev').disabled = page <= 1;
    byId('niNext').disabled = page >= pages;
  }
  function setView(patch) { Hub.inbox.setView(patch); }
  host.addEventListener('click', event => {
    const type = event.target.closest('[data-ni-type]');
    if (type) { setView({type:type.dataset.niType,page:1}); return; }
    const item = event.target.closest('[data-ni-open]');
    if (item) { Hub.inbox.open(item.dataset.niOpen); return; }
    if (event.target.closest('#niToggle')) { setView({collapsed:!Hub.inbox.getView().collapsed}); return; }
    if (event.target.closest('#niPrev') && lastResult?.page > 1) setView({page:lastResult.page - 1});
    if (event.target.closest('#niNext') && lastResult?.page < lastResult?.pages) setView({page:lastResult.page + 1});
  });
  byId('niOnlyUnread').addEventListener('change', event => setView({unreadOnly:event.target.checked,page:1}));
  byId('niPageSize').addEventListener('change', event => setView({pageSize:Number(event.target.value),page:1}));
  host.addEventListener('keydown', event => {
    const current = event.target.closest('[data-ni-type]');
    if (!current || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const choices = ['all','comments','updates'], index = choices.indexOf(current.dataset.niType);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (index + (event.key === 'ArrowLeft' ? 2 : 1)) % 3;
    setView({type:choices[next],page:1});
    host.querySelector(`[data-ni-type="${choices[next]}"]`)?.focus();
  });
  resizer.addEventListener('pointerdown', event => {
    const view = Hub.inbox.getView();
    if (view.collapsed || event.button !== 0) return;
    event.preventDefault(); event.stopPropagation();
    resizing = {x:event.clientX,width:clampWidth(view.width),pointerId:event.pointerId,current:clampWidth(view.width)};
    resizer.setPointerCapture(event.pointerId); layout.classList.add('ni-resizing');
  });
  resizer.addEventListener('pointermove', event => {
    if (!resizing || resizing.pointerId !== event.pointerId) return;
    resizing.current = clampWidth(resizing.width + resizing.x - event.clientX);
    applyLayout({...Hub.inbox.getView(),width:resizing.current});
  });
  function endResize(event) {
    if (!resizing || resizing.pointerId !== event.pointerId) return;
    const width = resizing.current;
    if (resizer.hasPointerCapture(event.pointerId)) resizer.releasePointerCapture(event.pointerId);
    resizing = null; layout.classList.remove('ni-resizing'); setView({width});
  }
  resizer.addEventListener('pointerup', endResize);
  resizer.addEventListener('pointercancel', endResize);
  resizer.addEventListener('keydown', event => {
    const view = Hub.inbox.getView();
    if (view.collapsed || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const width = event.key === 'Home' ? 260 : event.key === 'End' ? 440 : clampWidth(view.width) + (event.key === 'ArrowLeft' ? 20 : -20);
    setView({width:clampWidth(width)});
  });
  let unsubscribe = Hub.inbox.subscribe(render);
  function cleanup() {
    sequence++;
    if (typeof unsubscribe === 'function') unsubscribe();
    unsubscribe = null;
    if (resizeFrame !== null) cancelAnimationFrame(resizeFrame);
  }
  window.addEventListener('pagehide', cleanup, {once:true});
  window.addEventListener('unload', cleanup, {once:true});
  window.MockSharedInbox = {refresh:render,getContext:()=>Hub.inbox.getView()};
  render();
})();

