import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const script = new URL('../src/shell/scripts/inbox-model.js', import.meta.url);
const model = () => runInNewContext(readFileSync(script, 'utf8') + '\n({inboxEventKind,inboxActions,inboxMatches,inboxReviewChange})');

test('action counts follow the live status and never depend on read markers', () => {
  const { inboxEventKind, inboxActions, inboxMatches } = model();
  const row = {id:53, requester:'青木', who:'伊藤', status:'承認待ち'};
  const notice = {key:'new', row, kind:inboxEventKind({action:'復命'}), type:'comments'};
  const older = {key:'old', row, kind:inboxEventKind({action:'変更', text:'状態：進行中 → 承認待ち'}), type:'updates'};
  const unrelated = {key:'other', row, kind:inboxEventKind({action:'変更', text:'期日：未設定 → 2026-11-17'}), type:'updates'};
  const items = [notice, older, unrelated];
  assert.deepEqual(Array.from(inboxActions(items, '青木'), ([key, action]) => [key, action]), [['new', 'review']]);
  assert.equal(inboxActions(items, '伊藤').size, 0);
  const reads = new Set(['new']);
  assert.equal(inboxMatches(notice, 'action', reads, inboxActions(items, '青木')), true);
  assert.equal(inboxMatches(notice, 'unread', reads, inboxActions(items, '青木')), false);
  row.status = '完了';
  assert.equal(inboxActions(items, '青木').size, 0);
  row.status = '差し戻し';
  assert.equal(inboxActions([{key:'return', row, kind:inboxEventKind({action:'差し戻し'})}], '伊藤').get('return'), 'returned');
});

test('review transitions accept only the current reviewer and require a return reason', () => {
  const { inboxReviewChange } = model();
  const row = {id:53, requester:'青木', who:'伊藤', status:'承認待ち'};
  assert.equal(inboxReviewChange(row,'伊藤','approve','確認済み').error, '検収待ちの依頼者が操作できます');
  assert.equal(inboxReviewChange(row,'青木','return','  ').error, '差し戻し理由を入力してください');
  assert.equal(inboxReviewChange(row,'青木','return',' 対象を追加してください ').text, '対象を追加してください');
  const approval = inboxReviewChange(row,'青木','approve','');
  assert.equal(approval.status, '完了');
  assert.equal(approval.text, '成果を確認し、検収しました。');
  assert.equal(inboxReviewChange({...row,status:'差し戻し'},'伊藤','report','対応済み').status, '承認待ち');
});
