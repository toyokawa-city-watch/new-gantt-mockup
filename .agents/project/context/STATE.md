# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-02_1",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-12-02_1",
    "baseSha": "fe3faa419118639e01400c68591965ead632eb3c",
    "tasks": [
      {
        "id": "001",
        "branch": "codex/2026-12-02_1/001-unified-header-and-fullscreen-settings",
        "instruction": ".agents/project/plans/2026-12-02_1/001_unified-header-and-fullscreen-settings.md",
        "revision": "6d0d8a70630dae9def985ee33525df6d6a297d76",
        "authorization": null,
        "status": "ready",
        "summary": "build/check・単体79件。Chromium・Edge・WebKitで各2件成功。全タブ・旧通知ルート・設定保存・ガイド・権限・820pxタッチ表示。B05は3エンジンで確認。Edge 820pxでガント・設定を目視。iPad実機は未使用。",
        "unverified": [],
        "verifiedRevision": "d9dd9058de7fd8c24e34a78660a95d4a7e1915c7",
        "review": "/root/review001。fe3faa4から全差分を独立レビューし、04bc8c9で阻害指摘なし。d9dd905はテスト時間枠のみの変更。",
        "highImpact": true
      },
      {
        "id": "002",
        "branch": "codex/2026-12-02_1/002-home-portal-self-and-managed-overview",
        "instruction": ".agents/project/plans/2026-12-02_1/002_home-portal-self-and-managed-overview.md",
        "revision": "b96bfb675e61c43b12874066f30d666e579c0ab4",
        "authorization": null,
        "status": "ready",
        "summary": "build/check・単体81件。ChromiumとEdgeの受入各2件成功。Inboxと単票からの差し戻し、再提出と再着手、全て既読後の検収待ち、権限切替、非公開PJの除外、3画面の部署総額100万円を確認。Edgeでポータルを目視。",
        "unverified": [],
        "verifiedRevision": "112eccdf0f092c5cba7696a061687dd9e8c3dae2",
        "review": "/root/review001。0327665から112eccdまでの全差分を独立確認。非公開活動と年度ラベルを修正後、阻害なし。実績3000万円・着地2億8000万円がポータルとユニット単票で一致することをChromiumで独立確認。",
        "highImpact": true
      },
      {
        "id": "003",
        "branch": "codex/2026-12-02_1/003-user-tab-and-group-user-sheets",
        "instruction": ".agents/project/plans/2026-12-02_1/003_user-tab-and-group-user-sheets.md",
        "revision": "a189d400935ec51867ea12b66b4c7953dfc835d6",
        "authorization": null,
        "status": "ready",
        "summary": "build/check・単体83件。Chromium・Edge各2件。登録と複数所属、ロール変更、再読込、担当者候補と部署フィルタ、全社権限の分離、所属なし、自部署閲覧、グループ予算一致、他者単票の非公開マスクを確認。Edgeで両単票を目視。",
        "unverified": [],
        "verifiedRevision": "b92fc909d797db214887409d76bd3b703e396000",
        "review": "/root/review001。81c1553からb92fc90の全差分を独立確認。全社権限・所属解除・範囲外表示の指摘を解消し阻害なし。関連モデル8件とChromiumも独立確認。",
        "highImpact": true
      },
      {
        "id": "004",
        "branch": "codex/2026-12-02_1/004-home-calendar-single-column-and-instant-actuals",
        "instruction": ".agents/project/plans/2026-12-02_1/004_home-calendar-single-column-and-instant-actuals.md",
        "revision": "d07860aa048f3ea28c1f32dfb6b2f5c11dc867e9",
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
    "nextTask": "004",
    "stop": null
  }
}
```
