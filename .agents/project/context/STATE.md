# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-02_2",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-12-02_2",
    "baseSha": "0f6e9992681e0aa2613d7598bbb90593885a7691",
    "tasks": [
      {
        "id": "005",
        "branch": "codex/2026-12-02_2/005-gantt-wide-timeline-and-remove-progress-rate",
        "instruction": ".agents/project/plans/2026-12-02_2/005_gantt-wide-timeline-and-remove-progress-rate.md",
        "revision": "e9c0218c66ef493bd1769599229d361ada9770d3",
        "authorization": null,
        "status": "ready",
        "summary": "build/check・単体85件。Chromium/Edge/WebKitで既定4列、列操作、クイック件数、右上トースト、バー単発クリックと日程変更を確認。1280pxで46.9%、1440pxで52.8%。Chromiumで仮登録とブロック操作を回帰確認。iPad実機は未使用。",
        "unverified": [],
        "verifiedRevision": "449efea46d8d9262605b4bac2a89ac75583ca9b5",
        "review": "/root/review005 が0f6e999から449efeaの全差分を独立確認。番号リンク、折り畳みと全選択、所属ユニットをまたぐ子、進捗の復命・書き出しを修正し阻害指摘なし。Chromium独立実測あり。",
        "highImpact": true
      },
      {
        "id": "006",
        "branch": "codex/2026-12-02_2/006-gantt-folder-transparent-project-filter",
        "instruction": ".agents/project/plans/2026-12-02_2/006_gantt-folder-transparent-project-filter.md",
        "revision": "375cf2212187b84bcc6bc01b8f3e4d46118f2ba9",
        "authorization": null,
        "status": "planned",
        "summary": null,
        "unverified": [],
        "verifiedRevision": null,
        "review": null,
        "highImpact": false
      },
      {
        "id": "007",
        "branch": "codex/2026-12-02_2/007-activity-routine-heatmap-and-remove-cost-link",
        "instruction": ".agents/project/plans/2026-12-02_2/007_activity-routine-heatmap-and-remove-cost-link.md",
        "revision": "f5c8c9c0eca2c60c74b10d9ca147c893ec757473",
        "authorization": null,
        "status": "planned",
        "summary": null,
        "unverified": [],
        "verifiedRevision": null,
        "review": null,
        "highImpact": false
      },
      {
        "id": "008",
        "branch": "codex/2026-12-02_2/008-inbox-home-integration-and-quick-review",
        "instruction": ".agents/project/plans/2026-12-02_2/008_inbox-home-integration-and-quick-review.md",
        "revision": "d4ba04448e99f82e6a2e6621ebd6fde27b8d5042",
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
    "nextTask": "006",
    "stop": null
  }
}
```
