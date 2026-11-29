# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-11-30",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-11-30",
    "baseSha": "282d7b34c604a64a2d4919c0d0e7470a95106227",
    "tasks": [
      {
        "id": "001",
        "branch": "codex/2026-11-30/001-payment-task",
        "instruction": ".agents/project/plans/2026-11-30/001_payment-task.md",
        "revision": "6397c7fdb88bcee24fab97e52b4f76081633c009",
        "authorization": null,
        "status": "ready",
        "summary": "build・単体35件・check合格。Chromium、WebKit、Edgeで支払チケット作成、別バージョンの検収へ移動、完了と実績の分離、再読込後の帰属と支払日を確認。Edgeで支払欄を目視確認。",
        "unverified": [],
        "verifiedRevision": "a5508f1bd9379192c033977c0ada28994cc3d9c9",
        "review": "独立レビュー /root/review001。前提解除とテストの指摘を修正して再レビュー合格。閲覧できない既存支払の重複作成ボタンも修正し単体で確認。",
        "highImpact": true
      },
      {
        "id": "002",
        "branch": "codex/2026-11-30/002-payment-allocation",
        "instruction": ".agents/project/plans/2026-11-30/002_payment-allocation.md",
        "revision": "47404528e13ce684bd10ef5a0eea0b8b68c11d39",
        "authorization": null,
        "status": "ready",
        "summary": "build・単体39件・check合格。Chromium、WebKit、Edgeで着手300万円・残見込み900万円・着地1,200万円、不正Bの再読込、役務月・支払月、訂正、返金と取消を確認。Edgeで集計と内訳を目視確認。",
        "unverified": [],
        "verifiedRevision": "16364fbf2927cdfbd0489301faa25affbf229da3",
        "review": "独立レビュー /root/review001。見込額引き下げ後の保存済み配分の維持と増額制限を修正し、再レビュー合格。",
        "highImpact": true
      },
      {
        "id": "003",
        "branch": "codex/2026-11-30/003-allocation-reconciliation",
        "instruction": ".agents/project/plans/2026-11-30/003_allocation-reconciliation.md",
        "revision": "b7cdd0dfaa9f35332a68168b34cd7c401dbb61f5",
        "authorization": null,
        "status": "ready",
        "summary": "build・単体42件・check合格。支払300万円＝資産180万円＋経費120万円、参照追加時の重複なし、250万円＋未配賦50万円を確認。Chromium全22件、WebKit支払3件で一社一括と分割の通し受入合格。",
        "unverified": [],
        "verifiedRevision": "4d5d2a46438a111c7b62957a9b06dc2377173f89",
        "review": "独立レビュー /root/review001。元明細IDと配賦条件、日付総差分のドラフト・履歴、権限と保存の互換性を確認し指摘なし。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
