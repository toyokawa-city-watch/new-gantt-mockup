# STATE

承認済み実行の範囲と再開点。更新は `node scripts/workflow.mjs` で行う。`ready` はローカルでの完了記録。GitHubのCIと統合、Sitesの配信は実サービスを確認する。

```json
{
  "version": 1,
  "run": {
    "batch": "2026-12-02",
    "mode": "batch",
    "executor": "codex",
    "baseBranch": "day/2026-12-02",
    "baseSha": "3ef73cad56c1e4028ddf71e86c82f70258681979",
    "tasks": [
      {
        "id": "001",
        "branch": "codex/2026-12-02/001-budget-revisions",
        "instruction": ".agents/project/plans/2026-12-02/001_budget-revisions.md",
        "revision": "d11c15ec2ff9d58f6e0af0fd6df829159937e083",
        "authorization": null,
        "status": "ready",
        "summary": "build・check・単体61件成功。Chromium と WebKit で承認500万円、改名後の現在480万円、差20万円、修正予算を別版として比較。単体で閲覧不可へ移動した根拠の除外と外部配分を確認。",
        "unverified": [],
        "verifiedRevision": "73615bcf7f5fff62850dad200056c9f15c8ead4d",
        "review": "/root/review001 が 73615bc を独立再レビュー。権限・外部依存と支払・旧版互換を修正し、阻害指摘なし。",
        "highImpact": true
      },
      {
        "id": "002",
        "branch": "codex/2026-12-02/002-budget-templates",
        "instruction": ".agents/project/plans/2026-12-02/002_budget-templates.md",
        "revision": "d95450171fdf73efc5f2a70ee1a57ede50181725",
        "authorization": null,
        "status": "ready",
        "summary": "build・check・単体64件成功。Chromium で翌年度コピー・新ID・外部依存・担当/基準日/単価・再読込・仮登録ID保持と既存の仮登録関係公開の回帰2件を確認。",
        "unverified": [],
        "verifiedRevision": "8b16def5e92d56e533e6debf07e0741c319aafc7",
        "review": "/root/review002 が 8b16def を独立再レビュー。仮登録ID、移動後権限、範囲外の親を確認し阻害指摘なし。",
        "highImpact": true
      },
      {
        "id": "003",
        "branch": "codex/2026-12-02/003-recurring-budgets",
        "instruction": ".agents/project/plans/2026-12-02/003_recurring-budgets.md",
        "revision": "84a88e35ebab6a46492cef5670330fdde989185b",
        "authorization": null,
        "status": "ready",
        "summary": "build・check・単体68件、Chromium 3件成功。年枠120万円・見込132万円・確定10万円、12件の同一ID、保存容量エラー。庁舎改修は検収・確定480万円・版比較・翌年度コピーを確認。4年度8固定版の保存1,319,215 bytes、保存35.1ms、再読込2,630ms、取り消し21.4ms（1回）。",
        "unverified": [],
        "verifiedRevision": "5398e526612d8153238cde0766d631926464012b",
        "review": "/root/review003 が 5398e52 を独立再レビューし、阻害指摘なし。",
        "highImpact": true
      },
      {
        "id": "004",
        "branch": "codex/2026-12-02/004-version-summary-and-gantt-links",
        "instruction": ".agents/project/plans/2026-12-02/004_version-summary-and-gantt-links.md",
        "revision": "2f02069283513dd1c3200b38cebc733e1a6abd76",
        "authorization": null,
        "status": "ready",
        "summary": "build・check・単体71件成功。最終4e6ee66でChromium・WebKit・Edgeの操作6件と庁舎改修の再確認1件成功。両エンジンで現在480万円・ドラフト490万円・固定版500万円、既存1件に300万円と実績0円、予算階層・一社一括の回帰を確認。iPad Safari実機未使用。",
        "unverified": [],
        "verifiedRevision": "4e6ee66237ad8f9fd387699665fe9438ee771488",
        "review": "/root/review004。未配賦を含む確定実績、承認時階層、末尾マーカーとWebKitのEscape取消を修正し、4e6ee66の独立再レビューで阻害指摘なし。",
        "highImpact": true
      }
    ],
    "currentTask": null,
    "nextTask": null,
    "stop": null
  }
}
```
