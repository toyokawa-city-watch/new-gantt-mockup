---
name: executing-task-instruction
description: 承認された指示書の実装、検証、PR、配信と引継ぎを進める。
---

# 承認された指示書を実行する

[AGENTS](../../../AGENTS.md) から CURRENT・STATE・正本の区分、対象指示書、必要時だけ日付READMEを読む。[PR運用](../../project/notes/pr-driven-development.md) で入口と影響を確認する。追加読取と理由はPRに記録する。

1. Gitのhead・dirty・worktree、最新main／day、既存PR、GitHub/Sitesの権限・配信状態を確認する。受入に使うブラウザと再現条件を押さえる。
2. 単一指示書は最新mainからTask branch。一括実行は最新mainからdayを作成してpushし、最初のTask branchを同期したdayから作る。利用者が指定した指示書と順序を固定する。
3. 下記CLIで開始。業務ロジック、状態・保存、修正、運用scriptは [TDD](../test-driven-development/SKILL.md) を適用する。失敗が起きたら [原因調査](../systematic-debugging/SKILL.md) を使う。
4. 影響に応じた検証を選び、高影響は [独立レビュー](../requesting-code-review/SKILL.md) を通す。[完了前の確認](../verification-before-completion/SKILL.md) とブラウザ受入の記録を揃える。
5. 成果をコミットして検証対象を確定する。`task-ready` と必要な根拠をSTATEに記録し、STATEのみの後続コミットを同じTask PRに含める。最新headでReady PRのCIを確認してgateを通す。
6. 通常Taskはmainへ、バッチTaskはdayへ。日付PRは総差分を確認し、`gate --kind date` の後に利用者の手動統合を待つ。main同期、生成物の照合、Sitesの配信・確認、資源整理をPR運用に従い行う。

## CLI

以下の例はリポジトリルートから実行する。`--instruction` はバッチの承認順で繰り返し指定する。承認版は開始時のbaseにあるGit blobで固定する。次の実行開始時、前回STATEがreadyなら実際の前回統合PR番号を `--previous-pr` に渡す。

```text
node scripts/workflow.mjs status --json
node scripts/workflow.mjs start --mode normal --batch <batch> --executor <id> --instruction <path>
node scripts/workflow.mjs task-start --batch <batch> --executor <id> --task <id>
node scripts/workflow.mjs stop --batch <batch> --executor <id> --reason <text> --next <text>
node scripts/workflow.mjs task-ready --batch <batch> --executor <id> --task <id> --summary <text> --verified <HEAD>
node scripts/workflow.mjs gate --kind task --pr <number>
node scripts/workflow.mjs merge --kind task --pr <number>
```

実行中の指示書に利用者が変更を明示承認した場合は、同じTask branchへ指示書の修正をコミットし、`node scripts/workflow.mjs task-reauthorize --batch <batch> --executor <id> --task <id> --revision <HEAD> --approval <承認根拠>` で承認版を更新する。

高影響では `task-ready --high-impact --review <evidence>` を追加する。未確認項目は `--unverified <item>` を繰り返し記録でき、gateは必須受入が残るPRを拒否する。必須確認が残るときは `stop` で記録する。続きの依頼では同じ承認範囲・実行者IDを維持し、現在のGitHubと差分を確認して停止中のTaskを `task-start` する。既に実行中の場合は確認後、そのまま再開する。

`ready` 後にCI失敗やbase更新で再検証が必要なら、最新baseを同期し `node scripts/workflow.mjs task-reopen --batch <batch> --executor <id> --task <id> --reason <text>` で再開する。統合済みやGitHubの状態を取得できない場合は再開を拒否する。

最初のTaskは同期したbaseの直後で開始し、次のTaskは直前のready記録が統合されたdayから開始する。先行のGitHub PRが実際にsquashされたことも確認する。並行writerを作らない。異常終了でロックが残った場合は実行中のwriterがいないことを確認してから復旧する。
