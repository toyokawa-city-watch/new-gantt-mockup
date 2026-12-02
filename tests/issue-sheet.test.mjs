import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = new URL('../src/shell/scripts/issue-sheet-model.js', import.meta.url);
const changeError = runInNewContext(readFileSync(source, 'utf8') + '\nissueSheetChangeError');
const row = {id: 1, p: 3, status: '進行中', subject: '架空タスク', s: '2026-11-10', d: '2026-11-12'};

test('rejects an actor change, read-only access, and identity edits', () => {
  assert.match(changeError(row, {}, row, false, true), /権限/);
  assert.match(changeError(row, {}, row, true, false), /権限/);
  assert.match(changeError(row, {id: 2}, row, true, true), /項目/);
});

test('detects competing field and status edits, while preserving unrelated edits', () => {
  assert.match(changeError(row, {subject: '編集'}, {...row, subject: '旧題名'}, true, true), /更新されました/);
  assert.match(changeError(row, {}, {...row, status: '新規'}, true, true), /更新されました/);
  assert.equal(changeError(row, {subject: '編集'}, {...row, d: '2026-11-11'}, true, true), '');
  assert.match(changeError(row, {s: '2026-11-13'}, row, true, true), /期日/);
});
