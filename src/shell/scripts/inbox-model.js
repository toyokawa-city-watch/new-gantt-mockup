const INBOX_DEMO_INSPECTION = '確認用の成果を揃えました。実施内容と未解決事項を説明に反映しています。検収をお願いします。';

function inboxEventKind(journal) {
  if (journal.action === '復命' || (!journal.action && journal.text === INBOX_DEMO_INSPECTION) ||
    (journal.action === '変更' && /^状態：[^\n]+ → 承認待ち$/m.test(journal.text))) return 'inspection';
  if (journal.action === '差し戻し' ||
    (journal.action === '変更' && /^状態：[^\n]+ → 差し戻し$/m.test(journal.text))) return 'return';
  if (journal.action === '検収') return 'completed';
  if (journal.action === 'ブロック解除') return 'released';
  return ['変更','作成','更新'].includes(journal.action) ? 'shared' : 'comment';
}

function inboxActions(items, actor) {
  const handled = new Set(), result = new Map();
  for (const item of items) {
    const row = item.row;
    if (handled.has(row.id)) continue;
    const action = item.kind === 'inspection' && row.status === '承認待ち' && row.requester === actor ? 'review'
      : item.kind === 'return' && row.status === '差し戻し' && row.who === actor ? 'returned' : null;
    if (action) {
      handled.add(row.id);
      result.set(item.key, action);
    }
  }
  return result;
}

function inboxMatches(item, filter, reads, actions) {
  if (filter === 'action') return actions.has(item.key);
  if (filter === 'unread') return !reads.has(item.key);
  if (filter === 'comments' || filter === 'updates') return item.type === filter;
  return true;
}

function inboxReviewChange(row, actor, action, comment) {
  if (!row) return {error:'このタスクを閲覧できません'};
  const text = String(comment ?? '').trim();
  if (action === 'report') {
    if (row.who !== actor || ['承認待ち','完了'].includes(row.status)) return {error:'復命できる担当者と状態を確認してください'};
    return text ? {status:'承認待ち', label:'承認依頼', journal:'復命', text} : {error:'成果・対応内容を入力してください'};
  }
  if (action !== 'approve' && action !== 'return') return {error:'操作を確認してください'};
  if (row.requester !== actor || row.status !== '承認待ち') return {error:'検収待ちの依頼者が操作できます'};
  if (action === 'return') return text ? {status:'差し戻し', label:'差し戻し', journal:'差し戻し', text} : {error:'差し戻し理由を入力してください'};
  return {status:'完了', label:'検収完了', journal:'検収', text:text || '成果を確認し、検収しました。'};
}
