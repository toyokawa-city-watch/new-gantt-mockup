# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-03_1",
    "mode": "normal",
    "executor": "codex",
    "baseBranch": "main",
    "baseSha": "7b1d179e2d2c172c780a924b69bc8c486f5c874a",
    "tasks": [
      {
        "id": "001",
        "branch": "codex/2026-12-03_1/001-regression-verification-guidance",
        "instruction": ".agents/project/plans/2026-12-03_1/001_regression-verification-guidance.md",
        "revision": "55583dfe89e40bc077ee102cc75374ffc3d28de6",
        "authorization": null,
        "status": "ready",
        "summary": "文書構造・ローカルとGitHub共通検査に合格。単体107件、Chromiumスモーク2件。アプリ・生成物・CI・統合ゲートに差分なし。",
        "unverified": [],
        "verifiedRevision": "263d5caeb1f65312a91c7f9ae82b53c96902d7ab",
        "review": "/root/review が実base 7b1d179 と 263d5ca の全差分を独立確認。全受入例と既存必須条件を照合し、実質指摘なし。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
