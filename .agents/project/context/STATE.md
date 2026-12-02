# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-02_5",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-12-02_5",
    "baseSha": "bc2c5dcfe56598bd2bef0f9af702cee70ac022ab",
    "tasks": [
      {
        "id": "014",
        "branch": "codex/2026-12-02_5/014-budget-task-completion-lock-and-redblack-correction",
        "instruction": ".agents/project/plans/2026-12-02_5/014_budget-task-completion-lock-and-redblack-correction.md",
        "revision": "80bf5130972e735b5b9804aebf6370fcfce5c1f0",
        "authorization": null,
        "status": "ready",
        "summary": "build/checkと単体107件成功。Chromium・Edgeで執行一覧、単票、ガント、Inbox、取消と再読込を確認。#822の11月171万円、12月以降684万円、締め実績1,141万円を検算し、#804の月またぎドラッグで7月計上と赤黒訂正を確認。",
        "unverified": [],
        "verifiedRevision": "bdec1a4e4f033bad0b7439fc7ef19e28a315fcd2",
        "review": "/root/review が実base bc2c5dcから全差分を確認。状態・ID・定常推計の保護、再確定時の期日連動、再束ね・権限とガント実ドラッグを再確認後、阻害指摘なし。",
        "highImpact": true
      },
      {
        "id": "015",
        "branch": "codex/2026-12-02_5/015-budget-obic-reconciliation-and-simulation-compare",
        "instruction": ".agents/project/plans/2026-12-02_5/015_budget-obic-reconciliation-and-simulation-compare.md",
        "revision": "afb5e6ea75bcf3b5fca1741a6f3e8ed0efb37aea",
        "authorization": null,
        "status": "ready",
        "summary": "build/check、単体110件、Chromium/EdgeでOBIC差異の未締め除外・調整の冪等性、試算・CSV・スナップショット・履歴・権限と再読込を確認。執行一覧回帰各3件成功。",
        "unverified": [],
        "verifiedRevision": "90c4b006f003c2994f939ca16959d2b179741736",
        "review": "/root/review が実base e55388c から全差分を確認。定常推計二重計上、履歴キー継続、試算スナップショットの操作者分離、編集不可・未登録の内訳を修正し、90c4b00の最終差分に阻害指摘なし。",
        "highImpact": true
      },
      {
        "id": "016",
        "branch": "codex/2026-12-02_5/016-unified-sheets-budget-slice",
        "instruction": ".agents/project/plans/2026-12-02_5/016_unified-sheets-budget-slice.md",
        "revision": "c73c605888fda086049f607467d2fbb189a10c15",
        "authorization": null,
        "status": "ready",
        "summary": "build/check・単体112件。Chromium・Edge・WebKitで5種単票、820px枠、共有カードOBIC、編集・確定と一覧/ガント/ポータル反映、PJ集計軸と戻る、CSV範囲、閲覧・非公開、再読込を確認。Edgeの820pxでOBICとPJ利用者を目視。iPad実機未使用。",
        "unverified": [],
        "verifiedRevision": "a9c5a40b2b17d981a89823785d5a77795e886c3f",
        "review": "/root/review が実base dd70fd9 から全差分を確認。関連タスク更新、予算ビュー/集計軸の復元、単票CSVの範囲制約を修正し、a9c5a40 の最終差分に阻害指摘なし。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
