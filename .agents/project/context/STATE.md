# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-03_5",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-12-03_5",
    "baseSha": "18d38ec5d24721e2c446e4b0d2ff610a1671a751",
    "tasks": [
      {
        "id": "001",
        "branch": "codex/2026-12-03_5/001-text-input-square-corners",
        "instruction": ".agents/project/plans/2026-12-03_5/001_text-input-square-corners.md",
        "revision": "048c3f2c92f318f53e4ce9dff6d2b7ad41bfafa6",
        "authorization": null,
        "status": "ready",
        "summary": "build/check、単体107、Chromiumの通常幅5画面の四隅と保存、390px別テーマの取消・フォーカス、直接見込額5px、WebKitの390px別テーマを確認。",
        "unverified": [],
        "verifiedRevision": "675d02dddfe33eb7bdafe7d14c8c1908ffc1e799",
        "review": "独立担当 /root/review が実base 18d38ecから全差分を照合。数値入力の対象外違反を675d02dで修正し、再レビューで阻害指摘なし。",
        "highImpact": true
      },
      {
        "id": "002",
        "branch": "codex/2026-12-03_5/002-activity-navigation-and-settings-focus",
        "instruction": ".agents/project/plans/2026-12-03_5/002_activity-navigation-and-settings-focus.md",
        "revision": "dfbd7886b8cb5f77130599b7585d66eb1b970335",
        "authorization": null,
        "status": "ready",
        "summary": "build/checkと単体107件。Chromiumで対象2件と周辺2件、WebKitで狭幅の対象2件が成功。WebKit追加の周辺2件は各時間上限で未完了、Chromiumでは成功。",
        "unverified": [],
        "verifiedRevision": "f1d8304d49225c8310289b447a4f3727abdfff1e",
        "review": "独立担当 /root/review がb77a3a0からd49b3d7の全差分・起点管理・CSS範囲・生成物を確認。阻害指摘なし。その後は同じテストの時間上限のみ変更。",
        "highImpact": true
      },
      {
        "id": "003",
        "branch": "codex/2026-12-03_5/003-budget-row-hierarchy",
        "instruction": ".agents/project/plans/2026-12-03_5/003_budget-row-hierarchy.md",
        "revision": "8e5b8b55de0d3011436b19c4e23993a8a17aa138",
        "authorization": null,
        "status": "ready",
        "summary": "build/checkと単体107件。Chromiumで390pxのI-014、B-101/L-141とB-104、固定列、見出しとの関連、キーボード単票、金額、狭幅、非公開、5単票の回帰計5件成功。",
        "unverified": [],
        "verifiedRevision": "29c7bac2de8550beb4c55f8c13e1b98585e34982",
        "review": "独立担当 /root/review が5706c8cから29c7bacの全差分、親子関係、単票、権限と生成物を照合。阻害指摘なし。",
        "highImpact": true
      },
      {
        "id": "004",
        "branch": "codex/2026-12-03_5/004-execution-selection-filter-and-month",
        "instruction": ".agents/project/plans/2026-12-03_5/004_execution-selection-filter-and-month.md",
        "revision": "88a88369a929e6bdb7343aabf7e062aa463dff09",
        "authorization": null,
        "status": "ready",
        "summary": "build/check、単体107件、Chromiumの執行・登録区分と権限・親子一覧3件。別ビュー往復、別月の同名行、同月のまとめ・異月拒否、日付と再読込値、登録後のフォーカスを確認。",
        "unverified": [],
        "verifiedRevision": "c9a223f085ebb01d60e0bbbe45fcdb925f2a8d29",
        "review": "独立担当 /root/review がd70d973からec8f02fの全差分を確認。再描画後のフォーカス指摘を修正し、c9a223fで再レビュー・再現成功。",
        "highImpact": true
      },
      {
        "id": "005",
        "branch": "codex/2026-12-03_5/005-inbox-and-gantt-empty-states",
        "instruction": ".agents/project/plans/2026-12-03_5/005_inbox-and-gantt-empty-states.md",
        "revision": "9869f8210af44347a8212a21d83815316ff2f0e2",
        "authorization": null,
        "status": "ready",
        "summary": "build/check、単体107、ChromiumでInboxの未読幅/直接閲覧/下書き/失敗・取消・執行確定、ガントの未割当0件・未絞り込み0件・狭幅履歴保存を確認。集計値は絞り込み前後で一致。",
        "unverified": [],
        "verifiedRevision": "b274fcd6597c4e9037fd6bfa9bfe3b6168f988d3",
        "review": "独立担当 /root/review が28b333cからcae5972を確認。未読の直接閲覧とフィルタなし0件構成行の指摘をbd905cbで解消し再レビュー済み。b274fcdは確定後の回帰のみ。",
        "highImpact": true
      },
      {
        "id": "006",
        "branch": "codex/2026-12-03_5/006-issue-budget-badge",
        "instruction": ".agents/project/plans/2026-12-03_5/006_issue-budget-badge.md",
        "revision": "74f785d1eb98027b0aa0d8e0408493adac147a3c",
        "authorization": null,
        "status": "ready",
        "summary": "build/check、単体107件。390px Chromium・WebKitで#822の4件、ホバー・Tab・説明・タブ位置、0件と開閉を確認。Chromiumで確定と既存単票の周辺6件成功。",
        "unverified": [],
        "verifiedRevision": "4c8d7613250519e9780705f572f2a7d5e4d23a25",
        "review": "独立担当 /root/review が439e41fから56dd384の全差分・権限・表示を確認。阻害指摘なし。4c8d761は位置比較前のテストスクロールのみ。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
