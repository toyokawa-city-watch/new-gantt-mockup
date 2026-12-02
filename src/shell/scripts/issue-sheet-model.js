const issueSheetFields = ['subject','tracker','category','status','who','requester','est','v','desc','s','d'];

function issueSheetChangeError(row, patch, expected, actorMatches, canEdit) {
  if (!row || !actorMatches || !canEdit) return 'このタスクを保存する権限がありません';
  const fields = Object.keys(patch);
  if (fields.some(field => !issueSheetFields.includes(field))) return '更新する項目を確認してください';
  if (!expected || ['status','p',...fields].some(field => (row[field] ?? null) !== (expected[field] ?? null)))
    return 'タスクが更新されました。開き直してから保存してください';
  if ('subject' in patch && !String(patch.subject ?? '').trim()) return '題名を入力してください';
  if ('status' in patch && !['新規','進行中','承認待ち','差し戻し','完了'].includes(patch.status))
    return '状態を選択してください';
  const start = 's' in patch ? patch.s : row.s;
  const due = 'd' in patch ? patch.d : row.d;
  if (start && due && start > due) return '開始日が期日より後になっています';
  if (patch.est != null && (!Number.isFinite(patch.est) || patch.est < 0)) return '予定工数は0以上で入力してください';
  return '';
}
