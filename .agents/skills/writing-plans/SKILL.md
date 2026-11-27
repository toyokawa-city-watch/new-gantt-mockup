---
name: writing-plans
description: 軽量な実装指示書を作成して、指示書だけのPRに保存する。
---

# 指示書を保存する

[指示書一覧と雛形](../../project/plans/README.md) を使う。同日の別バッチは `YYYY-MM-DD_n`。既存番号を維持し、受入を操作と観測結果で記述する。仮仕様、未決事項、関連仕様と必要な追加検証を記す。

新規・未着手の対象文書と索引を `plan/<batch-id>-<slug>` へコミットし、`npm run verify:docs -- --base <SHA> --head <SHA> --instruction-only` を実施する。最新CI確認後に `workflow.mjs gate --kind instruction --pr <number>`、`merge --kind instruction --pr <number>` を使える。開始済み指示書の変更は利用者の承認を得て当該Task PRで扱い、完了済みの指示書は履歴として参照する。
