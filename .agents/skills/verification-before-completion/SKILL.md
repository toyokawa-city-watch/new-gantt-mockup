---
name: verification-before-completion
description: 完了を報告する前に対象revisionと実行証拠を照合する。
---

# 完了証拠を照合する

検証対象のSHA、コマンド、環境、結果を対応付ける。[PR運用](../../project/notes/pr-driven-development.md) で必要な検査を選び、[ブラウザ受入](../../project/tests/browser-test-checklist.md) で自動回帰と目視の結果を記録する。GitHubのCI・mergeとSitesの版・配信は現在のサービス情報を確認する。未取得はunknownとして残し、必須項目が揃った段階を報告する。
