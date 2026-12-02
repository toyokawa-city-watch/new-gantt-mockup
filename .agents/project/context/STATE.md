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
        "status": "ready",
        "summary": "build/check・単体87件。Chromium/Edge各2件で4スコープ、フォルダと検索、選択済み、月次追加、保存ビューの再読込、操作者切替、非公開PJ除外、旧保存の部署直下ユニットを確認。",
        "unverified": [],
        "verifiedRevision": "f178709a854e0a35b3c81979219dfe86dd19bd09",
        "review": "/root/review005 が5ff4ef3からf178709の全差分を独立確認。組込みビュー範囲と旧保存移行を修正後、Chromiumで権限外の祖先、詳細条件AND、旧保存の直下タスクを確認して阻害指摘なし。",
        "highImpact": true
      },
      {
        "id": "007",
        "branch": "codex/2026-12-02_2/007-activity-routine-heatmap-and-remove-cost-link",
        "instruction": ".agents/project/plans/2026-12-02_2/007_activity-routine-heatmap-and-remove-cost-link.md",
        "revision": "f5c8c9c0eca2c60c74b10d9ca147c893ec757473",
        "authorization": null,
        "status": "ready",
        "summary": "build/check・単体89件。Chromium/Edgeで定常活動、0h表示件数、課全体比率、集中、本人先頭、週移動、個人カレンダー、非公開伏せ、Activity起点の原価非表示とB04を確認。Chromiumで従来の原価履歴・支払照合の回帰2件も成功。",
        "unverified": [],
        "verifiedRevision": "49d75c9c9fb2623e09bd087153bc809ad7e3359c",
        "review": "/root/review005 が2c86e88から49d75c9の全差分を独立確認。実績順と設定順の両立、閾値の丸め、個別記録の原価導線を修正し、独立Chromiumの再受入で阻害なし。",
        "highImpact": true
      },
      {
        "id": "008",
        "branch": "codex/2026-12-02_2/008-inbox-home-integration-and-quick-review",
        "instruction": ".agents/project/plans/2026-12-02_2/008_inbox-home-integration-and-quick-review.md",
        "revision": "d4ba04448e99f82e6a2e6621ebd6fde27b8d5042",
        "authorization": null,
        "status": "ready",
        "summary": "build/check・単体91件。Chromium/Edge各2件で既読後の要アクション、保存失敗、検収・差し戻しと再提出、3画面連携・再読込、3種の執行額確認キャンセルと明示確認の成功。Chromiumでポータル2件・ブロック5件も回帰確認。執行額入力と確定規約はTask 014。",
        "unverified": [],
        "verifiedRevision": "f77af924ede44a12dea9be399da985f50dcfbc4e",
        "review": "/root/review005 がadb72fcからf77af92の全差分を独立確認。処理済み表示、単票コメント、旧未読設定との互換を修正。Chromiumで権限外・保存失敗・再読込を確認し阻害なし。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
