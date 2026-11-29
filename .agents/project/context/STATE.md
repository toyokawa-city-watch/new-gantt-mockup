# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-02",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-12-02",
    "baseSha": "3ef73cad56c1e4028ddf71e86c82f70258681979",
    "tasks": [
      {
        "id": "001",
        "branch": "codex/2026-12-02/001-budget-revisions",
        "instruction": ".agents/project/plans/2026-12-02/001_budget-revisions.md",
        "revision": "d11c15ec2ff9d58f6e0af0fd6df829159937e083",
        "authorization": null,
        "status": "in_progress",
        "summary": null,
        "unverified": [],
        "verifiedRevision": null,
        "review": null,
        "highImpact": false
      },
      {
        "id": "002",
        "branch": "codex/2026-12-02/002-budget-templates",
        "instruction": ".agents/project/plans/2026-12-02/002_budget-templates.md",
        "revision": "d95450171fdf73efc5f2a70ee1a57ede50181725",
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
        "branch": "codex/2026-12-02/003-recurring-budgets",
        "instruction": ".agents/project/plans/2026-12-02/003_recurring-budgets.md",
        "revision": "84a88e35ebab6a46492cef5670330fdde989185b",
        "authorization": null,
        "status": "planned",
        "summary": null,
        "unverified": [],
        "verifiedRevision": null,
        "review": null,
        "highImpact": false
      },
      {
        "id": "004",
        "branch": "codex/2026-12-02/004-version-summary-and-gantt-links",
        "instruction": ".agents/project/plans/2026-12-02/004_version-summary-and-gantt-links.md",
        "revision": "2f02069283513dd1c3200b38cebc733e1a6abd76",
        "authorization": null,
        "status": "planned",
        "summary": null,
        "unverified": [],
        "verifiedRevision": null,
        "review": null,
        "highImpact": false
      }
    ],
    "currentTask": "001",
    "nextTask": "001",
    "stop": null
  }
}
```
