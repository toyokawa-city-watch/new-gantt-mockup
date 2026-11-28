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
    "baseSha": "60dab8c5df66f9e3f01b452d849880edf7d17abb",
    "tasks": [
      {
        "id": "002",
        "branch": "codex/2026-11-28/002-blocking-relations",
        "instruction": ".agents/project/plans/2026-11-28/002_blocking-relations.md",
        "revision": "2c9f55356af061290484990c101de17f78a4adec",
        "authorization": null,
        "status": "ready",
        "summary": "6263b9bでbuild・単体21件・check合格。Chromium・Edge・WebKitでホーム、ガントの線・絞り込み、鍵からの単票遷移を確認。5288275で関係の保存、通知、仮登録と仮ID衝突、TODOの回帰を3ブラウザ各5件確認。",
        "unverified": [],
        "verifiedRevision": "6263b9b800df03207e330cd86c2226d51eb5e15c",
        "review": "独立レビュー /root/review。初期化、仮登録ID、通知条件、操作領域の修正と最終の架空例を再確認し合格。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
