# 概念モデル

> **このアプリの概念の正本です。** 構造（何があり、どうつながるか）は図が持ち、図で書けないこと（原則、禁じる関係、制約、未決）は文が持ちます。
>
> - 実装の承認ではありません。実装は、利用者が明示した範囲だけ着手する（[AGENTS](../../../AGENTS.md)）。
> - 図は to-be です。現行の実装との差は、指示書と分析で扱います。
> - 図にない関係を足すときは、§8 の禁じる関係に当たらないかを先に確かめ、利用者の判断を受けます。

- 決めた日：2026-12-05（利用者との対話）

## 1. 一言でいうと

**（約束, 時間, 金, 人）× 粒度。** 約束を果たすためのリソース（時間・金・人）を、それぞれの粒度で閲覧・更新できるアプリ。範囲は「**やろうとしたことを、やるまで**」。

- NewGantt は、ある程度固まった話を入れる器。曖昧な段階の相談や試行錯誤は、M365 など使い慣れた道具で行う。
- NewGantt が正本を担うのは約束。時間・金・人は、約束とあわせて見て仕事を進めるために扱う。

## 2. アプリの設計の原則

- **管理のための入力を、担当者にさせない。** 管理に必要な情報は、担当者が普段どおり仕事を進めた結果から得る。
- **担当者は、自分の仕事が分かり、作業や記録が楽になり、やったことを見返せる。** それで仕事が楽になるため自然とNewGanttに入力するのでなければならない。
- **設計を抽象的に保つ。** 全体から末端の設計に至るまで、基本的な構造のリズムを繰り返す。

### 避けるべき場面（利用者の実体験。利用者が追加していく）

**場面1：経営企画が配った「業務改善」のエクセル。** 現場の仕事と関係のない分類が書かれ、現場は分類を変えられない。仕事のたびに件数と時間を入れさせられる。「これはどこに入れるの」と毎日聞かれる。

| 何が悪いか | このアプリで確かめること |
|---|---|
| 分類が管理側の都合で決められ、現場の言葉と合わない | 活動分類（分類項とタグ）が現場の仕事の言葉か。現場が追加・変更できるか |
| 現場は分類を変えられない | 誰が変えられるか（決定：グループ管理者） |
| 仕事と別に件数と時間を記録させる | 時間がカレンダーの操作から得られているか |
| 「どこに入れるか」の判断が入力者に任される | 選択肢の数、似た選択肢、説明、迷ったときの逃げ道 |

## 3. 4軸と粒度

```mermaid
flowchart TB
  subgraph S1 [約束]
    direction LR
    P1[プロジェクト] --> P2[ユニット] --> P3[タスク]
  end
  subgraph S2 [時間]
    direction LR
    T1[年] --> T2[月] --> T3[週] --> T4[日]
  end
  subgraph S3 [金]
    direction LR
    M1[科目カード・件名] --> M2[明細] --> M3[執行]
  end
  subgraph S4 [人]
    direction LR
    H1[全体] --> H2[グループ] --> H3[個人]
  end
  S1 ~~~ S2 ~~~ S3 ~~~ S4
```

| 概念 | 画面の名前 | 図の主なエンティティ |
|---|---|---|
| 約束 | タスク | プロジェクト・ユニット・タスク・タスク依存 |
| 時間 | 活動（ホームのカレンダー） | 活動カード・グループの活動分類・タグ・業務分担 |
| 金 | 予算 | 科目カード・件名・予算明細・執行 |
| 人 | ユーザー | 個人・グループ・グループ所属・プロジェクト参加 |

- 画面ではナビの名前「ホーム・タスク・活動・予算・ユーザー」を使う。概念の名前（約束・時間・金・人）は画面に出さない。
- 粒度の系列は、今のところオブジェクトごとに別々。
- 図の英字の ID（`Task`・`StagingSet` など）は、図の中で区別するための名前。コードの命名はこれに合わせなくてよい。

## 4. 外部の正本との境界

```mermaid
flowchart LR
  NG["NewGantt<br/>約束の正本"]
  KS["決裁アプリ<br/>決裁の正本"]
  OB["会計アプリ（OBIC）<br/>執行以後の正本"]
  RO["労務アプリ<br/>賃金の正本（つなげない）"]
  M3["M365<br/>相談・連絡の原文"]
  CP["Copilot<br/>整理と登録案"]

  NG -->|"決裁ID・決裁枠を参照"| KS
  NG -->|"執行を照合（OBIC突合）"| OB
  NG -->|"AI用ファイルを書き出す"| CP
  CP -->|"Excel登録票（仮登録へ）"| NG
  CP -->|"WorkIQで参照"| M3
  CP -.->|"将来：MCPで仮登録"| NG
  M3 -.->|"未決：Outlookの予定連携"| NG
  NG ~~~ RO
```

- 予算は、承認以後の状態を扱う。承認前の予算編成も、承認以後の状態をシミュレーションする作業として範囲の内。
- 予算の承認から執行まではこのアプリ。執行以後は OBIC が正本。画面の「支払」は執行額を表す。
- 連絡の中身はメールや Teams が持つ。担当者がメールの内容を記録に書き写すことはしない。

## 5. NewGanttを使った業務の流れ：探索 → 確定 → 実行

散らばった話を整理し、仮登録と差分確認を経て、担当者が実行できる仕事にする。これはNewGantt開発者が目指す業務の骨格で、細かい分岐は書かない。

画面や機能を考えるときは、この流れのどこに当たり、誰が操作するかを先に確かめる。

管理職の月次定例、プロジェクトの予定、予算編成、業務分担は、どれもこの同じ型で回す。会議ではみんなで仮登録を直し、本登録は会議の後に管理職が行う。

- 実線：現在目指す流れ
- `opt 将来案` の点線：もっと将来の目指す流れ
- 開いた矢じりの点線：担当者の M365 での活動

```mermaid
sequenceDiagram
  participant M365
  participant Mgr as 管理職<br/>目的系列・分担を決める
  participant Cop as Copilot<br/>文脈を読み、登録案を作る
  participant NG as NewGantt<br/>約束の正本
  participant Own as 担当者<br/>引き受けた仕事を進める

  rect rgba(36, 88, 169, 0.06)
    Note over M365,Own: 探索
    NG->>Mgr: AI用ファイルを書き出す（案件・担当・予算など）
    Mgr->>Cop: 雑談とAI用ファイルを渡す
    Cop->>M365: WorkIQでM365のやり取りを直接参照
    Cop->>Mgr: 整理案・判断事項（現在はExcel登録票）
    Note over Mgr: 情報を縮減し、目的系列を整える
  end

  rect rgba(104, 71, 147, 0.06)
    Note over M365,Own: 確定
    Mgr->>NG: 確認したExcel登録票を一括で仮登録
    Note over NG: 一括登録は必ず仮登録セットへ
    opt 将来案
      Cop-->>NG: 承認後、MCPでAIが自動仮登録
    end
    Mgr->>Own: ヒアリング・雑談
    Own->>Mgr: 報告
    NG->>Mgr: 現在との差分を提示（追加・変更・紐づけ）
    Mgr->>NG: 差分を確認し、調整して本登録
  end

  rect rgba(9, 105, 88, 0.06)
    Note over M365,Own: 実行
    NG->>Own: 担当する仕事が見える
    Own->>NG: 仕事を進め、結果を記録
    NG->>Mgr: 進捗・活動・執行の結果を次の計画に返す
    Own--)M365: M365の活動
  end
```

## 6. ER図｜4次元（タスク、活動、予算、ユーザー）

論理ER図。単票を「カード」と呼ぶ。保存形式は設計時に確かめる。キーの `FK` のうち、コメントが「任意」で始まるものは任意の参照（FK?）。区画をまたぐ参照先は、PKだけを持つ参照用のエンティティで示す。

### 6.1 タスク：構成・関係・担当

```mermaid
erDiagram
  Project["プロジェクト"] {
    id project_id PK "プロジェクトID"
    text name "名称・公開範囲"
    text department_label "部署ラベル"
  }
  Unit["ユニット"] {
    id unit_id PK "ユニットID"
    id project_id FK "プロジェクトID"
    text attrs "名称・責任者・期日・終了状態"
  }
  Task["タスク"] {
    id task_id PK "タスクID"
    id project_id FK "プロジェクトID"
    id unit_id FK "任意：ユニットID"
    id parent_task_id FK "任意：親タスクID（TODOは親子の特殊な形）"
    id assignee_requester FK "任意：担当者・依頼者"
    text attrs "件名・状態・進捗・予定工数"
    date dates "開始日・期日・説明"
  }
  TaskDependency["タスク依存"] {
    id predecessor_id PK, FK "先行タスク"
    id successor_id PK, FK "後続タスク"
    text kind PK "種別（例：ブロック）"
  }
  Person["個人（ユーザーを参照）"] {
    id person_id PK "個人ID"
  }

  Project ||--o{ Unit : "ユニットを束ねる"
  Project ||--o{ Task : "タスクのプロジェクト"
  Unit |o--o{ Task : "任意に束ねる"
  Task |o--o{ Task : "親子"
  Task ||--o{ TaskDependency : "先行"
  Task ||--o{ TaskDependency : "後続"
  Person |o--o{ Task : "担当・依頼"
```

### 6.2 活動：活動分類・タグ・業務分担・予定と実績

```mermaid
erDiagram
  Person["個人（ユーザーを参照）"] {
    id person_id PK "個人ID"
  }
  Group["グループ（ユーザーを参照）"] {
    id group_id PK "グループID"
  }
  Task["タスク（タスクを参照）"] {
    id task_id PK "タスクID"
  }
  ActivityCard["活動カード"] {
    id card_id PK "活動カードID"
    id person_id FK "記録対象の個人"
    id task_id FK "任意：タスクID"
    id group_id FK "タグを置いたグループID"
    id tag_id FK "タグID"
    id planned_card_id FK "任意：元の予定の活動カードID"
    text record "予定／実績・日付・記録単位"
    text time "開始／終了または時間"
    text body "タイトル・メモ・処理件数"
    text source "出所（例：Outlook）"
  }
  WorkAssignment["業務分担"] {
    id group_id PK, FK "グループID"
    id tag_id PK, FK "タグID（木のリーフ）"
    id person_id PK, FK "担当の個人ID"
    date valid_from PK "開始日"
    date valid_to "終了日"
    flag is_primary "主担当"
  }
  GroupActivityClass["グループの活動分類（分類項）"] {
    id class_id PK "分類項ID"
    id group_id FK "グループID"
    id parent_class_id FK "任意：親の分類項ID（深さに上限なし）"
    text attrs "分類項名・表示順"
  }
  GroupTag["グループの木に置いたタグ"] {
    id group_id PK, FK "グループID"
    id tag_id PK, FK "タグID"
    id class_id FK "置く分類項ID"
    text attrs "表示順・有効期間"
  }
  Tag["タグ"] {
    id tag_id PK "タグID"
    text name "名称"
  }

  Person ||--o{ ActivityCard : "本人の記録"
  Task |o--o{ ActivityCard : "任意：タスクの活動"
  ActivityCard |o--o{ ActivityCard : "予定から実績へ"
  GroupTag ||--o{ ActivityCard : "2項目の複合FK・必須"
  GroupTag ||--o{ WorkAssignment : "業務分担"
  Person ||--o{ WorkAssignment : "担当する"
  Group ||--o{ GroupActivityClass : "分類項を持つ"
  GroupActivityClass |o--o{ GroupActivityClass : "親子"
  GroupActivityClass ||--o{ GroupTag : "リーフとしてタグを置く"
  Tag ||--o{ GroupTag : "置かれる"
```

### 6.3 予算：積み上げと執行

```mermaid
erDiagram
  Group["グループ（ユーザーを参照）"] {
    id group_id PK "グループID"
  }
  Task["タスク（タスクを参照）"] {
    id task_id PK "タスクID"
  }
  AccountCard["科目カード"] {
    code account_cd PK "勘定科目CD"
    code sub_account_cd PK "勘定補助科目CD"
    id group_id PK, FK "グループID"
    calc total "算出：明細から集計"
  }
  Subject["件名"] {
    id subject_id PK "件名ID（共通の「件名なし」を用意）"
    text attrs "名称・年度・対象期間"
    text approval "決裁ID・決裁枠・複数年度総枠"
  }
  AccountSubject["科目カード × 件名"] {
    code account_cd PK, FK "勘定科目CD"
    code sub_account_cd PK, FK "勘定補助科目CD"
    id group_id PK, FK "グループID"
    id subject_id PK, FK "件名ID"
  }
  BudgetLine["予算明細"] {
    id line_id PK "明細ID"
    id account_subject FK "科目カード × 件名（4項目）"
    text attrs "明細名・管理区分・積算根拠"
    money amounts "月別予算・月未定額・補正額"
  }
  Execution["執行"] {
    id execution_id PK "執行ID"
    id line_id FK "予算明細ID"
    id execution_task_id FK "任意：執行タスクID"
    money planned "取引先・予定月／予定額"
    money actual "執行月／執行額・訂正種別"
    calc status "算出：確定状態"
  }

  Group ||--o{ AccountCard : "科目カードを持つ"
  AccountCard ||--o{ AccountSubject : "科目でまとめる"
  Subject ||--o{ AccountSubject : "件名でまとめる"
  AccountSubject ||--o{ BudgetLine : "すべての明細が参照"
  BudgetLine ||--o{ Execution : "執行内訳"
  Task |o--o{ Execution : "執行タスク"
```

### 6.4 ユーザー：個人・所属・プロジェクト参加

```mermaid
erDiagram
  Person["個人"] {
    id person_id PK "個人ID"
    text display_name "表示名"
    text primary_label "主所属ラベル"
    text roles "権限・役割"
  }
  GroupMembership["グループ所属"] {
    id person_id PK, FK "個人ID"
    id group_id PK, FK "グループID"
    flag is_group_admin "グループ管理者フラグ"
  }
  Group["グループ"] {
    id group_id PK "グループID"
    text name "名称"
  }
  Project["プロジェクト（タスクを参照）"] {
    id project_id PK "プロジェクトID"
  }
  ProjectParticipation["プロジェクト参加"] {
    id participation PK "プロジェクト＋参加主体"
    id project_id FK "プロジェクトID"
    id person_id FK "任意：個人ID"
    id group_id FK "任意：グループID"
    text attrs "ロール・備考"
  }

  Person ||--o{ GroupMembership : "所属する"
  Group ||--o{ GroupMembership : "所属者"
  Project ||--o{ ProjectParticipation : "参加"
  Person |o--o{ ProjectParticipation : "個人の直接参加"
  Group |o--o{ ProjectParticipation : "グループとして参加"
```

## 7. ER図｜登録・反映とスナップショット

一括登録の案を現在と比較して本登録する。タスクと予算は、スナップショットで過去の状態を残す。変更対象（タスク・予算明細など）の定義は §6 を参照。

```mermaid
erDiagram
  Manager["個人（管理職）"] {
    id person_id PK "個人ID（案を確認して反映）"
  }
  StagingSet["仮登録セット"] {
    id staging_set_id PK "仮登録セットID"
    id manager_person_id FK "管理職の個人ID"
    text source "取込経路・出どころ"
    text status "確認中／本登録済みなど"
    text baseline "比較の基準を特定する情報"
  }
  ChangeProposal["変更案"] {
    id proposal_id PK "変更案ID"
    id staging_set_id FK "仮登録セットID"
    ref target "対象種別＋既存の識別子"
    text change "追加・更新・関連の変更"
    text candidates "候補値・判断が必要な点"
    text decision "採用・保留の判断"
  }
  Snapshot["スナップショット（タスク・予算）"] {
    id snapshot_id PK "スナップショットID"
    id staging_set_id FK "任意：本登録した仮登録セットID"
    text scope "対象（タスク・予算明細の範囲）"
    text taken "取得日時・取得者"
    text content "その時点の内容"
  }
  ChangeTarget["変更対象（タスク・予算明細など）"] {
    ref target "種別に応じて照合（新規なら既存IDなし）"
  }

  Manager ||--o{ StagingSet : "確認して反映"
  StagingSet ||--o{ ChangeProposal : "変更案をまとめる"
  ChangeProposal }o..o| ChangeTarget : "種別と識別子で照合"
  StagingSet |o--o{ Snapshot : "任意：本登録と結ぶ"
  Snapshot }o..o{ ChangeTarget : "その時点の状態を写す"
```

差分の例：

| 対象 | 現在 | 仮登録 |
|---|---|---|
| タスク A | 親タスク B | 親タスク C |

目的系列がどこにつながり直すかを確認して本登録する。

## 8. 図で書けない規則

### 禁じる関係

- **時間と金を直接つなげない。** 賃金は労務アプリが正本なので、活動の時間から人件費や原価を出さない。準委任の外注など、時間の消費が金の消費を生む契約は、執行として扱う。
- **予算明細からプロジェクトを直接参照しない。** プロジェクトへは執行タスクからたどる。
- **TODO を別のオブジェクトにしない。** TODO はタスクの親子の特殊な形。
- **ユニットに意味を持たせない。** ユニットはタスクの入れ物で、意味は中立（期間でも成果物でもない）。

### 約束と金

- 金と約束は、執行を通じてつながる。執行タスクが約束になる。
- 予算は発生基準なので、金は執行（＝検収）で完了する。請求の受け取りや支払の手続きは、後続の約束（タスク）として扱う。
- タスクはすべて約束。検収（承認待ち・差し戻し）もタスク。開始日・期日・予定工数は約束の属性。

### 制約

- すべての予算明細は「科目カード × 件名」の組に属する。固有の件名がない明細は、共通の「件名なし」を使う。一つの件名を複数の科目カードで使える。
- 「算出」の値（科目カードの集計、執行の確定状態）は、明細と執行から求める。
- 執行は、既定の検収・締め規約に従う。
- 活動カードは、タグを必ず一つ持ち、そのタグを置いたグループのIDとの組で参照する。どの分類項の下かは、この組からたどる。
- 活動カードの記録単位は、時刻指定・日単位・週単位。週単位は予定に使う。処理件数は、タスクに紐づかない量的業務の測定に使う。
- 活動分類の木は、グループ管理者が分類項を作り、リーフにタグを置いて組み立てる。一つのグループの木の中で、一つのタグは一か所に置く。同じタグでも、グループによって置く分類項が違ってよい。「その他」を用意する。
- 業務分担は、木のリーフ（タグ）に、期間ごとに付け、主担当を示す。分類項は束ねる見出しで、担当を持たない。
- グループ所属は個人とグループの組で、グループごとに管理者かどうかを持つ。
- プロジェクト参加の主体は、個人かグループのどちらか一方。グループのロールは所属者が継承し、直接付与のロールと併存する。
- 部署はラベルとして扱い、グループとは別に持つ。

### 登録

- 一括登録（Excel、将来の MCP）は、必ず仮登録セットに入る。本登録へ直接は入れない。
- AI の案への OK は仮登録の承認。本登録は、現在との差分を確認した後の管理職の判断。
- 案はまとめて確認でき、一部だけ反映でき、その場で直せる。1件ずつ承認させない。確認を、新しい管理のための入力にしない。
- 出どころを残す。仮登録セットは取込経路を、活動カードは出所を持ち、誰が何をもとに入れたか（本人・AI・テンプレート・一括登録）が分かる。
- タスクと予算は、スナップショットで過去の状態を残す。ほかの記録は履歴を持たない。
- 書き出しと一括登録の形は、約束・時間・金・人の概念に沿わせ、AI が読める形にする。
- AI が推測した項目と決めきれない項目だけを目立たせ、人の判断をそこに集める。AI は決めきれない値を未確定のまま出す。

### 業務分担の使い方

- 時間は活動の実績から得る。活動の時間を事前に登録させない。計画は、業務（木のリーフのタグ）ごとに誰が主に受け持つかの割り当てで、紙や Excel の業務分担表に近い。
- 会議の話題の種にする。月をめくりながら「今月は〇〇さん、これが多いね」と聞き、何をやっているかを聞く。記録のタイトルやメモは、話を広げる種で、AI が突き合わせる鍵。軽く書ける一言でよい。綺麗な分析はしない。過去の平均との乖離は、必要なら補助として見る。
- 労いの文脈で使う。担当者の得は、見えないところの仕事が見え、認められること。詰める方向に使われると、記録されなくなる。
- 業務改善は、会話から下から出てくる。会議の前に、AI が記録のタイトルと時間をメールや Teams のやり取りと突き合わせ、気づきを用意する。

### 画面の型

- **単票**はオブジェクトを一つ取り上げ、属性と関連情報を表示する。**一覧**はオブジェクトを複数形として扱う。
- 粒度が単票と一覧をつなぐ。単票では、上の粒度が親へのパンくず、下の粒度が埋め込まれた子の一覧になる。一覧では、粒度が束ねて集計する階層の切り替えになる。
- 関連情報は、ありえる組み合わせのすべては出さない。項目で足りる関連はタブを作らない。

## 9. 未決

| 領域 | 論点 |
|---|---|
| 約束 | ユニットの入れ子 |
| 時間 | 業務分担の主担当の人数に上限を設けるか |
| 時間 | タスク外活動の集計先に、活動カードが持つグループをどう使うか |
| 時間 | タグそのものを誰が追加するか（タグはグループをまたいで共通） |
| 時間 | Outlook の予定連携（API かファイルか） |
| 金 | 年度・予算区分の保持先と、勘定補助科目がない場合のコード |
| 人 | グループの規約（部署ラベルとの関係） |
| 登録 | スナップショットを取る時期（本登録ごとか、定期か）。タスクと予算で仕組みを共通にできるか |
| 連携 | MCP の時期と形。相手と社内事情があり未定。今の設計は、この方向を邪魔しないことだけを守り、MCP の実装や連携を提案しない |
