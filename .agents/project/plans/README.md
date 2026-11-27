# 指示書一覧

日付はバッチの識別子。新規作成は [Task雛形](templates/instruction.md) と [日付README雛形](templates/batch_README.md) を使う。進行中の承認範囲と次のTaskは [STATE](../context/STATE.md) を参照する。

- [2026-11-26](2026-11-26/README.md)
- [2026-11-27](2026-11-27/README.md)
- [2026-11-28](2026-11-28/README.md)

## plan/ からの移行

| 移動前 | 移動先 | 移行前に確認できた状態 |
|---|---|---|
| `plan/2026-11-26-iframe-free-ui.md` | [001](2026-11-26/001_iframe-free-ui.md) | 実装済み。`71173ca` で全画面をインライン化。 |
| `plan/2026-11-26-design-lab.md` | [002](2026-11-26/002_design-lab.md) | 実装済み。`d1450fd` と指示書の進行記録。iPad実機など未確認の範囲は元の記録に従う。 |
| `plan/2026-11-27-todo-tasks.md` | [001](2026-11-27/001_todo-tasks.md) | モックの主要機能は実装済み。`2e3601d` にTODOと単票があり、本体設計は未決。全受入項目の実施状況は判断不能。 |
| `plan/2026-11-27-activity-assignment.md` | [002](2026-11-27/002_activity-assignment.md) | モックの主要機能は実装済み。`2e3601d` に分類・業務分担があり、指示書の全受入項目の実施状況は判断不能。 |
| `plan/2026-11-27_mockup-ai-development-workflow.md` | [003](2026-11-27/003_mockup-ai-development-workflow.md) | 今回の明示依頼で着手した基盤導入。GitHubの統合状況はPRで追跡する。 |

番号は既存の依存と実装順に合わせた。元資料の本文と履歴を引き継ぎ、移動に伴う参照先を更新した。
