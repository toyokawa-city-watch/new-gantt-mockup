# PRと配信の運用

| 種類 | 経路 | 統合 |
|---|---|---|
| 新規指示書の保存 | `plan/<batch-id>-<slug>` → `main` | 指示書範囲と文書CIを確認後、AIが統合可。実装は明示依頼で始める。 |
| 通常 | 最新 `main` → `codex/<batch-id>/<ID>-<slug>` → `main` | Ready PRの最新CI・受入・必要レビューを確認し、headを指定してsquash。 |
| バッチ内のTask | 同期した `day/<batch-id>` → Task branch → `day/<batch-id>` | Taskごとに同じgateで統合し、dayを同期して次へ進む。 |
| バッチの日付PR | `day/<batch-id>` → `main` | 最新mainを含む日付総差分で検証。Ready PRの最新CI確認後、利用者の手動統合待ち。 |
| 初回基盤導入 | 専用Task branch → `main` | 利用者が手動統合する。 |

最新ref、dirty、既存PR、GitHubで有効な必須チェックと権限をpreflightで確認する。個別Taskを順次指定された場合は、その都度最新版のmainから通常モードで進める。バッチは一括実行の明示がある場合に選び、dayを最新mainから作る。branch protection、ルールセット、公開範囲の変更には別途指示が必要。

## 影響と確認

- 文書の分類はGitのbase/head差分を使う。指示書と索引だけなら文書検査。生成入力、コード、テスト、設定、判断不能は共通検査。削除・rename双方を確認する。検査前の作業差分は `npm run verify:docs`、コミット済みの文書PRは `--base <SHA> --head <SHA>` で比較する。文書構造だけを検査する入口は `node scripts/check_context_contract.mjs`。
- UIは共通検査とEdge等で対象と周辺を操作。機能変更は対象回帰を加える。操作互換に影響する変更はWebKitも選ぶ。保存・権限・集計・複数画面・ビルド・CI・workflowは高影響として該当する失敗条件と独立一名レビューを加える。
- PR本文は `Summary / Tests / Review / Context / Handoff / Delivery`。承認範囲、実行対象revision、コマンドと環境、結果、未確認、再開点を短く記す。GitHubのrun URLや配信記録は観測後に反映する。
- GitHubでは取得済みSHAを再利用し、同じ問い合わせを繰り返さない。CIは実行結果を短く照会し、失敗時に必要箇所のログを取得する。ポーリングは約60秒間隔、待機は既定で合計5分、原因を切り分けた再試行は既定で2回までを目安とする。
- 再開時はSTATEと実際のGit/GitHub・Sitesを照合。承認外・未確定、実質的なレビュー指摘、必須確認不能は停止理由と再開点を残す。統合後は実行者所有の統合済みブランチと一時資源のみ整理する。

統合の直前にPRの対象base・headとReady状態を再確認し、squash後に対象baseと親SHAを照合する。GitHubのsquash APIはhead条件を強制する。baseは読み取りと書き込みの間に競合する余地があるため、統合中の並行操作を避け、事後照合の不一致は配信前に解消する。

## 非公開Sites

既存の [New Gantt モックアップ](https://new-gantt-mockup.affablesouffle1.chatgpt.site) の公開範囲を維持する。既存Sitesの詳細・版・配信状態を正式なSites連携で取得できる場合は再利用する。既存環境が別のSitesソースリポジトリを使う場合は、GitHub mainの統合SHAと生成物のSHA-256を採取し、同じ内容を含むSitesソースのcommit SHAを別に記録する。照合対象は配信入口の `index.html` と `robots.txt`。生成物が一致し、他に配信入力の変更がなければ基盤導入時の再配信は省ける。

配信が必要なら、最新の統合済みmainで `npm run check` 後に `npm run build` を実行し、`dist/` の実体と追跡生成物を照合する。既存Siteの所有権・対象・現行アクセスを確認し、正式なソース連携で一致する版を保存して現在のアクセス設定で配信する。GitHub Actionsには配信権限を付与しない。deployment ID、版、URL、時刻、代表画面・配信物の照合範囲をPRに記録する。変換される成果物は、ソースcommit・保存版・実画面の対応を確認する。

外部状態の取得不能は `unknown`。配信権限や接続がなければ「main統合済み・未配信」、配信結果の照合が残れば「配信操作済み・未確認」と記録する。ロールバックはGitのrevertと同じ検証・配信手順で実施する。ブラウザ保存データの互換性・復元可否は保存形式変更時に検証する。
