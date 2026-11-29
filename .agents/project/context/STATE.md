# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-11-30_2",
    "mode": "normal",
    "executor": "codex",
    "baseBranch": "main",
    "baseSha": "941bf6e3c27cfb29889fbde4ae7a6ef71d45c7dd",
    "tasks": [
      {
        "id": "001",
        "branch": "codex/2026-11-30_2/001-payment-samples",
        "instruction": ".agents/project/plans/2026-11-30_2/001_payment-samples.md",
        "revision": "ec12e1dd78b96908c1410ca0411514868d8a5bb6",
        "authorization": null,
        "status": "ready",
        "summary": "build・単体45件・check合格。Chromium 9件、Edge・WebKit各1件で、直接リンク、#8805の検収待ち、300万円／900万円／1,200万円と再読込を確認。",
        "unverified": [],
        "verifiedRevision": "70bfa82d87d639ed6d3fe90dcb582e6deacc3dab",
        "review": "独立レビュー /root/review001。旧保存データとのバージョン名の衝突を解消し、再レビュー合格。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
