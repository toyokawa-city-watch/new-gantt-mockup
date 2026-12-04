# 正本の区分

| 判断 | 確認先 |
|---|---|
| 変更すべき要求と承認範囲 | 利用者の最新の明示指示、対象の承認指示書、指示書が参照する現行仕様。 |
| 作業規則と手順 | [AGENTS](../../../AGENTS.md) と [実行スキル](../../skills/executing-task-instruction/SKILL.md)。 |
| オブジェクトとつながり、外部の正本との境界 | [概念モデル](../specs/concept-model.md)。 |
| 安定した構成と機能の場所 | [CURRENT](CURRENT.md)。 |
| UI設計の原則・トークン・部品と例外 | [UI設計索引](../design/README.md)。 |
| 現在の実行、承認された指示書の版、再開点 | [STATE](STATE.md)。 |
| 実装・検証結果、統合・配信の事実 | 対象revisionのコードと実行結果、Gitのbranch/head、GitHubのPRとrun、Sitesのversionとdeployment。取得不能は `unknown`。 |

要求と実装が食い違う場合は、現行の再現と承認範囲を照合する。要求の追加変更や矛盾の解決に利用者の判断が必要な箇所だけ停止する。旧指示書と旧PRは履歴として参照する。承認や再開状態の重複記録は作らない。
