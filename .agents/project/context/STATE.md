# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-03_3",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-12-03_3",
    "baseSha": "e353531cd837dd66be8096db42a3306f46263a30",
    "tasks": [
      {
        "id": "001",
        "branch": "codex/2026-12-03_3/001-design-audit-skill",
        "instruction": ".agents/project/plans/2026-12-03_3/001_design-audit-skill.md",
        "revision": "27f30b4bbf832df5075dac6c14157b12f395631d",
        "authorization": null,
        "status": "ready",
        "summary": "文書構造・参照先・予実比較と単票復帰の適用例を確認。build/check、単体107件、別ポートでChromium smoke 2件が成功。",
        "unverified": [],
        "verifiedRevision": "20a7f0b96518e0df4f51759aeaeedc6b5bbabe87",
        "review": null,
        "highImpact": false
      },
      {
        "id": "002",
        "branch": "codex/2026-12-03_3/002-use-design-audit-in-reviews",
        "instruction": ".agents/project/plans/2026-12-03_3/002_use-design-audit-in-reviews.md",
        "revision": "4c12a1551eb4cac0916eee172acd814b2e265188",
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
