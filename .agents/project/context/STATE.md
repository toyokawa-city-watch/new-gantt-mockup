# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-02_4",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-12-02_4",
    "baseSha": "188595774a43a589ef573004af692b3b069f8f38",
    "tasks": [
      {
        "id": "011",
        "branch": "codex/2026-12-02_4/011-budget-five-object-model-and-reservation-rollup",
        "instruction": ".agents/project/plans/2026-12-02_4/011_budget-five-object-model-and-reservation-rollup.md",
        "revision": "0567129576d350691aa4f7624a19b601f5fb1694",
        "authorization": null,
        "status": "in_progress",
        "summary": null,
        "unverified": [],
        "verifiedRevision": null,
        "review": null,
        "highImpact": false
      },
      {
        "id": "012",
        "branch": "codex/2026-12-02_4/012-budget-overview-and-monthly-matrix-views",
        "instruction": ".agents/project/plans/2026-12-02_4/012_budget-overview-and-monthly-matrix-views.md",
        "revision": "4a6809e7e063560269cf690e46ff9458bb52dfb8",
        "authorization": null,
        "status": "planned",
        "summary": null,
        "unverified": [],
        "verifiedRevision": null,
        "review": null,
        "highImpact": false
      },
      {
        "id": "013",
        "branch": "codex/2026-12-02_4/013-budget-execution-list-bundling-and-csv-import",
        "instruction": ".agents/project/plans/2026-12-02_4/013_budget-execution-list-bundling-and-csv-import.md",
        "revision": "9a43f2582ced4fd21d5dfa3884bbe981a116c488",
        "authorization": null,
        "status": "planned",
        "summary": null,
        "unverified": [],
        "verifiedRevision": null,
        "review": null,
        "highImpact": false
      }
    ],
    "currentTask": "011",
    "nextTask": "011",
    "stop": null
  }
}
```
