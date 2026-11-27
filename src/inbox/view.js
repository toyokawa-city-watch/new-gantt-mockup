(function () {
  'use strict';

  function mountInbox(root, { inbox, who, canViewIssue, issueHistory, openIssue, issueHref, addComment, switchTab }) {
    const get = name => root.querySelector('#mock-inbox-' + name);
    const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
      '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
    })[char]);
    const empty = '<p class="muted">通知を選択してください。</p>';
    const labels = {unread:'未読', all:'すべて', comments:'コメント', updates:'アクティビティ'};
    let view = {type:'all', unreadOnly:true, page:1, pageSize:20};
    let actor = null;
    let pinned = null;
    let items = [];
    let showUpdates = false;

    function threadMarkup(item) {
      if (!canViewIssue(item.issueId)) return '';
      return issueHistory(item.issueId)
        .map((entry, index) => ({...entry, key:String(entry.uid || item.issueId + '_' + index)}))
        .filter(entry => !entry.private && (showUpdates || !inbox.isUpdate(entry)))
        .sort((a,b) => inbox.timestamp(b.at) - inbox.timestamp(a.at))
        .map(entry => {
          const current = entry.key === item.key;
          return `<div class="thread-item ${current ? 'thread-current' : ''}">
            <div class="thread-meta"><b>${escape(entry.by)}</b><small>${escape(entry.at)}　${escape(entry.action || 'コメント')}</small>
            ${current ? '<span class="thread-current-label">この通知</span>' : ''}</div>
            <div class="thread-body">${escape(entry.text)}</div></div>`;
        }).join('') || `<p class="muted">${showUpdates ? 'コメント・更新履歴はありません。' : 'コメントはありません。'}</p>`;
    }

    function render() {
      if (actor !== who()) {
        actor = who();
        pinned = null;
        showUpdates = false;
        view = {...view, type:'all', unreadOnly:true, page:1};
      }
      const result = inbox.query(view);
      items = result.items;
      get('person').textContent = actor;
      get('tab-notify').textContent = '通知' + (result.unreadTotal ? ' (' + result.unreadTotal + ')' : '');
      root.querySelectorAll('[data-type]').forEach(button => {
        const type = button.dataset.type;
        button.classList.toggle('on', type === (view.unreadOnly ? 'unread' : view.type));
        button.textContent = labels[type] + ' (' + (type === 'unread' ? result.unreadTotal : result.counts[type]) + ')';
      });
      get('range').textContent = `${result.rangeStart}–${result.rangeEnd} / ${result.total}件`;
      get('prev').disabled = result.page <= 1;
      get('next').disabled = result.page >= result.pages;
      get('pageSize').value = result.pageSize;
      get('list').innerHTML = items.map(item => `<button type="button" class="${item.key === pinned?.key ? 'selected' : ''} ${item.unread ? 'unread' : ''}" data-key="${escape(item.key)}">
        <small>${escape(item.projectName)} ・ ${escape(item.timeLabel)}</small>
        ${item.unread ? '<i class="dot"></i>' : ''}#${item.issueId} ${escape(item.issueTitle)}
        <small>${escape(item.by)} ・ ${escape(item.action)}</small><p>${escape(item.excerpt)}</p>
      </button>`).join('') || '<p class="muted">該当する通知がありません。</p>';
      if (pinned && get('thread')) get('thread').innerHTML = threadMarkup(pinned);
      if (!pinned) get('detail').innerHTML = empty;
    }

    function show(item) {
      pinned = item;
      get('detail').innerHTML = `<small>${escape(item.projectName)} / <a href="${escape(issueHref(item.issueId))}" id="mock-inbox-openIssue" aria-label="チケット #${item.issueId} の単票を開く">#${item.issueId}</a></small>
        <h3>${escape(item.issueTitle)}</h3>
        <section class="thread-compose" aria-labelledby="mock-inbox-compose-title">
          <h4 id="mock-inbox-compose-title">コメントを追加</h4>
          <textarea id="mock-inbox-reply" aria-labelledby="mock-inbox-compose-title" placeholder="チケットにコメントを追加"></textarea>
          <div class="toolbar"><button type="button" class="primary" id="mock-inbox-send">返信を登録</button>
          <span id="mock-inbox-sent" role="status"></span></div>
        </section>
        <div class="thread-header">
          <h4>コメント・更新履歴</h4>
          <label><input type="checkbox" id="mock-inbox-showUpdates" aria-controls="mock-inbox-thread" ${showUpdates ? 'checked' : ''}> 更新履歴を表示</label>
        </div>
        <div id="mock-inbox-thread">${threadMarkup(item)}</div>`;
      get('openIssue').onclick = event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openIssue(item.issueId);
      };
      get('showUpdates').onchange = event => {
        showUpdates = event.target.checked;
        get('thread').innerHTML = threadMarkup(item);
      };
      get('send').onclick = () => {
        const reply = get('reply');
        if (!addComment(item.issueId, reply.value)) return;
        reply.value = '';
        get('sent').textContent = '登録しました';
        get('thread').innerHTML = threadMarkup(item);
        reply.focus();
      };
      inbox.read(item.key);
      render();
      get('detail').scrollTop = 0;
    }

    root.addEventListener('click', event => {
      const tab = event.target.closest('[data-tab]');
      if (tab) return switchTab(tab.dataset.tab);
      const filter = event.target.closest('[data-type]');
      if (filter) {
        view.type = filter.dataset.type === 'unread' ? 'all' : filter.dataset.type;
        view.unreadOnly = filter.dataset.type === 'unread';
        view.page = 1;
        return render();
      }
      const row = event.target.closest('[data-key]');
      const item = row && items.find(entry => entry.key === row.dataset.key);
      if (item) show(item);
    });
    get('prev').onclick = () => { view.page--; render(); };
    get('next').onclick = () => { view.page++; render(); };
    get('pageSize').onchange = () => {
      view.pageSize = +get('pageSize').value;
      view.page = 1;
      render();
    };
    inbox.subscribe(render);
    render();
    return {
      activate: render,
      reset() {
        actor = pinned = null;
        view = {type:'all', unreadOnly:true, page:1, pageSize:20};
        inbox.subscribe(render);
        render();
      }
    };
  }

  const hub = window.MockHub;
  hub.registerScreen('f-inbox', mountInbox(document.getElementById('f-inbox'), {
    inbox:hub.inbox,
    who:hub.who,
    canViewIssue:hub.canViewIssue,
    issueHistory:id => hub.state.journals[id] || [],
    openIssue:hub.openIssue,
    issueHref:hub.issueHref,
    addComment:hub.addComment,
    switchTab:hub.switchTab
  }));
})();
