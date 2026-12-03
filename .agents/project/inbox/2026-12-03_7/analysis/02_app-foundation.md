# 02 モックアップの土台アプリの評価

- 対象：`src/`（131ファイル）、`scripts/build.mjs`・`screens.mjs`・`serve.mjs`、`tests/`（単体28ファイル、ブラウザ31ファイル・99件）、生成物 `index.html`（1,561,583バイト）。`main` の `ba146c5`。
- 改善提案の図解：[02_app-foundation.html](02_app-foundation.html)
- 軸：[概念モデルの正本](00_concept-model.md)。優先度は「モックでできるだけ詰めてから、本体へ移す」。

## 実行結果（2026-12-04、`ba146c5`、Windows 11・Node 24）

| 検査 | 結果 |
|---|---|
| `npm ci` → `npm run build` | 成功。追跡している `index.html` に差分なし |
| `npm test` | 107件すべて成功（22.4秒） |
| `npm run check` | 成功 |
| Chromium 全件（`playwright test --project=chromium`、`workers: 1`） | **99件中98件成功、1件失敗**（17.0分）。Playwright 1.61.1 が要求する headless shell 1228 で実行した。ポート 4179 が別の作業で使われていたので、ポートだけ変えた一時的な設定ファイルを使い、実行後に消した |

**失敗した1件：** `tests/browser/budget-sheets.spec.mjs:11`（5つの単票が同じ予算の表示と枠を共有する）。

- テストは、タスク単票の予算タブの読み上げ名に「予算 執行額未入力 4件」を期待している。
- 2026-12-03_5/006（予算タブのバッジ）で、読み上げ名を「予算」にし、「執行額未入力 4件」を説明（`aria-describedby`、`gantt/scripts/core.js:1114`）へ移した。006 の受入はホバー・Tab・説明で件数が伝わることを求めており、**アプリの退行ではなく、テストが古い期待のまま残った**もの。
- 006 の検証は「確定と既存単票の周辺6件」で、このテストは含まれていなかった。CI は smoke の2件しか流さないので、気づけなかった（[01 の H4](01_harness.md)）。
- 前回（Linux）で失敗した `budget.spec.mjs` の「元の工事概算」のテストは、今回は成功した。前回の失敗は環境（headless shell ではない Chromium 1243）によるものだった可能性が高い。

## 計測値（前回 `18d38ec` との比較）

| 項目 | 前回 | 今回 |
|---|---:|---:|
| `calendar/scripts/core.js` 行数／最長の行／300文字超 | 2324／870／34 | 2324／870／34 |
| `gantt/scripts/core.js` | 1996／746／40 | 2008／746／39 |
| `shell/scripts/hub.js` | 1599／4897／31 | 1606／4897／31 |
| `window.MockHub` の公開メンバー | 74 | 74 |
| `window.parent.MockHub` などの iframe の名残 | — | 8か所 |
| `innerHTML` | 116 | 118 |
| 内容が同一のファイル | 4種 | 4種（`inbox.js`×2、`today.js`×3、`navigation.js`×2、`shared-inbox-style.css`×2） |
| `page.html` の `<script>` | 39 | 39 |

## 要約

1. **コードはオブジェクトではなく、画面と機能の追加の順で分かれている。** 約束は `gantt/`、時間は `calendar/`・`kousu/`・`activity-*.js`、金は `budget-*`・`payment-*`、人は `user-directory*`・`project-members.js` に散らばり、`hub.js` がそのすべてを1つのオブジェクトで公開する。概念モデルの4つの軸が、コードの境界になっていない。
2. **予算が2系統ある。** 新系統（`reservationBudget`）と、データのない旧系統（`budgetCards`・`payments` ほか）が同じ hub に並び、旧系統の画面の入口が3か所に残る。新系統が旧系統の関数（ユニットの並び）を借りているので、単純には消せない。
3. **「グループ＝部署」がコードに埋め込まれている。** 決定は「グループが実在、部署はラベル」だが、活動カテゴリの木・ポータルの管理対象・予算カードの部署・プロジェクトのフォルダが、すべて `dept` で動く。
4. **概念で決めたことを試すデータがない。** 親子のタスクが0件、TODO が1件、部署をまたぐグループが0件。モックで詰めるには、まずデータが要る。

## 良い点

前回の G1〜G7（依存ライブラリのない決定的なビルド、include の検証、`@scope` による画面の閉じ込め、業務ロジックの純粋な関数への切り出し、保存の競合検出、現実味のある架空データ、検索拒否）は有効。今回追加するもの：

| # | 内容 | 根拠 |
|---|---|---|
| G8 | 新系統の予算は、5つのオブジェクト（予算カード・件名・明細・執行・執行タスク）と予約の考え方（利用可能量・本予約・仮予約・消費）を、純粋な関数（`budget-reservations.js`）で持つ。金額は円の整数、0円・未定・対象なしを区別する | `budget-reservations.js:1-80`、指示書 2026-12-02_4/011 |
| G9 | 「検収（タスクの完了）で執行が確定する」という、約束と金のつながりが hub の1か所（`hub.js:600-623` の `executionTransition` の適用）にまとまっている。副産物化の要の処理が散らばっていない | `hub.js:600-623` |
| G10 | 保存データは `seedVersion` が一致しないと読み込まない（`seed.js:3-11`）。古い形式のデータで画面が壊れることがない | `seed.js` |

## 建設的な批判

### 高

**H1　予算の2系統（旧系統は消し忘れ、2026-12-04 決定）**

| | 旧系統 | 新系統 |
|---|---|---|
| 状態 | `budgetCards`・`payments`・`recurringBudgets` など（移行で削除、`budget-reservations.js:3-16`） | `reservationBudget` |
| hub の口 | `budgets`（`budgetModel.createStore`）・`budgets.revisions`・`budgets.templates`・`budgets.recurring`・`budgets.calendar`・`payments`（`hub.js:315-345`） | `reservationBudget`（`hub.js:265-312`） |
| 画面 | ユニット単票の2ボタンと全行のリンク（`version-summary.js:126, 131, 172-173`）、タスク単票の支払の欄（`core.js:1146`）、ユーザー単票の「担当タスクの執行」（`hub.js:887`） | 予算タブ、各単票の「予算」タブ |

- **不具合：** ユーザー単票の「担当タスクの執行」は `payments.capture()`（旧系統、常に空）を読むので、山田 太郎の `#815` に新系統の執行（`E-002`）があっても「実績 — ／ 着地見込 —」と表示する（実ブラウザで確認）。
- **新系統が借りている部分：** ユニットの並び（`budgetModel.orderedVersions`・`versionChildren`、`gantt/scripts/core.js:130, 154`）と、ユニットの親子の検査（`budgetModel.parentError`、`hub.js:667`）。これは約束（ユニットの入れ子）の機能で、予算ではない。
- 削除の候補の一覧は [05 §3](05_overall.md) の L-01。

**H2　hub が4つの軸を1つのオブジェクトで公開している（前回 H1 の見直し）**
- 1606行・公開メンバー74個。`get state(){return state;}` で状態そのものを返すので、どの画面からでも書き換えられる（前回のとおり）。
- 概念モデルで分けると、74個は次のように混ざっている（主なもの）：
  - 約束：`updateIssue`・`saveIssueSheet`・`addIssue`・`addVersion`・`issueTodos`・`editBlockRelation`・`canEditIssue`
  - 時間：`activity`・`setEntries`・`openWorkEntry`・`workComment`
  - 金：`reservationBudget`・`budgets`・`payments`・`costs`・`confirmIssueExecution`・`departmentBudget`
  - 人：`directory`・`groupsFor`・`directoryGroup`・`directoryPerson`・`managedDepartments`・`projectMembers`
  - 画面：`openPanel`・`openIssue`・`switchTab`・`toast`・`registerScreen`・`receiveViewMessage`
  - モック専用：`getDesignScenario`・`setDesignScenario`・`undo`・`checkpoint`
- 画面の名前で分けると（前回 A-03 の案）、また画面が増えるたびに崩れる。**オブジェクトで分けると、概念モデルと一致する**。

**H3　「グループ＝部署」の前提**

| 場所 | 前提 |
|---|---|
| `activity-model.js:47-70` | 活動カテゴリの木を `people[].dept` の値ごとに作る |
| `activity-model.js:167` | `groupsForState` の既定が `person.dept` |
| `home-portal-model.js:38-45, 85-112` | 管理対象を部署（`dept`）ごとに束ね、`project.dept`・`card.dept` と照合する |
| `seed.js:22-30` | 部署ごとにフォルダのプロジェクトを作る（`organizingFolder`） |
| `user-directory.js:162` | グループ単票の見出しが「課の概況」 |
| `budget-reservation-samples.js:6-20` | 予算カード・件名の `dept` |

- `user-directory-model.js:1-2` は `dept`・`groups`・`managedDepts` を合わせてグループとみなす。所属の仕組みはグループとして作られているのに、集計の側が部署を前提にしている。
- 部署をまたぐグループを作ると、活動カテゴリの木がない・ポータルの管理対象に出ない、などが起きる見込み（未検証。シードにそういうグループがない）。

### 中

**M1　TODO がタスクの親子と別の仕組み**　TODO は `issueTodos`（`hub.js:466`）、親子は `rows[].parent`。決定（TODO は親子の特殊な実装）とずれる。シードには親子のタスクが0件、TODO が1件しかない。

**M2　使われていないコード**　`budget-calendar.js` の `budgetCalendar`（どこからも呼ばれず、単体テストだけが使う）、ガント内の通知ペイン（`gantt/scripts/core.js:1920-1999`。統合後は必ず最初に戻る）、旧保存データ向けの移行（`hub.js:77-110` の一部、`activity-model.js:188-190`）。一覧は [05 §3](05_overall.md)。

**M3　iframe 時代の名残（前回 H2 のまま）**　`window.parent.MockHub` が8か所、`parent.postMessage({ngIssueUpdated})`（`gantt/scripts/core.js:1241`）、`receiveViewMessage`。

**M4　テストの保守**
- 古い期待のまま残ったテストが1件（上の実行結果）。
- 旧系統の画面を守るテストが残っている（ブラウザの `payment.spec`・`payment-allocation.spec`・`recurring-budgets.spec`・`version-summary.spec` の一部、単体の `payment-*`・`budget-templates`・`budget-revisions` など）。旧系統を消すときは、テストも同時に整理する必要がある。
- 全件が `workers: 1` で17分（Windows）。

**M5　巨大なファイルと長い行（前回 H3 のまま）**　上の計測値のとおり。

### 低

**L1　同一ファイルの複製（前回 M3 のまま）**、**L2　保存キーの命名（前回 M2 のまま）**、**L3　開発サーバが起動時に1回しか読まない（前回 M6 のまま）**。

## 改善提案

目標の構成を、前回の「Shell → Views → (Store ⇄ Domain) → Adapters」から、**オブジェクト別**に具体化する。

```
Shell（ナビ、トースト、単票の枠・一覧の枠）
  └ Views（画面）… 描画と操作だけ。下の commands と selectors を呼ぶ
Store（状態の唯一の持ち主。購読・元に戻す・保存）
  ├ promise/  … プロジェクト・ユニット・タスク（親子・TODO）・関連・仮登録
  ├ time/     … 予定・実績・活動カテゴリ・お気に入り
  ├ money/    … 予算カード・件名・明細・執行・試算・版（新系統だけ）
  ├ people/   … ユーザー・グループ（部署はラベル）・メンバー
  └ links/    … つながり：執行タスクの完了 → 執行の確定、予定 → 実績
Adapters（localStorage、シード、AI への出力、CSV）… モック専用
```

| ID | 提案 | 効果 | 優先度・工数 |
|---|---|---|---|
| A-01 | **旧系統を撤去する。** ①新系統が借りている部分（ユニットの並び・親子の検査）を `promise/` へ移す、②ユーザー単票の「担当タスクの執行」を新系統に読み替える（不具合の修正）、③画面の入口・旧モデル・旧テストを消す | H1 を解消する。空の画面と「—」の表示がなくなる | P1・中（①②で1回、③で1回） |
| A-02 | **古いテストを直す。** `budget-sheets.spec.mjs:11` の期待を、006 の仕様（読み上げ名「予算」と説明「執行額未入力 4件」）に合わせる | 全件が通る状態に戻す | P1・小 |
| A-03 | **概念の実験用のデータをシードに足す。** 部署をまたぐグループ（例：東浜18棟の光切替の横断チーム）、3階層の親子のタスク、TODO を複数持つタスク、タスクに紐づかない量的業務の記録（処理件数つきの定常活動） | H3・M1 を画面で試せる。モックで詰めるための前提 | P1・小 |
| A-04 | **MockHub の API をオブジェクト別に棚卸しする。** 74個を「約束・時間・金・人・つながり・画面・モック」に分類した表を作る（前回 A-01 を概念で具体化） | H2 の地図になる | P1・小 |
| A-05 | **グループと部署を分ける。** 活動カテゴリの木・管理対象の束ね方を、`dept` ではなくグループの所属（`userGroupNames`）で引く。部署は表示用のラベルにする。規約が決まるまでは、どちらで束ねるかを設定で切り替えられるようにして比べる | H3 を解消する。グループの規約を試行錯誤できる | P2・中 |
| A-06 | **hub をオブジェクト別に分ける。** A-04 の表に沿って `promise/`・`time/`・`money/`・`people/`・`links/` に移す。1ファイル400行以内を目安にする（前回 A-03 の置き換え） | H2 を解消する | P2・大（3〜4回） |
| A-07 | **TODO を親子に寄せられるか調べる。** TODO を「子タスクの軽い表示」として描く試作を作り、保存先を `rows` に寄せた場合の影響（ガントの行数・Redmine の子チケットとの対応）を洗い出す | M1。決定（TODO は親子の特殊な実装）の実装方針を決める材料 | P2・中 |
| A-08 | **使われていないコードを消す。** `budgetCalendar`、ガント内の通知ペイン、確認できた移行コード（[05 §3](05_overall.md) の L-05〜L-07） | M2 を解消する | P2・小 |
| A-09 | **iframe の名残を外す（前回 A-02）** | M3 を解消する | P3・中 |

前回の A-04（core の分割）、A-05（ES modules）、A-06（保存層）、A-07（CSS の統合）、A-08（テストの並列化）、A-09（開発サーバ）、A-10（重複の共通化）は引き続き有効。「モックで詰めてから」の基準で、本体への移行の準備に当たる A-05・A-06 は P3 に下げる。

## 未確認事項

- WebKit（`test:browser:webkit`）は実行していない。
- 部署をまたぐグループを作ったときの実際の振る舞い（シードにデータがないので、H3 は見込み）。
- iPad Safari の実機。
