# AIアシスト開発基盤の移植根拠

参照元は [redmine_new_gantt の 986793c](https://github.com/toyokawa-city-watch/redmine_new_gantt/tree/986793c3d0c4312e7f5ec614e39f059467505bd0)、対象は new-gantt-mockup の `4d3b27e4b8e2f1f8029281be68a265b11d3b887d`。着手時に両リモートのmainを照合した。

| 参照元のパス | 適用先と判断 |
|---|---|
| `AGENTS.md`、`.agents/project/context/{CURRENT,STATE,SOURCE_OF_TRUTH,README}.md` | AGENTSとcontextの三文書。STATEは単一のJSONブロックとし、MORNINGと日報は持ち込まない。 |
| `.agents/project/notes/{pr-driven-development,quiet-github-ops}.md`、`.agents/project/templates/subagent-review-packet.md` | [PR運用](pr-driven-development.md) とレビュー依頼雛形。通常Taskを自動統合可能にし、バッチの日付PRと初回導入を手動統合とする。独立レビューは高影響の一名。 |
| `.agents/skills/*/SKILL.md`（同名の九件） | [実行入口](../../skills/executing-task-instruction/SKILL.md) と八つの補助スキル。Rails/Redmine固有の手順と追加依存は外し、モックのコマンドと停止点に置換。 |
| `scripts/{workflow,workflow_state,workflow_state_reader,workflow_handoff,batch_identity,check_context_contract}.mjs` | `scripts/workflow.mjs`、`workflow-state.mjs`、`github-gate.mjs`、`check_context_contract.mjs`。Gitと一つのSTATEで再開を扱う。自動日報・履歴DB・receiptは使わない。 |
| `scripts/{verify,change_impact}.mjs`、`.github/workflows/ci.yml`、`.agents/project/tests/` | `scripts/verify.mjs`、`verification-policy.mjs`、既存のcheck.ymlとブラウザ索引。Hosted Debian系runnerとChromium smokeを共有し、DockerやRails、バージョン行列、専用runnerは持ち込まない。 |

初回は [003の指示書](../plans/2026-11-27/003_mockup-ai-development-workflow.md) に従う。GitHubでは作業時点で既存のopen PRなし、mainに適用中の必須ルールなし、squashと書込み権限ありを確認した。Sitesは既存の非公開インスタンス、owner、版26と配信IDを読取で確認した。Sitesの版に記録されたsource SHAはGitHub mainのSHAとは別である。今回の統合・CI・配信判断は導入PRの証拠を参照する。
