# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-02_6",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-12-02_6",
    "baseSha": "04fa6a18371d440da1f7a3b1f103e099d2881732",
    "tasks": [
      {
        "id": "017",
        "branch": "codex/2026-12-02_6/017-replace-mock-test-data-and-reset-legacy",
        "instruction": ".agents/project/plans/2026-12-02_6/017_replace-mock-test-data-and-reset-legacy.md",
        "revision": "ab983efcee4f8904a46d21a829d7c5a1d3426bbe",
        "authorization": null,
        "status": "ready",
        "summary": "架空業務データ刷新と旧保存の一回限りの移行。build/checkおよび単体106件が成功。Chromium 82件、Edge 82件、WebKit 80件成功、既存のCDP専用2件はChromium系で成功。手動ブラウザで11月171万円、10月差異-2万円、調整後0円を確認。",
        "unverified": [],
        "verifiedRevision": "11a50605f9c247c30199e9ce73c2991c80511875",
        "review": "独立レビュー担当が移行・権限・予算と別タブ保存を確認。指摘された古いタブによる上書きと成功表示を修正し、再レビューで阻害指摘なし。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
