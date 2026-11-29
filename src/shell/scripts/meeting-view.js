function mountMeetingPanel({ dialog, closePanel, meetings, refresh, projectName, openWorkEntry, esc }) {
  const at = minutes => String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
  const toMinutes = value => {
    const [hour, minute] = value.split(':').map(Number);
    return hour * 60 + minute;
  };
  const stateName = { unresolved: '識別情報を要確認', pending: '未確定', absent: '欠席を確定',
    confirmed: '参加実績を確定', scheduled: 'ホームで予定に変更済み' };
  const host = () => document.getElementById('hub-mask');

  function list(message = '') {
    const rows = meetings.list().sort((a, b) => a.date.localeCompare(b.date));
    const table = rows.length ? `<div><table class="htable"><thead><tr><th>開催回・会議</th><th>参加者</th><th>招待時刻</th><th>確定した実績</th><th>操作</th></tr></thead>
      <tbody>${rows.map((row, index) => `<tr data-meeting-row><td>${esc(row.date)} · ${esc(row.title)}<br>${esc(projectName(row.projectId))}</td>
      <td>${esc(row.participant || '未照合')}</td><td>${at(row.start)}〜${at(row.end)}</td>
      <td>${stateName[row.status]}${row.actual ? ` · ${row.actual.start == null ? '' : at(row.actual.start) + '〜' + at(row.actual.end) + ' · '}${Number(row.actual.hours.toFixed(2))}時間` : ''}</td>
      <td>${row.editable ? `<button type="button" class="hbtn" data-meeting-confirm="${index}">参加実績を入力</button>`
        : row.entryUid ? `<button type="button" class="hlink" data-meeting-actual="${index}">${row.actual ? '実績' : '予定'}を開く</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="hempty">表示できる会議候補はありません</p>';
    dialog('Outlookの会議候補', `<div class="hrow"><button type="button" class="hbtn" id="meeting-refresh">サンプルを取り込む</button><span role="status">${esc(message)}</span></div>${table}`);
    const root = host();
    root.querySelector('#meeting-refresh').onclick = () => list(refresh() ? 'サンプルを取り込みました' : 'サンプルを保存できませんでした');
    root.querySelectorAll('[data-meeting-confirm]').forEach(button => {
      button.onclick = () => edit(rows[Number(button.dataset.meetingConfirm)]);
    });
    root.querySelectorAll('[data-meeting-actual]').forEach(button => {
      button.onclick = () => {
        const selected = rows[Number(button.dataset.meetingActual)];
        const uid = meetings.list().find(row => row.key === selected.key)?.entryUid;
        if (!uid) return list();
        closePanel();
        openWorkEntry(uid);
      };
    });
  }

  function edit(row) {
    dialog('会議の参加実績', `<p>${esc(row.date)} · ${esc(row.title)} · ${esc(row.participant)}</p><form id="meeting-form">
      <label class="hcheck"><input type="checkbox" name="absent"> 欠席</label>
      <div class="hrow"><label class="hfield">参加開始<input type="time" name="start" step="900" value="${at(row.start)}" required></label>
      <label class="hfield">参加終了<input type="time" name="end" step="900" value="${at(row.end)}" required></label></div>
      <p id="meeting-error" role="alert"></p></form>`, '<button type="button" class="hbtn" id="meeting-back">候補に戻る</button><button type="submit" class="hbtn primary" form="meeting-form">参加実績を確定</button>', 'small');
    const root = host(), form = root.querySelector('#meeting-form');
    root.querySelector('#meeting-back').onclick = () => list();
    form.elements.absent.onchange = () => {
      form.elements.start.disabled = form.elements.end.disabled = form.elements.absent.checked;
    };
    form.onsubmit = event => {
      event.preventDefault();
      const absent = form.elements.absent.checked;
      const result = meetings.confirm(row.key, { absent, start: toMinutes(form.elements.start.value), end: toMinutes(form.elements.end.value) });
      if (result.ok) list(absent ? '欠席を確定しました' : '参加実績を確定しました');
      else root.querySelector('#meeting-error').textContent = result.error;
    };
  }

  list();
}
