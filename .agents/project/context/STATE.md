# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-01",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-12-01",
    "baseSha": "2122d3078cfc7e8b9bb23e6581fa841a269a5eb1",
    "tasks": [
      {
        "id": "001",
        "branch": "codex/2026-12-01/001-activity-cost",
        "instruction": ".agents/project/plans/2026-12-01/001_activity-cost.md",
        "revision": "bb9872be0e7bbbaa0d85b84fa34131aefe0a9f38",
        "authorization": null,
        "status": "ready",
        "summary": "build・check・単体49件成功。Chromiumの活動・予算・既存操作15件、Edgeの活動原価1件で予定と実績、1.5時間＝6,000円、未算定、固定版、現場と管理者のAI出力を確認。旧文字列IDの最終修正は専用単体で確認。",
        "unverified": [],
        "verifiedRevision": "eea02dfcdb575ad2b01973f5fcf2118e1c271d02",
        "review": "/root/review001。AI出力範囲、案件メンバー、円合計、旧IDを修正し、eea02df の独立再レビュー合格。",
        "highImpact": true
      },
      {
        "id": "002",
        "branch": "codex/2026-12-01/002-meeting-actuals",
        "instruction": ".agents/project/plans/2026-12-01/002_meeting-actuals.md",
        "revision": "b8cc5d46b87b8cca163d8c92e7f16f32767daf2b",
        "authorization": null,
        "status": "planned",
        "summary": null,
        "unverified": [],
        "verifiedRevision": null,
        "review": null,
        "highImpact": false
      },
      {
        "id": "003",
        "branch": "codex/2026-12-01/003-cost-reconciliation",
        "instruction": ".agents/project/plans/2026-12-01/003_cost-reconciliation.md",
        "revision": "8d26fd6a7c4c172353d420f8501f710a888c5431",
        "authorization": null,
        "status": "planned",
        "summary": null,
        "unverified": [],
        "verifiedRevision": null,
        "review": null,
        "highImpact": false
      }
    ],
    "currentTask": null,
    "nextTask": "002",
    "stop": null
  }
}
```
