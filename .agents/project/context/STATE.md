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
        "summary": "文書構造・参照先、build/check、単体107件、Chromium smoke 2件と予実寸法・単票復帰2件を確認。既定ポート競合は検証用別ポートで解消。",
        "unverified": [],
        "verifiedRevision": "46e6f13e1d9ba75353cf2e121b29bbd8c42e9ce1",
        "review": "独立担当 /root/review が実base e353531 から head 46e6f13 までの全差分を確認。統合阻害指摘なし。",
        "highImpact": true
      },
      {
        "id": "002",
        "branch": "codex/2026-12-03_3/002-use-design-audit-in-reviews",
        "instruction": ".agents/project/plans/2026-12-03_3/002_use-design-audit-in-reviews.md",
        "revision": "4c12a1551eb4cac0916eee172acd814b2e265188",
        "authorization": null,
        "status": "ready",
        "summary": "参照・文書構造・差分と390pxカレンダー、予算寸法、単票復帰、共通シェル、非UIの適用例を確認。アプリ・テスト・設定が同一のためTask 001の共通検証と対象実ブラウザの結果を照合して再利用。",
        "unverified": [],
        "verifiedRevision": "05324be5c86e648bcfe4bdd850d99055426a8cd8",
        "review": "独立担当 /root/review が実base baef6e4からhead 05324beまでの全差分と指定の適用例を検証。統合阻害指摘なし。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
