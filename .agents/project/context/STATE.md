# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-03_4",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-12-03_4",
    "baseSha": "75f2d4b73bc0ac2ad426a5d91b2f4570fbb60efc",
    "tasks": [
      {
        "id": "001",
        "branch": "codex/2026-12-03_4/001-design-audit-observations-and-ui-rules",
        "instruction": ".agents/project/plans/2026-12-03_4/001_design-audit-observations-and-ui-rules.md",
        "revision": "8c937d59390728b239c667bb913d17f3cd36957c",
        "authorization": null,
        "status": "ready",
        "summary": "文書構造・参照先、同名別月・該当0件・バッジ4/0件の判定例を確認。390px Chromiumで活動表340px/47.09px、ガイドの起点復帰、活動記録への戻りのクリック遮蔽、単票題名欄の四隅6pxを観測。既存の画面指摘は_5で修正。",
        "unverified": [],
        "verifiedRevision": "219a41632c5c80878d1775f4b9c67ba905bd2751",
        "review": "独立担当 /root/review が75f2d4bから219a416の全差分、適用例と既存ゲートを確認。統合阻害指摘なし。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
