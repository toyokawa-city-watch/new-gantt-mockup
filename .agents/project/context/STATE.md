# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-11-28",
    "mode": "normal",
    "executor": "codex",
    "baseBranch": "main",
    "baseSha": "70c9274249cd947bc2b75a5bd0d46e99402926a3",
    "tasks": [
      {
        "id": "001",
        "branch": "codex/2026-11-28/001-fluent2-teams-design-system",
        "instruction": ".agents/project/plans/2026-11-28/001_fluent2-teams-design-system.md",
        "revision": "8b5ad5d6b6a50f5d7831f15f35a207d399306b4d",
        "authorization": null,
        "status": "ready",
        "summary": "共通検証と単体18件、Chromium 9件、WebKit 7件に合格。Chromiumの1024pxタッチで新旧の着地・保存、Edgeで画面設定のA/B、ガント列メニュー、通知を確認。",
        "unverified": [],
        "verifiedRevision": "577746167c2d6732d8b51254f58589ba402342d8",
        "review": "独立レビュー /root/review。初回実装の最終448ed14と、統合済みcfa3db0をbaseとするタッチ追補5777461を再確認して合格。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
