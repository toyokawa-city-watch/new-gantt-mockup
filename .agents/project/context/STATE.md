# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-11-29",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-11-29",
    "baseSha": "7c28985ed8dc4a3651b7a0cc468f009c6a819a1c",
    "tasks": [
      {
        "id": "001",
        "branch": "codex/2026-11-29/001-budget-state",
        "instruction": ".agents/project/plans/2026-11-29/001_budget-state.md",
        "revision": "b1fb5de6ff99a9b3de778dbae75f131672454f98",
        "authorization": null,
        "status": "ready",
        "summary": "build・単体25件・check合格。Chromium と WebKit で、チケットなし500万円の固定版、改名、ドラフトの再読込・破棄、上書き確認、仮バージョン本登録時の予算の保持を各2件確認。",
        "unverified": [],
        "verifiedRevision": "7125f108c6e9e08803a16b02f0d1b2a7c18f173f",
        "review": "独立レビュー /root/review001。予算のみの仮登録の上書き確認と他の変更を本登録した場合の未反映見積保持を修正・再確認し合格。",
        "highImpact": true
      },
      {
        "id": "002",
        "branch": "codex/2026-11-29/002-budget-rollup",
        "instruction": ".agents/project/plans/2026-11-29/002_budget-rollup.md",
        "revision": "72fcc8b1dd717fd99338b76eb5e0f31552bd6778",
        "authorization": null,
        "status": "ready",
        "summary": "build・単体28件・check合格。ChromiumとWebKitで親子作成・カード編集・循環拒否と480／490／500万円を確認。Edge 158でキーボード行メニューから集計を開き、直接額・配下合計・根拠の表示を目視確認。",
        "unverified": [],
        "verifiedRevision": "8c5ae131e45a4a050ad31334228a7cac8935c6e3",
        "review": "独立レビュー /root/review001。大きい合計の円精度と担当者別の階層順に対する指摘を修正し、再レビュー合格。",
        "highImpact": true
      },
      {
        "id": "003",
        "branch": "codex/2026-11-29/003-budget-views",
        "instruction": ".agents/project/plans/2026-11-29/003_budget-views.md",
        "revision": "c10f7ce47649e2c1d7d7e96ca349859e48a87ffa",
        "authorization": null,
        "status": "ready",
        "summary": "build・単体31件・check合格。ChromiumとWebKitの予算回帰各5件で、ガント・予実表・単票の資料と480／490／500万円の再読込、権限・容量不足を確認。Chromium既存回帰4件とEdge 158の予実表・資料欄の目視も合格。",
        "unverified": [],
        "verifiedRevision": "70eb4bf230f0a66740a5b981492fc4f0de91d4f5",
        "review": "独立レビュー /root/review001。表示範囲の書き出しと失敗時のドラフト保持・現在への遷移・成功表示に対する指摘を解消。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
