# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-03_2",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-12-03_2",
    "baseSha": "762a820e8c0338f5416ff0e51db4d0e7f7c0ca61",
    "tasks": [
      {
        "id": "001",
        "branch": "codex/2026-12-03_2/001-calendar-narrow-controls",
        "instruction": ".agents/project/plans/2026-12-03_2/001_calendar-narrow-controls.md",
        "revision": "f02d6a90aa4141a56d0a824f50a397a0f9a5c7cf",
        "authorization": null,
        "status": "ready",
        "summary": "build/check、単体107件、Chromium 6件とWebKit 390pxの回帰成功。390pxの週移動、実績切替、活動登録、820pxのタッチ着地と保存時刻、デスクトップの週表示とドラッグを確認。",
        "unverified": [],
        "verifiedRevision": "f50409046a08c61708b9ea925a7d3e29f9a5d67f",
        "review": "/root/review が実base 762a820以降の全実装・生成物・最終回帰差分を照合。狭幅下段化、820/desktop、タッチとWebKitの保証を確認し統合阻害指摘なし。",
        "highImpact": true
      },
      {
        "id": "002",
        "branch": "codex/2026-12-03_2/002-shell-navigation-narrow",
        "instruction": ".agents/project/plans/2026-12-03_2/002_shell-navigation-narrow.md",
        "revision": "44c32412364879c66bd6e889fc9c4dd0b4b38e39",
        "authorization": null,
        "status": "ready",
        "summary": "build/check、単体107件。最終差分でChromium・WebKitの390/561px一行表示、キーボード・ポインター、権限と画面、390/820/1440pxのガイド・設定を確認。",
        "unverified": [],
        "verifiedRevision": "00f76542acea191de1eb2a53558136b602df20b2",
        "review": "/root/review が実base 94d1e77から全差分を確認。561pxの折返しと狭幅時の印刷非表示を修正して再確認し、実質指摘なし。",
        "highImpact": true
      },
      {
        "id": "003",
        "branch": "codex/2026-12-03_2/003-budget-narrow-toolbar",
        "instruction": ".agents/project/plans/2026-12-03_2/003_budget-narrow-toolbar.md",
        "revision": "69884392754bb7a65eeda9fe2b9ea56eb5fabeb3",
        "authorization": null,
        "status": "ready",
        "summary": "build/check、単体107件。Chromium 3件・WebKit 1件。390pxの全5ビュー、追加・権限、表内横送りと識別列、820/1440pxの部署・ビュー・金額単位を確認。",
        "unverified": [],
        "verifiedRevision": "18bca168851941708deaab2008d68d65729b6cea",
        "review": "/root/review が実base 317b17a以降の全差分を独立照合。820/1440の部署・ビューと390固定列の根拠を追加し、指摘の表横位置リセット後にChromium再確認成功。",
        "highImpact": true
      },
      {
        "id": "004",
        "branch": "codex/2026-12-03_2/004-gantt-narrow-plan-actions",
        "instruction": ".agents/project/plans/2026-12-03_2/004_gantt-narrow-plan-actions.md",
        "revision": "d6d25d4efa1957c08b63a8821068a466962cc451",
        "authorization": null,
        "status": "ready",
        "summary": "build/check、単体107件。Chromium/WebKitで390pxの履歴保存と通知後の各スクロール位置、履歴一覧を確認。Chromiumで820/1440pxの比較・ドラフトと820pxの関連タッチ回帰も確認。",
        "unverified": [],
        "verifiedRevision": "d8f43043303f01f9c83a660c6b25c4589cbf6f2b",
        "review": "/root/review が実base a109530以降の全差分を確認。resize購読の寿命、WebKitの保存通知後の行位置と最終回帰を再確認し阻害指摘なし。",
        "highImpact": true
      },
      {
        "id": "005",
        "branch": "codex/2026-12-03_2/005-budget-overview-table-density",
        "instruction": ".agents/project/plans/2026-12-03_2/005_budget-overview-table-density.md",
        "revision": "c56e3611d2044647de150e90445775767a23c50c",
        "authorization": null,
        "status": "ready",
        "summary": "build/check、単体107件。Chromium・WebKitで1440/1920pxの金額列・明細行、長文の全文とフォーカス、390/820pxの識別列、高桁円表示を実測し、金額と集計を照合。",
        "unverified": [],
        "verifiedRevision": "340eb435ae5881b01c7ef416e1ddcec7ded29d2e",
        "review": "/root/review が実base 3602ee3の全差分を独立レビュー。高桁円表示の幅を修正し、既存の単票・紐づけ・権限と最終回帰を確認。阻害指摘なし。",
        "highImpact": true
      },
      {
        "id": "006",
        "branch": "codex/2026-12-03_2/006-user-sheet-return-focus",
        "instruction": ".agents/project/plans/2026-12-03_2/006_user-sheet-return-focus.md",
        "revision": "28131f99ef0c64e06a2c250d1983b6557c2e4166",
        "authorization": null,
        "status": "ready",
        "summary": "build/check、単体107件。Chromium/WebKitで一覧とEscape・閉じる。Chromiumで選択・スクロール、単票間の戻りとポータル・ガント単票・操作ガイドを確認。",
        "unverified": [],
        "verifiedRevision": "6b32c8622b01096519fe9a522768f281096832be",
        "review": "/root/review が実base 49967d1以降の全差分を独立照合。ポータル最終段を修正・再確認し、権限変更時と再描画時も実質指摘なし。",
        "highImpact": true
      },
      {
        "id": "007",
        "branch": "codex/2026-12-03_2/007-inbox-tab-badge-width",
        "instruction": ".agents/project/plans/2026-12-03_2/007_inbox-tab-badge-width.md",
        "revision": "6b098ba4446dfee69a536b7838db66847077cea9",
        "authorization": null,
        "status": "ready",
        "summary": "build/check、単体107件。Chromium・WebKitの390pxで0/9/10件の矩形・隣接タブ・名前と選択、1440pxのキーボード往復、Chromiumで検収・差し戻しを確認。",
        "unverified": [],
        "verifiedRevision": "218df194d51fd351b3c9c91274e6117e992f3a2e",
        "review": "/root/review が実base ba5be3d以降の全差分を独立確認。既読・表示・選択・アクセシブル名および幅の条件を照合し阻害指摘なし。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
