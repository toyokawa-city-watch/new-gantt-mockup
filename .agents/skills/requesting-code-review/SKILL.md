---
name: requesting-code-review
description: 高影響変更の全差分を独立した一名にレビュー依頼する。
---

# 独立レビューを依頼する

[依頼雛形](../../project/templates/subagent-review-packet.md) で、実際のPR baseとのmerge-baseからの全差分と受入の証拠を別セッションに渡す。要求、退行、失敗時と誤統合、再開の妥当性を確認する。実質的な指摘は解消し、該当差分の再確認を依頼する。独立者が利用できない場合は統合を停止し、利用者が代替を承認した場合はその事実を記録する。
