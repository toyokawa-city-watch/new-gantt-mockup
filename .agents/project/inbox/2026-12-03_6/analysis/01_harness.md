# 01 開発ハーネス（`.agents` 中心）の評価

- 対象：`main` の `18d38ec`（2026-12-03 時点）。`AGENTS.md`、`.agents/` 配下（スキル10件、context 3件、設計 13件、指示書 63件）、`scripts/` の運用スクリプト、`.github/workflows/check.yml`
- 改善提案の図解：[01_harness.html](01_harness.html)

## 要約

1. 「承認された版を Git の blob で固定し、検証したリビジョンと PR の head を機械的に照合する」仕組みは、個人開発のモックとしては異例に堅牢。AI が「やったつもり」で完了を報告する事故を、文書ではなくスクリプトで防いでいる。
2. 一方で、現行仕様の正本がない。仕様は63本・約40万バイトの指示書（差分）の中にしかなく、全体を読み直さないと今の挙動を説明できない。
3. ルールの多くが散文のまま機械化されておらず、すでに違反が積み上がっている。CI が流すブラウザテストは93件中2件だけ。特定ベンダー（Codex／ChatGPT）を前提にした箇所が、他の実行環境での運用を妨げている。

## 良い点

| # | 内容 | 根拠 |
|---|---|---|
| G1 | 正本の区分が1枚にまとまり、「取得できない外部状態は `unknown`」と明文化している。AI が推測で埋める余地を減らしている | `context/SOURCE_OF_TRUTH.md` |
| G2 | STATE を単一の JSON にし、更新は CLI だけにしている。`task-ready` で検証したリビジョンを記録し、`gate` が「検証後の差分は STATE だけか」「未確認が残っていないか」「高影響なら独立レビューの証拠があるか」を照合する | `scripts/workflow.mjs` の `verifyTaskEvidence`、`scripts/workflow-state.mjs` |
| G3 | 変更を docs／full に自動で分類し、CI が古い生成物を直してしまわないよう、再ビルド前に `npm run check` で照合する | `scripts/verification-policy.mjs` の `classifyChanges`、`scripts/verify.mjs` |
| G4 | 指示書の雛形に「維持する仕様・対象外」「仮仕様／未決」があり、受入を「開始状態→操作→観測結果」で書く規律がある | `plans/templates/instruction.md`、`skills/design-audit/instruction-review.md` の14観点 |
| G5 | デザイン監査（指示書監査14観点・A監査12観点）に適用例があり、「1440px と 1920px で同じ列幅を測る」「Escape 後のフォーカスと次の Tab を確認する」まで具体化されている | `skills/design-audit/*.md` |
| G6 | 入口が1本（AGENTS → CURRENT／STATE／正本の区分 → 指示書一覧 → 実行スキル）で、読む順番が迷わない | `AGENTS.md` 1行目 |
| G7 | 移植の根拠（Redmine 本体の基盤から何を持ち込み、何を捨てたか）や、外部連携の失敗知見（操作回数の上限）を記録している | `notes/workflow-provenance.md`、`AGENTS.md` 末尾 |
| G8 | 検索拒否メタタグと架空データのみという公開時の安全規則が、ビルド（`page.html`）とサーバ（`X-Robots-Tag`）の両方で担保されている | `src/shell/page.html`、`scripts/serve.mjs` |

## 建設的な批判

重大度　高＝放置すると開発速度か品質が目に見えて落ちる／中＝運用の摩擦／低＝整理の問題

### 高

**H1　現行仕様の正本がなく、仕様が指示書（差分）の中に散らばっている**
- `specs/README.md` は10行で、リンク先は 2026-11-26〜27 の指示書4本だけ。予算（11/29〜12/03 の約30本）、Inbox、メンバー管理、執行確定などの現行仕様はどこにもまとまっていない。
- たとえば予算の「5オブジェクトモデル」は `plans/2026-12-02_4/011_budget-five-object-model-and-reservation-rollup.md`（14.5KB）にしかなく、その後の 014・017・2026-12-03 で上書きされている。今の正しい挙動は、複数の指示書を時系列で読み直さないと分からない。
- AGENTS は「追加参照は変更範囲に絞る」と指示している。正本がない状態でこの指示に従うと、古い指示書との矛盾を見落としやすい。

**H2　ルールが散文のままで、違反がすでに積み上がっている**
- AGENTS は「既存ファイルにバージョン別パッチを無限追記せず」と定めている。しかし `src/calendar/styles/` には `v59-style.css`〜`v72-grid-display.css` の8本、`src/gantt/styles/` には `v61-style.css`・`v67-stable-gantt.css` がある。
- 同じ内容のファイルが3画面にコピーされている：`inbox.js`、`today.js`、`navigation.js`、`shared-inbox-style.css`（`cmp` で一致を確認）。
- AGENTS は「大きな core は責務別に分割する」と定めているが、`gantt/scripts/core.js` は1996行、`calendar/scripts/core.js` は2324行、`shell/scripts/hub.js` は1599行のまま。これを検出する仕組みもない。

**H3　CI が見ているのはブラウザテスト93件中2件だけ**
- `npm run verify`（CI の full）は `test:browser:smoke`（`@smoke` 3件。B01・B02 相当）しか実行しない。
- 今回、Chromium で全件（93件、`workers: 1` で9.0分）を実行したところ、`tests/browser/budget.spec.mjs:276`（ガント・予算単票・タスクから同じ予算と資料を開く）が2回とも失敗した。`payment-allocation.spec.mjs:3` は1回目に失敗し、再実行では通った。この時点の main の CI は success。
- 失敗は「ダイアログ内に『元の工事概算』ボタンが見つからない」というもの。この環境に特有の問題か、退行かはまだ切り分けていない（[02](02_app-foundation.md) の未確認事項を参照）。どちらにしても、CI では気づけない。

### 中

**M1　特定ベンダーを前提にしている**
- `STATE.md` の `executor: "codex"`。`workflow.mjs` の `evaluatePullRequest` は、ブランチ名が `codex/` または `plan/` で始まることを要求している。
- AGENTS の「GitHub連携の操作回数制約」は ChatGPT の GitHub 連携に固有の知見だが、すべてのエージェントが毎回読む場所にある。
- 結果として、`claude/...` のような別のブランチ規約を持つ実行環境では `gate`／`merge` がそのままでは使えない。

**M2　モックの試行錯誤に対して手続きが重い**
- 8日間で21バッチ・63本の指示書・79コミット。指示書1本は平均6.3KB、最大39KB（`2026-11-27/003`）。
- 文書を1行直すだけでも「plan ブランチ → PR → CI → gate → merge」を通る。バッチでは day ブランチと日付 PR が加わる。高影響の判定（`reviewPaths`）は `src/shell/` 全体と `scripts/` 全体を含むので、多くの変更で独立レビューが必須になる。

**M3　スキルの文章の密度が高く、解釈の幅が広い**
- 各スキルは8〜37行に条件分岐を詰め込んでいる。例：`verification-before-completion` の「影響を限定できなければ対象を広げる」。判定表やチェックリストになっていないので、実行者によって結論が変わり得る。

**M4　指示書ではない資料（監査・調査・分析）の置き場がない**
- `2026-12-03_5/README.md` は「更新済み監査報告書（`new-gantt-full-design-audit-2026-12-03_2.html`）は実装時の参照資料」としているが、そのファイルはリポジトリにない。
- `check_context_contract.mjs` は、バッチフォルダ内のサブフォルダと、指示書が0件のバッチを失敗にする。そのため今回の分析は `.agents/project/inbox/` を新設して置いた。

**M5　受入ID と自動テストの対応表がない**
- `tests/browser-test-checklist.md` の受入は B01〜B05 の5件。一方、`tests/browser/` には29ファイル・93件がある。どの spec がどの受入・仕様を守っているかが追えない。

### 低

**L1　設計文書の階層が曖昧**
- `design/patterns/*.md` の7本はどれも5行程度で、全部が同じ `src/ui/patterns/workspace.css` を参照している。
- 一方、`design/components.md` には「タスク単票の予算タブ」のバッジという画面固有の仕様が入った（`18d38ec`）。汎用の部品規則と機能仕様の境界が崩れ始めている。

**L2　設計原則の文書が生成物に注入される**
- `design/principles.md` はビルド時に `index.html` の先頭コメントへ注入される（`@@DESIGN:PRINCIPLES@@`）。原則を直すと生成物が変わるので、本来は文書だけの変更でも full 検証と Sites の再配信が必要になる。英語と日本語の段落が混在している点も、読み手を選ぶ。

## 改善提案

優先度　P1＝最初に着手／P2＝次の2週間以内／P3＝余裕があれば。工数は AI 実行1回あたりの目安。

| ID | 提案 | 効果 | 優先度・工数 | 指示書化の単位 |
|---|---|---|---|---|
| H-01 | **生きた仕様（living spec）を作る。** `specs/` にドメイン別の現行仕様（`budget.md`、`gantt.md`、`calendar.md`、`activity.md`、`inbox.md`、`shell.md`）を置き、各 Task の受入に「仕様の差分」を必須にする。`check_context_contract.mjs` で「指示書の関連仕様に specs へのリンクが1つ以上ある」ことを検査する | H1 を解消する。AI の調査範囲が「仕様1枚＋変更範囲」に収まる | P1・中（最初の作成は既存指示書からの抽出で3〜4回） | 1. 予算・2. ガントと単票・3. その他、の3本 |
| H-02 | **構造の lint を作る。** `scripts/lint-structure.mjs` を追加し、`v\d+-` で始まる CSS の新規追加、内容が同一のファイル（ハッシュで比較）、1行の文字数上限（例：300）、ファイル行数の警告（例：800行）を検出する。既存の違反は許可リストに凍結し、件数を減らす方向にだけ更新できるようにする | H2 の再発を止める。AGENTS の規則が実際に効くようになる | P1・小 | 1本 |
| H-03 | **CI を2段にする。** PR では smoke に加え、変更パスに対応する spec だけを実行する（`verification-policy` に「パス→spec」の対応表を持たせる）。main への push と夜間には Chromium の全件を shard で並列実行する | H3 を解消する。今回のような失敗を当日中に検出できる | P1・中 | 1本 |
| H-04 | **ベンダーへの依存を設定に出す。** `workflow.config.json` にブランチ接頭辞（`["codex/","claude/"]`）と executor の許可リストを置く。AGENTS からツール固有の制約を `notes/agents/<tool>.md` へ移す | M1 を解消する。どのエージェントでも同じゲートを使える | P2・小 | 1本 |
| H-05 | **手続きの軽いレーンを用意する。** 「試作」レーンを設け、文書だけの変更や見た目の試作は gate を省いて day ブランチに直接積み、日付 PR で一括確認する。高影響の判定を `src/shell/` 全体からファイル単位の指定へ絞る | M2 の摩擦を減らす。1変更あたりの往復が半分程度になる見込み | P2・小 | 1本 |
| H-06 | **`inbox/` を正式に運用する。** 監査・調査・分析の置き場として `context/SOURCE_OF_TRUTH.md` に1行足し、README 必須・指示書として扱わない、という規則を契約の検査に加える | M4 を解消する。参照資料がリポジトリ内で追えるようになる | P2・小 | 1本（今回の作成と同時でも可） |
| H-07 | **受入ID をテストに付ける。** spec のタイトルに `@B03` などのタグを付け、`browser-test-checklist.md` の表をタグから生成する | M5 を解消する。「この受入はどのテストが守っているか」が分かる | P3・小 | 1本 |
| H-08 | **スキルを判定表にする。** `verification-before-completion` と `executing-task-instruction` の分岐を「条件／判定／次の行動」の表にする | M3 の解釈の揺れを減らす | P3・小 | 1本 |
| H-09 | **設計原則を生成物から外す。** `principles.md` の注入をやめ、ライセンス表記だけを残す。パターン文書は、部品カタログ（[04](04_ui-design-system.md) の提案）とまとめて作り直す | L1・L2 を解消する | P3・小 | [04](04_ui-design-system.md) の作業と合わせる |

## 未確認事項

- GitHub のブランチ保護・ルールセットの現状（読取の範囲外）。
- Sites への配信記録と、GitHub の main との対応（Sites 連携はこのセッションから使えない）。
- `budget.spec.mjs:276` の失敗が CI の Ubuntu＋headless shell でも再現するか。
