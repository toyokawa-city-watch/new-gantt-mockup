# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-03",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-12-03",
    "baseSha": "762f961173822a063db408ef2e0b99be4131983f",
    "tasks": [
      {
        "id": "001",
        "branch": "codex/2026-12-03/001-version-sheet",
        "instruction": ".agents/project/plans/2026-12-03/001_version-sheet.md",
        "revision": "ce04716cb82c536f44f3d5e0f681548ba7dfa8b6",
        "authorization": null,
        "status": "ready",
        "summary": "build/check・単体73件。Chromium対象7件、Edge対象4件と820pxの画面目視・閲覧専用の権限制御、WebKit新規受入3件が成功。PC・iPad相当で単票外枠と中心が1 CSS px以内。iPad実機は未使用。",
        "unverified": [],
        "verifiedRevision": "df537b6918f39ad40d88220b55f9580fbeec65bd",
        "review": "/root/review001。実際のbaseから全差分を確認し、既存予算テストの導線・画面内のエラー・フォーカス・タッチ受入を修正後、df537b6の再レビューで阻害指摘なし。",
        "highImpact": true
      },
      {
        "id": "002",
        "branch": "codex/2026-12-03/002-monthly-cancellation",
        "instruction": ".agents/project/plans/2026-12-03/002_monthly-cancellation.md",
        "revision": "f7ce131a5082587be2965f889a33ea55129e2926",
        "authorization": null,
        "status": "ready",
        "summary": "build/check・単体74件・Chromium/Edgeの取消後改定と再読込が成功。10月12万・年見込132万・実績60万・残見込72万円。取消なし130万円、訂正・全額返金・別確定・履歴を単体で確認。予算タブとの照合は依存Task 003で実施。",
        "unverified": [],
        "verifiedRevision": "4800f993d11a9beb46a58ecf657981ca5c0cf266",
        "review": "/root/review001。47d0eddから4800f99の全差分を独立確認し、阻害指摘なし。関連単体9件も成功。",
        "highImpact": true
      },
      {
        "id": "003",
        "branch": "codex/2026-12-03/003-budget-calendar",
        "instruction": ".agents/project/plans/2026-12-03/003_budget-calendar.md",
        "revision": "49d8fbfa8464279b43c533834759b8bde3586db0",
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
        "branch": "codex/2026-12-03/004-budget-scenarios",
        "instruction": ".agents/project/plans/2026-12-03/004_budget-scenarios.md",
        "revision": "c7afd7f1bf2aefa5396ab1a68274cb21a9c091bd",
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
    "nextTask": "003",
    "stop": null
  }
}
```
