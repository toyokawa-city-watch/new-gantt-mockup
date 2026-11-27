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
        "summary": "5777461でChromium 9件、WebKit 7件合格。bfac62dで共通検証、単体18件、IME回帰B03をChromium・WebKitともに再確認。EdgeでA/Bと列メニュー・通知を確認。",
        "unverified": [],
        "verifiedRevision": "bfac62d44040c7d445e798b85a96b697b9837979",
        "review": "独立レビュー /root/review。初回実装448ed14、タッチ追補5777461、IME追補bfac62dを再確認して合格。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
