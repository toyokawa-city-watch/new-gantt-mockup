# New Gantt モックアップ開発
既存 v72 の動作・iframe 境界・スクリプト実行順を維持したビルド方式。Node.js 22 以上、依存パッケージなし。

- `npm run build`: ソースから index.html と dist/ を生成（毎回上書き、追記しない）。
- `npm test`: ビルド再現性・公開ファイル一致・埋め込みページとJS構文を検証。
- `npm run check`: 生成物の更新漏れを検出。
- `npm run dev`: ローカル確認（再起動で再ビルド）。
- GitHub Pages は既存の main/root 公開設定を維持し、生成した index.html をソースと同一コミットで更新する。CI は検証のみ。Pages の設定は未変更。

## 正本
src/shell（外枠、共有状態、架空データ）、src/gantt（ガント）、src/calendar（稼働日）、src/kousu（活動）。各 page.html はマークアップ、styles/ は CSS、scripts/ は JS。既存の classic script のグローバル共有を保持するため順序を変えない。ビルドの FILE / JSON マーカーは生成時に展開される。

## 公開とプライバシー
noindex 等を HTML に付け、AI向け拒否メタタグと robots.txt を配置。ただしプロジェクト Pages の robots.txt はホストのルートにないため通常のクローラーには効かない。noai は非標準で強制力がなく、公開GitHubのソース収集も防げない。機密データは置かない。
