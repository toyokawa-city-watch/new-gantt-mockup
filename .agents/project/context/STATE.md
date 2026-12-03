# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-02_7",
    "mode": "batch",
    "executor": "antigravity",
    "baseBranch": "day/2026-12-02_7",
    "baseSha": "5efb428e5f90c781133cbf27f2ba65a9d1edc2f9",
    "tasks": [
      {
        "id": "018",
        "branch": "codex/2026-12-02_7/018-unify-subtabs-controls-and-portal-user-density",
        "instruction": ".agents/project/plans/2026-12-02_7/018_unify-subtabs-controls-and-portal-user-density.md",
        "revision": "9613c726d9be068a43e12b4360e114e1234d7cc8",
        "authorization": null,
        "status": "ready",
        "summary": "build/check・単体106件・関連Playwright 15件成功。Chromium/Edge/WebKitでポータル2カラム、カレンダー1行日サマリとボタン重なり0、Inbox初期選択と重複バッジ解消、単票タブとコメント欄枠線撤去、ユーザー2ペイン、全6種単票の共通枠と820px狭幅を確認。",
        "unverified": [],
        "verifiedRevision": "9d8641e96b34aa9574d9d08cfab825fae8d8bdbc",
        "review": "独立レビュー担当が 5efb428e..9d8641e9 全差分を確認。タスク単票タブのsyncSegThumbG残存と.im-task-tabs間隔を修正後、阻害指摘なし。",
        "highImpact": true
      },
      {
        "id": "019",
        "branch": "codex/2026-12-02_7/019-budget-toolbar-cleanup-and-table-readability",
        "instruction": ".agents/project/plans/2026-12-02_7/019_budget-toolbar-cleanup-and-table-readability.md",
        "revision": "bee2d6dfb78feac8b9586c94918da52c3a1a11f0",
        "authorization": null,
        "status": "ready",
        "summary": "build/check・単体107件（決裁枠未設定TDD追加）・予算ブラウザテスト12件（overview/execution/completion/reconciliation/sheets）成功。Chromium/Edge/WebKitで下線サブタブ、1行セグメント、＋追加ドロップダウン、I-015/定常通信費の決裁枠残—表示と合計-60、月次予実1440px全17列収まりと空月1行化を確認。",
        "unverified": [],
        "verifiedRevision": "6cd27dc4a0c4ab941370d7940611faa1cb128cf2",
        "review": "独立レビュー担当が bae8d35d..6cd27dc4 全差分を確認。決裁枠未設定の集計、空月3状態契約、単票スライスと権限に阻害指摘なし。",
        "highImpact": true
      },
      {
        "id": "020",
        "branch": "codex/2026-12-02_7/020-gantt-and-activity-toolbar-column-polish",
        "instruction": ".agents/project/plans/2026-12-02_7/020_gantt-and-activity-toolbar-column-polish.md",
        "revision": "06803dd0b8f4995916ead729c6734f89bfa6d712",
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
    "nextTask": "020",
    "stop": null
  }
}
```
