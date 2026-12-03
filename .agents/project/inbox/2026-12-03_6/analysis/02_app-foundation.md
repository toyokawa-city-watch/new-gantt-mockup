# 02 モックアップの土台アプリの評価

- 対象：`src/`（131ファイル）、`scripts/build.mjs`・`screens.mjs`・`serve.mjs`、`tests/`（単体28ファイル、ブラウザ29ファイル）、生成物 `index.html`（1,553,375バイト）
- 改善提案の図解：[02_app-foundation.html](02_app-foundation.html)

## 実行結果（2026-12-03、`18d38ec`、Linux・Node 22.23）

| 検査 | 結果 |
|---|---|
| `npm ci` → `npm run build` | 成功。追跡している `index.html` に差分なし |
| `npm test` | 107件すべて成功（3.1秒） |
| `npm run check` | 成功 |
| Chromium 全件（`playwright test --project=chromium`） | 93件中91件が成功（9.0分、`workers: 1`）。`budget.spec.mjs:276` は2回とも失敗。`payment-allocation.spec.mjs:3` は1回目に失敗し、再実行では成功 |

補足：プロジェクトの Playwright 1.61.1 が要求する headless shell（1228）がこの環境になかった。そのため、一時的な設定ファイルで、環境に入っている Chromium（1243）を指定して実行した。リポジトリの設定は変えていない。

## 要約

1. 全画面を1枚の HTML にまとめる自作ビルドは小さく決定的で、配信が簡単。業務ロジックは `budget-*`・`activity-*`・`payment-*` などの純粋な関数のモジュールへ切り出しが進み、単体テスト107件が3秒で回る。
2. 一方、iframe 時代の構造（`window.parent.MockHub`、`postMessage` のブリッジ）を、ビルド時に注入する代替オブジェクトで延命している。中心の `hub.js` は 1599行・公開メンバー75個の「何でも屋」で、画面のコードは最大2300行のファイルに長い行で詰め込まれている。
3. 本体（Redmine プラグイン）へ流用するには、「状態」「業務ロジック」「保存」「描画」の境界をコードで明示し直す必要がある。今のままでは、流用できるのは業務ロジックのモジュールだけになりそう。

## 良い点

| # | 内容 | 根拠 |
|---|---|---|
| G1 | 実行時に依存するライブラリがない（devDependencies は `@fluentui/tokens` と `@playwright/test` の2つだけ）。生成物は決定的で、`--check` で同一性を照合できる | `package.json`、`scripts/build.mjs` |
| G2 | include のパスを検証（`src/` 配下だけ、`..` 禁止）し、循環 include を検出する | `build.mjs` の `render`／`validate` |
| G3 | 旧画面を `@scope ([data-ui="…"]) to ([data-ui])` で画面単位に閉じ込め、`vh`／`vw` を `cqh`／`cqw` に変換している。iframe を撤去したときの CSS の衝突を、機械的な変換で抑えた点は巧妙 | `scripts/screens.mjs` の `scopeStyles` |
| G4 | 業務ロジックの分離が進んでいる：`budget-model.js`、`budget-execution-store.js`、`payment-model.js`、`activity-model.js`、`activity-cost.js` など。`node:test` で直接テストできる | `src/shell/scripts/*-model.js`、`tests/*.test.mjs` |
| G5 | 保存の競合を検出する：別タブでの更新を `localStorage` の値と `savedStateText` で比較して止める。元に戻す操作のスタック、仮登録と本登録の分離もある | `hub.js` の 376〜432行付近、`undoLast` |
| G6 | 架空データが業務的に現実味がある（6部署・50人・226タスク、予算・執行・支払・会議原価）。画面上で操作者を切り替えて権限を試せる | `seed.js`、`budget-reservation-samples.js`、ヘッダの「操作する人」 |
| G7 | 開発サーバが `X-Robots-Tag` を付け、`/` と `/index.html` 以外を返さない | `scripts/serve.mjs` |

## 建設的な批判

### 高

**H1　`hub.js` が何でも屋になっている**
- 1599行。`window.MockHub` に75個のメンバー（状態、権限、予算、支払、Inbox、URL、トースト、ダイアログを開く操作など）を、1行・4897文字で公開している（`hub.js:1294`）。
- `get state(){return state;}` と `getState:()=>state` が状態そのものへの参照を返すので、どの画面からでも状態を直接書き換えられる。通知（`subscribe`）が漏れなく届く保証は、コードの規律にしか頼れない。
- 業務ロジックと UI が混ざっている。例：冒頭で `<style>` 要素を作り、色を直書きした CSS を注入している（`hub.js:19〜21`）。

**H2　iframe 時代の構造を、代替オブジェクトの注入で延命している**
- `gantt/scripts/core.js:1` は `const Hub = window.parent.MockHub;`。`screens.mjs` の `compileScreen` が `document, window, parent, …` を差し替えて渡している。画面との連携も `receiveViewMessage`（旧 `postMessage`）経由のまま。
- AGENTS の「本体に流用する UI の描画・操作を、モックデータ・保存処理・Sites の配信処理から分離する」という方針に対して、構造は逆を向いている。

**H3　巨大なファイルと長い行**

| ファイル | 行数 | 最長の行 | 300文字を超える行 |
|---|---:|---:|---:|
| `calendar/scripts/core.js` | 2324 | 870 | 34 |
| `gantt/scripts/core.js` | 1996 | 746 | 40 |
| `shell/scripts/hub.js` | 1599 | 4897 | 31 |
| `gantt/scripts/hub-integration.js` | 782 | 1444 | 26 |
| `gantt/scripts/version-form.js` | 282 | 1389 | 7 |

人のレビューも、AI による部分編集（行単位の置換）も精度が落ちる。`build.mjs` 自体も数行に詰め込まれていて読みにくい。

**H4　CSS がパッチを積み重ねた構造になっている**
- 47ファイル・4569行、`!important` が236個。`v59`〜`v72` のように版の名前が付いたファイルが、読み込み順に依存して上書きし合う。
- 詳しい数値は [04](04_ui-design-system.md) を参照。

### 中

**M1　グローバルなスクリプト39本が読み込み順に依存している**　`page.html` が `<script>` を39個並べている。依存関係はこの並び順にしか書かれていない。モジュールの境界がないので、どの関数がどこから使われているかを機械的に追えない。

**M2　保存キーの名前と版管理がそろっていない**　`new-gantt-municipal-complete-v1`、`mock.cal.v22.doCollapsed`、`mock.cal.v35.cols`、`mock.cal.v26.browse`、`newgantt.cal.viewer`、`new-gantt-design.*`、`new-gantt-mockup-appearance-v1`、`new-gantt-mockup-design-lab-v2`。キー名に版番号を混ぜるやり方で、移行の手順（migrate）がない。

**M3　同じコードを複製している**　`inbox.js`、`today.js`、`navigation.js`、`shared-inbox-style.css` が、ガント・カレンダー・活動にそのままコピーされている。

**M4　HTML を文字列で組み立てている**　`innerHTML` が `src/` 全体で116か所ある。エスケープは `esc()` の呼び忘れに依存する。架空データなので実害は小さいが、本体に流用するときは危険。

**M5　ブラウザテストの実行時間と CI の範囲**　93件を直列で9分。CI はそのうち2件だけ。全件に `workers: 1` を指定する理由（保存の干渉？）がコードにも文書にも書かれていない。

**M6　開発サーバが起動時に1回しか `index.html` を読まない**　`serve.mjs` は起動時に `readFileSync` した内容を返し続ける。ビルドし直すたびにサーバの再起動が必要で、変更を監視する仕組みもない。

**M7　初期表示の負荷**　1.55MB の HTML（gzip 前）を読み込み、ガント・カレンダー・活動の3画面を起動時にすべてマウントする（`mount-screens.js` の `remountMockScreens`）。

### 低

**L1　`@scope` に依存している**　Safari は 17.4 以降、Chromium は 118 以降が対応。iPadOS 17.4 より古い端末では、画面のスタイルが丸ごと効かない恐れがある。対象 OS の下限を CURRENT に書いておくとよい。

**L2　インラインの script／style が前提**　Content-Security-Policy を設定できない。本体では、Redmine 側の CSP との整合が課題になる。

## 改善提案

目標の構成：**Shell → Views → (Store ⇄ Domain) → Adapters**

```
Shell（ナビ、操作者、トースト）
  └ Views（gantt / calendar / activity / budget / inbox）… 描画と操作だけ。Store の購読と commands の呼び出し
Store（状態の唯一の持ち主。commands と selectors で公開。変更は必ず通知）
Domain（既存の *-model.js：純粋な関数）
Adapters（localStorage、seed、Sites の配信、CSV／AI 出力）… モック固有
```

| ID | 提案 | 効果 | 優先度・工数 |
|---|---|---|---|
| A-01 | **MockHub の API を棚卸しする。** 75個を Query／Command／UI に分類した表を作り、JSDoc の型を付ける。`state` の生参照を返す口を `select(fn)` に置き換える計画を立てる（実装は段階的に） | 境界を「見える化」する。後続の分割の地図になる | P1・小 |
| A-02 | **iframe の代替オブジェクトを外す。** `window.parent.MockHub` をやめて、`mountMockView(root, {hub})` に引数で渡す。`postMessage` の経路は commands の直接呼び出しに置き換える | H2 を解消する。テストから画面を単体でマウントできる | P1・中 |
| A-03 | **`hub.js` を5つに分ける。** `store.js`（状態・購読・元に戻す）、`permissions.js`、`issue-commands.js`、`budget-commands.js`、`shell-ui.js`（トースト・ダイアログ・URL）。1ファイル400行以内を目安にする | H1 を解消する | P1・大（2〜3回） |
| A-04 | **core を責務ごとに分ける。** gantt は `columns`・`rows`・`timeline`・`toolbar`・`selection`、calendar は `grid`・`cards`・`shelf`・`drag`・`settings` に分割し、既存のブラウザテストを回帰テストとして使う | H3 を解消する | P2・大 |
| A-05 | **ES modules に移行する。** `src/` を `import`／`export` で書き、`build.mjs` に依存関係を解決して1ファイルに結合する処理を足す。または esbuild を devDependency に1つ追加する。どちらでも出力は1枚の HTML のまま | M1 を解消する。使われていないコードを検出できる | P2・中 |
| A-06 | **保存の層を1つにする。** `storage.js` で `ng:<area>:<name>` のキー命名、`schemaVersion`、`migrations[]` を一元管理する。画面ごとの `localStorage` 直呼びをやめる | M2 を解消する。保存データの互換性を検証できる | P2・中 |
| A-07 | **CSS を統合する。** 版名の CSS を機能単位（`calendar/drag.css`、`calendar/touch.css`、`calendar/week-header.css` など）にまとめ、`!important` を半分以下にする | H4 を解消する | P2・中 |
| A-08 | **テストを並列化する。** 各テストを独立したコンテキストで動くようにし、`workers: 4`＋shard で全件を3分以内にする。不安定なテストは記録して直す（スキップしない） | M5 を解消する | P1・小〜中 |
| A-09 | **開発サーバを改善する。** `serve.mjs` をリクエストのたびに読み直すようにし、`--watch` で `src/` の変更時に再ビルドする | M6 を解消する。体感の開発速度が上がる | P3・小 |
| A-10 | **共通化する。** 重複している4ファイルを `src/shared/` に1つだけ置き、build で各画面へ include する | M3 を解消する | P2・小 |

## 未確認事項

- `budget.spec.mjs:276` の失敗が、退行か、この環境（Chromium 1243・headless shell ではない）に特有のものか。調べるには、CI と同じ `npx playwright install chromium` の環境で同じテストを再実行する。
- WebKit（`test:browser:webkit`）は今回実行していない。
- iPad Safari の実機と、`@scope` に対応していない iPadOS での表示。
