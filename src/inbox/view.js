(function () {
  'use strict';

  function mountInbox(root, { inbox, who, canViewIssue, canEditIssue, issueHistory, openIssue, issueHref, addComment, trialExecution }) {
    const get = name => root.querySelector('#mock-inbox-' + name);
    const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
      '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
    })[char]);
    const filters = {action:'⚡ 要アクション', unread:'未読', comments:'コメント', all:'すべて'};
    const kinds = {inspection:'検収依頼', return:'差し戻し', completed:'検収完了', shared:'進捗共有', comment:'コメント', released:'ブロック解除'};
    let view = {type:'action', unreadOnly:false, page:1, pageSize:20};
    let actor = null, selectedKey = null, rendered = null, items = [], showUpdates = false;
    let openedUnreadKey = null;

    function dueMarkup(item) {
      if (!item.due) return '';
      const label = item.dueTone === 'today' ? '期日 本日' : item.dueTone === 'overdue' ? `超過 ${item.due}` : `期日 ${item.due}`;
      return `<span class="inbox-due" data-due-tone="${item.dueTone}">${escape(label)}</span>`;
    }
    function stateMarkup(item) {
      return `<span class="inbox-state" data-state="${escape(item.status)}">${escape(item.status)}</span>`;
    }

    function threadMarkup(item) {
      if (!canViewIssue(item.issueId)) return '';
      return issueHistory(item.issueId)
        .map((entry, index) => ({...entry, index, key:String(entry.uid || item.issueId + '_' + index)}))
        .filter(entry => !entry.private && (showUpdates || !inbox.isUpdate(entry)))
        .sort((a,b) => inbox.timestamp(b.at) - inbox.timestamp(a.at) || b.index - a.index)
        .map(entry => {
          const current = entry.key === item.key;
          return `<div class="thread-item ${current ? 'thread-current' : ''}">
            <div class="thread-meta"><b>${escape(entry.by)}</b><small>${escape(entry.at)}　${escape(entry.action || 'コメント')}</small>
            ${current ? '<span class="thread-current-label">この通知</span>' : ''}</div>
            <div class="thread-body">${escape(entry.text)}</div></div>`;
        }).join('') || '<p class="muted">表示するコメントはありません。</p>';
    }

    function detail(item, outside = '') {
      const panel = get('detail');
      if (!item) {
        rendered = null;
        panel.innerHTML = items.length
          ? '<p class="muted">通知を選択してください。</p>'
          : '<p class="muted">表示する通知はありません。</p>';
        return;
      }
      const same = rendered?.key === item.key;
      const editable = canEditIssue(item.issueId);
      const review = item.pending === 'review';
      const oldReply = get('reply'), oldActive = document.activeElement;
      const active = same && panel.contains(oldActive) ? oldActive.id : null;
      const keepText = same && review === (rendered.pending === 'review');
      const draft = keepText ? oldReply?.value || '' : '';
      const selection = keepText && oldReply && oldReply === oldActive ? [oldReply.selectionStart, oldReply.selectionEnd] : null;
      const previousStatus = same && keepText ? get('sent')?.textContent || '' : '';
      const invalid = keepText && oldReply?.getAttribute('aria-invalid') === 'true';
      const scroll = same ? panel.scrollTop : 0;
      rendered = item;
      const trial = review && trialExecution(item.issueId);
      const actions = review ? `
        <button type="button" class="primary" id="mock-inbox-complete" ${trial?'disabled':''}>✓ コメント付きで検収完了</button>
        <button type="button" id="mock-inbox-return" ${trial?'disabled':''}>コメント付きで差し戻し</button>`
        : '<button type="button" class="primary" id="mock-inbox-send">返信を登録</button>';
      const notice = outside ? `<p id="mock-inbox-outside" class="inbox-outside" role="status">
        一覧の対象外：#${item.issueId} ${escape(item.issueTitle)}（${escape(kinds[item.kind])}） · ${outside === 'draft' ? '未送信編集' : '開いた通知を既読にしました'}</p>` : '';
      panel.innerHTML = `${notice}<div class="inbox-detail-meta"><small>${escape(item.projectName)} / <a href="${escape(issueHref(item.issueId))}" id="mock-inbox-openIssue" aria-label="タスク #${item.issueId} の単票を開く">#${item.issueId} ↗</a></small>
        <span class="inbox-kind" data-kind="${item.kind}">${escape(kinds[item.kind])}</span>
        ${item.status !== kinds[item.kind] ? stateMarkup(item) : ''}${dueMarkup(item)}</div>
        <h3>${escape(item.issueTitle)}</h3>
        <div class="thread-header">
          <h4>コメント・更新履歴</h4>
          <label><input type="checkbox" id="mock-inbox-showUpdates" aria-controls="mock-inbox-thread" ${showUpdates ? 'checked' : ''}> 更新履歴を表示</label>
        </div>
        <div id="mock-inbox-thread">${threadMarkup(item)}</div>
        ${editable?`<section class="thread-compose" aria-labelledby="mock-inbox-compose-title">
          <label id="mock-inbox-compose-title" for="mock-inbox-reply">${review ? '検収コメント・差し戻し理由' : 'コメントを追加'}</label>
          <textarea id="mock-inbox-reply" aria-describedby="mock-inbox-sent${outside ? ' mock-inbox-outside' : ''}" aria-invalid="${Boolean(invalid)}"></textarea>
          <div class="toolbar inbox-actions">${actions}<button type="button" id="mock-inbox-viewIssue">単票で開く ↗</button></div>
          <p id="mock-inbox-sent" role="status"></p>
        </section>`:'<button type="button" id="mock-inbox-viewIssue">単票で開く ↗</button>'}`;
      get('openIssue').onclick = event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openIssue(item.issueId);
      };
      get('viewIssue').onclick = () => openIssue(item.issueId);
      get('showUpdates').onchange = event => {
        showUpdates = event.target.checked;
        get('thread').innerHTML = threadMarkup(item);
      };
      const reply = get('reply');
      if(!reply)return;
      reply.value = draft;
      get('sent').textContent = previousStatus;
      reply.oninput = () => {
        reply.setAttribute('aria-invalid','false');
        get('sent').textContent = '';
      };
      if (review) {
        get('complete').onclick = () => inbox.review(item.key, 'approve', reply.value);
        get('return').onclick = () => {
          if (!reply.value.trim()) {
            reply.setAttribute('aria-invalid','true');
            get('sent').textContent = '差し戻し理由を入力してください';
            reply.focus();
            return;
          }
          inbox.review(item.key, 'return', reply.value);
        };
      } else {
        get('send').onclick = () => {
          if (!addComment(item.issueId, reply.value)) return;
          reply.value = '';
          get('sent').textContent = '登録しました';
          get('thread').innerHTML = threadMarkup(item);
          reply.focus();
        };
      }
      if (active) (document.getElementById(active) || get('viewIssue')).focus({preventScroll:true});
      if (selection) reply.setSelectionRange(...selection);
      panel.scrollTop = scroll;
    }

    function render() {
      if (actor !== who()) {
        actor = who();
        selectedKey = null;
        rendered = null;
        openedUnreadKey = null;
        showUpdates = false;
        view = {...view, type:'action', page:1};
      }
      const result = inbox.query(view), list = get('list'), scroll = list.scrollTop;
      const activeKey = list.contains(document.activeElement) ? document.activeElement.dataset.key : null;
      view.page = result.page;
      items = result.items;
      const listed = items.find(item => item.key === selectedKey);
      const previous = !listed && selectedKey ? inbox.item(selectedKey) : null;
      const hasDraft = previous && rendered?.key === previous.key &&
        (previous.pending === 'review') === (rendered.pending === 'review') &&
        canEditIssue(previous.issueId) && get('reply')?.value;
      const openedUnread = previous && view.type === 'unread' && previous.key === openedUnreadKey && !previous.unread;
      const outside = hasDraft ? 'draft' : openedUnread ? 'read' : '';
      const selection = listed ?? (outside ? previous : selectedKey ? null : items[0]);
      selectedKey = selection?.key ?? null;
      root.querySelectorAll('[data-type]').forEach(button => {
        const type = button.dataset.type, active = type === view.type;
        button.classList.toggle('on', active);
        button.setAttribute('aria-pressed', active);
        button.textContent = filters[type] + ' (' + (type === 'unread' ? result.unreadTotal : result.counts[type]) + ')';
      });
      get('range').textContent = `${result.rangeStart}–${result.rangeEnd} / ${result.total}件`;
      get('read-all').disabled = result.unreadTotal === 0;
      get('prev').disabled = result.page <= 1;
      get('next').disabled = result.page >= result.pages;
      get('pageSize').value = result.pageSize;
      list.innerHTML = items.map(item => {
        const showState = ['inspection','return','completed'].includes(item.kind) && item.status !== kinds[item.kind];
        return `<button type="button" class="${item.key === selectedKey ? 'selected' : ''} ${item.unread ? 'unread' : ''}" data-key="${escape(item.key)}" aria-pressed="${item.key === selectedKey}">
        <small>${escape(item.projectName)} ・ ${escape(item.timeLabel)}</small>
        <span class="inbox-kind" data-kind="${item.kind}">${escape(kinds[item.kind])}</span>
        ${showState ? stateMarkup(item) : ''} ${dueMarkup(item)}
        <span class="inbox-title">${item.unread ? '<i class="dot" aria-hidden="true"></i>' : ''}#${item.issueId} ${escape(item.issueTitle)}</span>
        <small>${escape(item.by)}</small><p>${escape(item.excerpt)}</p>
      </button>`;
      }).join('') || '<p class="muted">該当する通知がありません。</p>';
      list.scrollTop = scroll;
      if (activeKey) [...list.querySelectorAll('[data-key]')].find(button => button.dataset.key === activeKey)?.focus({preventScroll:true});
      detail(selection, outside);
    }

    root.addEventListener('click', event => {
      const filter = event.target.closest('[data-type]');
      if (filter) {
        openedUnreadKey = null;
        view.type = filter.dataset.type;
        view.page = 1;
        get('list').scrollTop = 0;
        return render();
      }
      const row = event.target.closest('[data-key]');
      const item = row && items.find(entry => entry.key === row.dataset.key);
      if (!item) return;
      selectedKey = item.key;
      openedUnreadKey = view.type === 'unread' && item.unread && !item.pending ? item.key : null;
      showUpdates = false;
      if (item.unread && !item.pending && inbox.read(item.key)) return;
      render();
    });
    get('read-all').onclick = () => inbox.readAll();
    get('prev').onclick = () => { openedUnreadKey=null; view.page--; get('list').scrollTop=0; render(); };
    get('next').onclick = () => { openedUnreadKey=null; view.page++; get('list').scrollTop=0; render(); };
    get('pageSize').onchange = () => {
      openedUnreadKey = null;
      view.pageSize = +get('pageSize').value;
      view.page = 1;
      get('list').scrollTop=0;
      render();
    };
    inbox.subscribe(render);
    render();
    return {
      activate: render,
      reset() {
        actor = selectedKey = rendered = openedUnreadKey = null;
        view = {type:'action', unreadOnly:false, page:1, pageSize:20};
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
    canEditIssue:hub.canEditIssue,
    issueHistory:hub.issueHistory,
    openIssue:hub.openIssue,
    issueHref:hub.issueHref,
    addComment:hub.addComment,
    trialExecution:id=>hub.reservationBudget.mode==='trial'&&Boolean(hub.issueExecutionCheck(id).rows)
  }));
})();
