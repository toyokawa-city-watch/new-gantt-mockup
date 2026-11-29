# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-02",
    "mode": "normal",
    "executor": "codex",
    "baseBranch": "main",
    "baseSha": "b02c9616a3f741d7727853325e92b85a1cd0f982",
    "tasks": [
      {
        "id": "005",
        "branch": "codex/2026-12-02/005-budget-verification-samples",
        "instruction": ".agents/project/plans/2026-12-02/005_budget-verification-samples.md",
        "revision": "b63f63738eeb450ad7807bd6b468646ca92cdb8c",
        "authorization": null,
        "status": "ready",
        "summary": "build・check・単体73件成功。ChromiumとEdge 各6件で4例のREADME入口、再読込、旧保存移行、権限、既存 #8801/#8811 を確認。480/490/500万円、10月改定後132万円・確定60万円、#8872の300万円・確定0円、コピーの旧決裁・証憑・実績の除外を確認。",
        "unverified": [],
        "verifiedRevision": "f236dd68730a888aad665c27995de1f4e8a28286",
        "review": "/root/review005。既存履歴優先・同名/保存参照衝突・既存支払の回帰を修正し、f236dd6 を独立再レビューして阻害指摘なし。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
