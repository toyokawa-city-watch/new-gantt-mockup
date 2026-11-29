# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-02",
    "mode": "normal",
    "executor": "codex",
    "baseBranch": "main",
    "baseSha": "b02c9616a3f741d7727853325e92b85a1cd0f982",
    "tasks": [
      {
        "id": "005",
        "branch": "codex/2026-12-02/005-budget-verification-samples",
        "instruction": ".agents/project/plans/2026-12-02/005_budget-verification-samples.md",
        "revision": "b63f63738eeb450ad7807bd6b468646ca92cdb8c",
        "authorization": null,
        "status": "in_progress",
        "summary": null,
        "unverified": [],
        "verifiedRevision": null,
        "review": null,
        "highImpact": false
      }
    ],
    "currentTask": "005",
    "nextTask": "005",
    "stop": null
  }
}
```
