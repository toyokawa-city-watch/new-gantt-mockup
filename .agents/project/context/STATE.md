# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-02_3",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-12-02_3",
    "baseSha": "0d4bbe638ea895225d5c8619a93f500ebdbbda5e",
    "tasks": [
      {
        "id": "009",
        "branch": "codex/2026-12-02_3/009-unified-sheet-shell-and-task-single-save",
        "instruction": ".agents/project/plans/2026-12-02_3/009_unified-sheet-shell-and-task-single-save.md",
        "revision": "ae400ff13c14ff030f4b93ee05d920d57be64bf5",
        "authorization": null,
        "status": "ready",
        "summary": "build/check、単体93件。Chromium・Edge・WebKitのPC/820px単票、B02/B03、差し戻し・再提出、保存失敗・再試行、執行額確認の取消・月次締済ロック、添付プレビュー、ユーザー単票往復。iPad実機は未使用。",
        "unverified": [],
        "verifiedRevision": "77b77e6725956ddf4658f951f4ff9a43ff8c826b",
        "review": "/root/review009 が day 0d4bbe6 から全差分を独立確認。修正後の製品コードを再レビューし、非公開差し戻し拒否・添付の閉じ方・CSVをChromiumで再現。追加阻害なし。以降はテストのlocatorのみ。",
        "highImpact": true
      },
      {
        "id": "010",
        "branch": "codex/2026-12-02_3/010-unit-and-project-sheets-fullwidth-gantt-and-members",
        "instruction": ".agents/project/plans/2026-12-02_3/010_unit-and-project-sheets-fullwidth-gantt-and-members.md",
        "revision": "e05a71703998554621e1e20e0075da50ce217dbe",
        "authorization": null,
        "status": "ready",
        "summary": "build/check、単体95件。Chromium・Edge・WebKitのPC/820px、メンバー追加・除外・ロールと役割メモ、再読込、閲覧拒否、二タブ上書きの拒否。右クリック編集と子追加、B02/B03、予算カードと資料、WebKitタップを回帰確認。Edgeでガントとユーザー表を目視。iPad実機は未使用。",
        "unverified": [],
        "verifiedRevision": "d9d4a70f6a3ec4f49fd2316f81e3c040a77d4510",
        "review": "/root/review009。実base 3381dc4 から全差分を確認。別タブの名簿競合、別操作者のUndo、閲覧ロール、旧所属タスクを修正して独立再現。最終CSS差分を含め阻害指摘なし。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
