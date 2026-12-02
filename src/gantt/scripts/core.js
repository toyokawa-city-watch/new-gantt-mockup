
  const Hub = window.parent.MockHub;
  const TODAY = Hub.getState().today || '2026-11-17', YEAR = '2026', START = '2026-04-01', DAYS = 548;
  let RH = 36;   // 令和8年4月〜令和9年9月（決算の認定まで）
  const SCALES = { '日': 28, '週': 10, '月': 3 }; let scale = '週', DW = SCALES[scale];
  const CK = '<span class="box"><svg viewBox="0 0 12 12"><path class="tick" d="M2 6.3 4.8 9 10 3.2"/><path class="dash" d="M3 6h6"/></svg></span>';
  // 管財課（山田・佐藤）、営繕課（鈴木・高橋）、契約検査課（伊藤＝契約、渡辺＝検査員）
  const people = { '山田 太郎': '#5b8def', '佐藤 花子': '#e07a9b', '鈴木 一郎': '#3fae8a', '高橋 次郎': '#d99a3a', '伊藤 美咲': '#8e6bd8', '渡辺 健': '#6b7a8f' };
  const statuses = { '新規': 's-new', '進行中': 's-doing', '承認待ち': 's-review', '差し戻し': 's-return', '完了': 's-done' };
  const COLS = { id: ['番号', 78], subject: ['題名', 272], description: ['説明', 300], status: ['状態', 96], status_updated_on: ['状態更新日', 110], assigned_to: ['担当', 104], requester: ['依頼者', 124], start_date: ['開始日', 88], due_date: ['期日', 80],
    estimated_hours: ['予定工数', 86], project: ['プロジェクト名', 200], fixed_version: ['ユニット', 110], tracker: ['トラッカー', 84], priority: ['優先度', 72] };
  const DEF_W = Object.fromEntries(Object.entries(COLS).map(([k, v]) => [k, v[1]]));
  const ORDER = Object.keys(COLS);
  const GANTT_PRIMARY_COLS = ['id', 'subject', 'status', 'start_date', 'status_updated_on', 'due_date', 'assigned_to', 'requester'];
  const GANTT_ORDER = [...GANTT_PRIMARY_COLS, ...ORDER.filter(k => !GANTT_PRIMARY_COLS.includes(k))];
  const GANTT_DEFAULT = ['subject', 'status', 'due_date', 'assigned_to'];
  const colSets = { gantt: new Set(GANTT_DEFAULT), table: new Set(ORDER) };
  const cur = () => colSets[tlOn ? 'gantt' : 'table'];
  // ===== 庁舎改修プロジェクト（架空データ。市役所の実際の流れに沿って作った） =====
  // 本庁舎 3・4階の照明LED化と会議室の内装改修（令和8年度・第1期）。第2期（1・2階）は令和9年度の予算要求中。
  // 外注はユニットごと：実施設計の委託 → 工事の請負 → 工事監理の委託。予算要求と決算もユニットにして期日順に並べる。
  // ユニットの期日は「支払まで終わる日」（工期末 2/26 のあとに完成検査・引渡し・支払が続くため）。
  // 会社名は架空（A設計事務所など）。金額・期限は一般的な市の例で、特定の市の規則ではない。
  const projects = [{ id: 1, name: '庁舎改修プロジェクト', color: '#246fc4' }, { id: 2, name: '上下水道 更新', color: '#2b9eb3' }, { id: 3, name: '公園 再整備', color: '#5f9e4f' }];
  const versions = [
    { id: 11, p: 1, name: '実施設計 業務委託（A設計事務所）', due: '2026-10-23', closed: true },
    { id: 12, p: 1, name: '改修工事 請負（B建設）', due: '2027-03-26' },
    { id: 13, p: 1, name: '工事監理 業務委託（C設計）', due: '2027-03-19' },
    { id: 10, p: 1, name: '令和9年度 当初予算（第2期 1・2階）', due: '2027-03-24' },
    { id: 15, p: 1, name: '令和8年度 決算', due: '2027-09-30' },
  ];
  const R = (id, p, v, subject, status, who, s, d, est, done, parent) => ({ id, p, v, subject, status, who, s, d, est, done, parent, tracker: '作業', priority: '通常' });
  const Y = '山田 太郎', S = '佐藤 花子', K = '鈴木 一郎', T = '高橋 次郎', I = '伊藤 美咲', W = '渡辺 健';
  const liveRows = [
    // 実施設計の委託（終了したユニット）
    R(1100, 1, 11, '実施設計 業務委託', '完了', K, null, null, null, 100, null),
    R(1101, 1, 11, '仕様書の作成・設計委託料の積算', '完了', K, '2026-04-06', '2026-04-24', 16, 100, 1100),
    R(1102, 1, 11, '指名業者の選定（指名審査会）', '完了', I, '2026-05-07', '2026-05-15', 6, 100, 1100),
    R(1103, 1, 11, '指名競争入札・委託契約の締結', '完了', I, '2026-05-25', '2026-06-03', 8, 100, 1100),
    R(1104, 1, 11, '各課ヒアリング・現地調査', '完了', K, '2026-06-08', '2026-07-03', 24, 100, 1100),
    R(1105, 1, 11, '実施設計図書の確認（中間・最終）', '完了', K, '2026-07-06', '2026-09-11', 32, 100, 1100),
    R(1106, 1, 11, '完了検査（検査員）', '完了', W, '2026-09-24', '2026-09-30', 4, 100, 1100),
    R(1107, 1, 11, '設計委託料の支払', '完了', S, '2026-10-01', '2026-10-23', 3, 100, 1100),
    // 工事の請負
    R(1200, 1, 12, '工事の発注手続き', '進行中', I, null, null, null, 90, null),
    R(1201, 1, 12, '工事費の積算・設計書の作成', '完了', K, '2026-08-24', '2026-09-11', 40, 100, 1200),
    R(1202, 1, 12, '予定価格の決定・一般競争入札の公告', '完了', I, '2026-09-14', '2026-09-28', 6, 100, 1200),
    R(1203, 1, 12, '設計図書の閲覧・質疑への回答', '完了', K, '2026-09-28', '2026-10-09', 10, 100, 1200),
    R(1204, 1, 12, '開札・落札者の決定', '完了', I, '2026-10-20', '2026-10-20', 3, 100, 1200),
    R(1205, 1, 12, '工事請負契約の締結', '完了', I, '2026-10-21', '2026-10-30', 4, 100, 1200),
    R(1206, 1, 12, '前払金の支払（契約額の4割）', '進行中', S, '2026-11-02', '2026-11-20', 3, 50, 1200),
    R(1210, 1, 12, '説明・周知', '進行中', Y, null, null, null, 60, null),
    R(1211, 1, 12, '庁内説明会（3・4階の各課）', '完了', Y, '2026-11-04', '2026-11-06', 6, 100, 1210),
    R(1212, 1, 12, '来庁者への周知（市HP・広報紙・館内掲示）', '進行中', Y, '2026-11-04', '2026-11-13', 4, 60, 1210),
    R(1213, 1, 12, '総務委員会への工事の報告（12月定例会）', '新規', Y, '2026-12-08', '2026-12-08', 3, 0, 1210),
    R(1214, 1, 12, '庁内説明会の質問への回答（庁内掲示板）', '進行中', Y, '2026-11-09', '2026-11-17', 3, 60, 1210),
    R(1220, 1, 12, '施工（3階）', '進行中', T, null, null, null, 20, null),
    R(1221, 1, 12, '施工計画書・工程表の確認', '完了', T, '2026-11-02', '2026-11-10', 6, 100, 1220),
    R(1222, 1, 12, '3階 各課の仮移転（書類・備品の移動）', '進行中', S, '2026-11-12', '2026-11-19', 12, 70, 1220),
    R(1227, 1, 12, '3階 会議室の代わりの部屋の確保（別館・市民館）', '進行中', Y, '2026-11-16', '2026-11-20', 4, 30, 1220),
    R(1223, 1, 12, '3階 既存照明・天井材の撤去（閉庁日）', '新規', T, '2026-11-21', '2026-11-23', 4, 0, 1220),
    R(1224, 1, 12, '3階 LED照明・調光設備の設置', '新規', T, '2026-11-24', '2026-12-11', 8, 0, 1220),
    R(1225, 1, 12, '3階 内装（天井・床・壁）の改修', '新規', K, '2026-12-07', '2026-12-24', 8, 0, 1220),
    R(1226, 1, 12, '3階 中間検査・各課の戻り', '新規', W, '2026-12-25', '2026-12-28', 4, 0, 1220),
    R(1230, 1, 12, '施工（4階）・完成', '新規', T, null, null, null, 0, null),
    R(1231, 1, 12, '4階 各課の仮移転・既存照明の撤去', '新規', S, '2027-01-05', '2027-01-11', 10, 0, 1230),
    R(1232, 1, 12, '4階 照明・内装の改修', '新規', T, '2027-01-12', '2027-02-19', 16, 0, 1230),
    R(1233, 1, 12, '完成検査（工事検査員）', '新規', W, '2027-02-26', '2027-03-05', 6, 0, 1230),
    R(1234, 1, 12, '引渡し・完成図書の受領', '新規', K, '2027-03-08', '2027-03-10', 3, 0, 1230),
    R(1235, 1, 12, '工事代金の支払（前払金を差し引いた残額）', '新規', S, '2027-03-10', '2027-03-26', 3, 0, 1230),
    R(1236, 1, 12, '繰越明許費の要否の確認（2月補正予算）', '新規', Y, '2027-01-12', '2027-01-22', 4, 0, null),
    R(1007, 1, null, '第3期（5・6階）の進め方の検討メモ', '新規', Y, null, null, 4, 0, null),
    // 工事監理の委託
    R(1300, 1, 13, '工事監理 業務委託', '進行中', K, null, null, null, 30, null),
    R(1301, 1, 13, '指名競争入札・監理委託契約の締結', '完了', I, '2026-10-05', '2026-10-23', 4, 100, 1300),
    R(1302, 1, 13, '定例の工程会議（毎週木曜・議事録の確認）', '進行中', K, '2026-11-05', '2027-02-25', 30, 15, 1300),
    R(1303, 1, 13, '監理報告書の確認・完了検査', '新規', W, '2027-03-01', '2027-03-05', 4, 0, 1300),
    R(1304, 1, 13, '監理委託料の支払', '新規', S, '2027-03-08', '2027-03-19', 2, 0, 1300),
    // 令和9年度の予算要求（第2期）
    R(1000, 1, 10, '令和9年度 予算要求（第2期 1・2階の改修）', '進行中', Y, null, null, null, 40, null),
    R(1001, 1, 10, '第2期の概算工事費の算出', '完了', K, '2026-10-01', '2026-10-16', 16, 100, 1000),
    R(1002, 1, 10, '予算要求書・事業説明資料の作成', '完了', Y, '2026-10-19', '2026-11-06', 20, 100, 1000),
    R(1003, 1, 10, '財政課ヒアリング', '新規', Y, '2026-11-25', '2026-11-25', 3, 0, 1000),
    R(1004, 1, 10, '追加資料の提出（見積の比較・国の補助金の活用）', '新規', S, '2026-11-26', '2026-12-11', 8, 0, 1000),
    R(1005, 1, 10, '市長査定・予算の内示', '新規', Y, '2027-01-18', '2027-01-29', 4, 0, 1000),
    R(1006, 1, 10, '3月定例会 予算審議への答弁の準備', '新規', Y, '2027-02-22', '2027-03-19', 12, 0, 1000),
    // 令和8年度の決算
    R(1500, 1, 15, '令和8年度 決算（庁舎改修事業）', '新規', Y, null, null, null, 0, null),
    R(1501, 1, 15, '出納整理期間の支払の確認（5/31 出納閉鎖）', '新規', S, '2027-04-01', '2027-05-31', 8, 0, 1500),
    R(1502, 1, 15, '主要な施策の成果説明書の作成', '新規', Y, '2027-06-01', '2027-06-25', 16, 0, 1500),
    R(1503, 1, 15, '事務事業評価シートの作成', '新規', S, '2027-06-14', '2027-07-02', 10, 0, 1500),
    R(1504, 1, 15, '決算審査（監査委員）への説明', '新規', Y, '2027-07-12', '2027-07-30', 8, 0, 1500),
    R(1505, 1, 15, '9月定例会 決算認定への答弁の準備', '新規', Y, '2027-08-30', '2027-09-24', 10, 0, 1500),
    // 別のプロジェクト
    R(301, 2, null, '配水管更新工事の積算資料の作成', '進行中', T, '2026-11-12', '2026-11-16', 8, 20, null),
    R(302, 2, null, '住民説明会の案内（自治会への回覧）', '新規', null, '2026-11-19', '2026-11-27', 2, 0, null),
    R(303, 2, null, '住民説明会の開催（地区市民館）', '新規', null, '2026-12-05', '2026-12-05', 4, 0, null),
  ];
  // 説明（Redmine のタスクの説明。表では1行目だけを出し、全文はマウスを乗せると出る）
  const DESC = {
    1100: '本庁舎3・4階の照明LED化と会議室の内装改修の実施設計。委託料 1,320万円（税込）。\n成果品：設計図・設計書（数量計算書）・工事費の概算・工程の案。',
    1101: '基本設計（令和7年度）をもとに、実施設計の仕様書を作る。設計委託料は国の技術者単価で積算する。',
    1102: '業者の格付けと実績から5者を選ぶ案を作り、指名審査会に諮る。',
    1103: '5者で入札。A設計事務所が落札（予定価格の92%）。契約書・契約保証の確認まで。',
    1104: '3・4階の各課から、会議室の使い方・コンセントの位置・照明の明るさの要望を聞く。\n天井裏の配線とアスベスト含有の有無を現地で確かめる（調査結果：含有なし）。',
    1105: '中間（7月末）と最終（9月上旬）の2回、図面と設計書を確認する。\n指摘：4階の非常照明の位置、会議室の調光の段数。',
    1106: '契約検査課の検査員が成果品を検査する。完了の届から10日以内に行う。',
    1107: '請求書を受け取ってから30日以内に支払う（政府契約の支払遅延防止等に関する法律を準用）。',
    1200: '工事費 9,680万円（税込）。一般競争入札。\n議会の議決が要る額（条例の基準額）に満たないため、議決は不要。',
    1201: '設計書の数量に、県の単価と物価資料の単価を当てて工事費を積算する。',
    1202: '予定価格と最低制限価格を決め、市のHPで公告する。入札参加資格：建築一式の格付けA、市内または近隣に営業所。',
    1203: '入札参加者からの質問に回答書で答え、全参加者に公開する。図面の誤記1件を訂正。',
    1204: '電子入札で開札。4者が参加し、B建設が落札。',
    1205: '契約書の取り交わし、契約保証（契約額の1割）・工程表・現場代理人の届を確認する。',
    1206: '前払金保証事業会社の保証証書を受け取り、契約額の4割（3,872万円）を支払う。\n請求から支払まで14日を目安にする。',
    1210: '工事中の騒音・会議室の使用中止・窓口の一時移転を、職員と来庁者に知らせる。',
    1211: '3・4階の各課（8課）の職員向け。仮移転の日程・荷物の梱包・電話の転送を説明。資料は庁内の掲示板へ。',
    1212: '市HPに工事のお知らせを掲載し、広報紙12月号にも載せる（原稿の締切 11/13。広報課から修正の依頼が来て遅れている）。\n1階の案内と各フロアのエレベーター前に掲示する。',
    1214: '説明会のあとに届いた質問（電話の転送・会議室の予約・鍵の受け渡し）に答え、庁内掲示板のQ&Aに載せる。',
    1227: '工事中に使えなくなる3階の会議室（週12コマ）の代わりに、別館の会議室と市民館を押さえる。',
    1007: '第2期のあとの5・6階をどう進めるか、課内で話すためのメモ。期日はまだ決めていない。',
    1213: '12月定例会の総務委員会で、工事の進み具合と仮移転の状況を報告する（所管事務の報告）。',
    1220: '3階から先に施工し、中間検査のあと4階へ移る。騒音の出る作業は閉庁日に行う。',
    1221: 'B建設から出た施工計画書・工程表・使う資材の一覧を確かめる。監理者（C設計）の意見をつける。',
    1222: '3階の会議室・倉庫の書類と備品を、別館2階の仮の会議室へ移す。\n個人情報を含む書類は施錠できる箱で運ぶ。',
    1223: '土日と祝日（11/23）の閉庁日に撤去する。産業廃棄物の管理票（マニフェスト）を受け取る。',
    1224: '調光つきLED照明 146台。非常照明・誘導灯も同時に更新する。',
    1225: '天井（岩綿吸音板）・床（タイルカーペット）・壁の塗装を改修する。',
    1226: '3階の工事が終わった段階で、市の検査員が出来形を確かめる。そのあと各課が3階へ戻る。',
    1230: '4階の改修と工事全体の完成・引渡し・支払まで。',
    1231: '4階の各課を3階の空いた会議室へ一時移す。撤去は閉庁日に行う。',
    1232: '照明LED化（112台）と内装改修。3階で見つかった不具合（調光の段数）を反映する。',
    1233: '工事完了の届を受けてから14日以内に、工事検査員が完成検査を行う。',
    1234: '完成図・保守の説明書・保証書を受け取り、財産台帳（建物の付属設備）に載せる。',
    1235: '請求を受けてから40日以内に支払う。前払金 3,872万円を差し引いた残額 5,808万円。',
    1236: '工期が3月末を越える見込みなら、2月補正で繰越明許費を設定する必要がある。\n4階の工程の遅れが2週間を超えたら財政課に相談する。',
    1300: '工事監理（施工が設計図どおりかの確認）の委託。委託料 495万円（税込）。',
    1301: '指名競争入札（3者）。C設計が落札。',
    1302: '毎週木曜の10時から、B建設・C設計・管財課・営繕課で工程と安全を確かめる。議事録はC設計が作る。',
    1303: '監理報告書（写真・検査記録）を受け取り、検査員が完了検査を行う。',
    1304: '請求を受けてから30日以内に支払う。',
    1000: '第2期（1・2階）の改修工事費を令和9年度当初予算に要求する。概算 1億2,400万円。\n国の補助金（省エネ設備の導入）を使えるかも検討する。',
    1001: '第1期の落札額と設計単価から、1・2階の工事費を見積もる。',
    1002: '要求書・事業の目的・効果（電気代の削減額）の説明資料を作り、財政課へ出す（締切 11/6）。',
    1003: '財政課の担当と、要求額の根拠・工事を分けて行う理由・補助金の見込みを話し合う。',
    1004: 'ヒアリングで求められた資料：3者の参考見積の比較、補助金の要件と申請の時期。',
    1005: '市長査定の結果を受けて、内示の額と事業の内容を確かめる。',
    1006: '総務委員会と本会議で予想される質問への答弁を作る。課長・部長の確認を受ける。',
    1500: '令和8年度の庁舎改修事業の決算をまとめ、9月定例会の決算認定まで対応する。',
    1501: '3月末までに終わった仕事の支払を、出納閉鎖（5/31）までに済ませたか確かめる。',
    1502: '決算書と一緒に議会へ出す書類。事業費・財源・成果（電気使用量の削減の見込み）を書く。',
    1503: '行政評価の事務事業評価シート。目標と実績、改善点を書く。',
    1504: '監査委員の決算審査で、事業の内容と支出の根拠を説明する。指摘があれば記録する。',
    1505: '決算特別委員会での質問を想定して答弁を作る。',
    301: '令和8年度の配水管更新工事の積算資料。単価は最新の物価資料による。',
    302: '地区の自治会長を通じて、説明会の案内を回覧してもらう。',
    303: '工事の内容・期間・通行止めの時間帯を説明する。質問と回答は議事録にまとめて市HPに載せる。',
  };
  const TRACKERS = ['発注・契約', '庁内調整・周知', '施工・検査', '予算・決算', '検討・問合せ'];
  const CATEGORIES = ['3階（照明・内装）', '4階（照明・内装）', '1・2階（第2期）', '5・6階（第3期）', '庁舎全体・共通', '上下水道設備'];
  function inferTracker(r) {
    const s = r.subject || '';
    if (/入札|契約|積算|設計|支払|発注|見積|落札|公告|委託/.test(s)) return '発注・契約';
    if (/施工|撤去|設置|内装|改修|検査|引渡し|工程/.test(s)) return '施工・検査';
    if (/予算|査定|決算|答弁|出納|評価|ヒアリング/.test(s)) return '予算・決算';
    if (/検討|要否|確認/.test(s)) return '検討・問合せ';
    return '庁内調整・周知';
  }
  function inferCategory(r) {
    if (r.p === 2) return '上下水道設備';
    const s = r.subject || '';
    if (/3階|別館|会議室/.test(s) || r.parent === 1220 || r.id === 1220) return '3階（照明・内装）';
    if (/4階/.test(s) || r.parent === 1230 || r.id === 1230) return '4階（照明・内装）';
    if (/第2期|1・2階/.test(s) || r.v === 10) return '1・2階（第2期）';
    if (/第3期|5・6階/.test(s)) return '5・6階（第3期）';
    return '庁舎全体・共通';
  }
  liveRows.forEach(r => {
    r.desc = DESC[r.id] || '';
    r.tracker = inferTracker(r);
    r.category = inferCategory(r);
  });
  // 依存関係（先行 → 後続）
  const LIVE_RELS = [
    [1101, 1102], [1102, 1103], [1103, 1104], [1104, 1105], [1105, 1106], [1106, 1107], [1105, 1201],
    [1201, 1202], [1202, 1203], [1203, 1204], [1204, 1205], [1205, 1206], [1205, 1221], [1205, 1301], [1301, 1302],
    [1211, 1222], [1221, 1222], [1211, 1214], [1222, 1223], [1223, 1224], [1224, 1226], [1225, 1226], [1226, 1231], [1231, 1232], [1232, 1233], [1233, 1234], [1234, 1235],
    [1233, 1303], [1303, 1304], [1001, 1002], [1002, 1003], [1003, 1004], [1004, 1005], [1005, 1006],
    [1235, 1501], [1304, 1501], [1501, 1502], [1502, 1504], [1504, 1505], [302, 303],
  ];


  // The parent owns the registered data. The frame edits clones, never aliases.
  let projectCatalog = ganttProjectCatalog(Hub.getState().projects || [], Hub.canViewProject);

  Object.keys(people).forEach(k=>delete people[k]);
  (Hub.getState().people || []).forEach(p=>{people[p.name]=p.color || '#64748b';});
  projects.splice(0,projects.length,...projectCatalog.filter(project => !project.organizingFolder));
  versions.splice(0,versions.length,...(Hub.getState().versions || []).map(v=>({...v})));
  liveRows.splice(0,liveRows.length,...(Hub.getState().rows || []).filter(r=>Hub.canViewIssue(r.id)).map(r=>({...r,est:r.est==null?null:Number(r.est),done:Number(r.done||0),requester:r.requester || Hub.who()})));
  LIVE_RELS.splice(0,LIVE_RELS.length,...(Hub.getState().relations || []).map(r=>Array.isArray(r)?[...r]:[r.from,r.to]));

  // ===== v3：見ている計画（世界） =====
  // live＝現在の Redmine（即時反映）／draft＝現在＋自分の仮登録／s1・s2＝保存した記録（読むだけ）
  // 記録は Snapshot の 13 項目だけ（説明・トラッカー・優先度・依存関係は残っていない）。範囲は記録したプロジェクトだけ。
  // 記録は保存した日の計画（13 項目だけ）。モックでは今の計画から作る：
  //   10/1「基準計画」…開札を 10/13 に予定していた（今より 1 週早い）。工期末 2/19。総務委員会の報告・繰越明許の確認はまだ無い
  //   11/2「工事契約時」…契約は予定どおり。3階の仮移転を 11/5 から始める予定だった（今は庁内説明会のあと 11/12 から）
  function mkSnap(date, shift, extra) {
    const items = {}, add = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
    for (const r of liveRows) {
      if (r.p !== 1 || [1213, 1214, 1227, 1236, 1007].includes(r.id)) continue;
      const o = {}; const leaf = !liveRows.some(x => x.parent === r.id);
      if (leaf) { const n = shift(r); o.s = r.s && add(r.s, n); o.d = r.d && add(r.d, n); if (extra[r.id]) [o.s, o.d] = extra[r.id]; }
      o.status = leaf && o.d < date && r.status === '完了' ? '完了' : leaf && o.s < date ? '進行中' : '新規';
      o.done = o.status === '完了' ? 100 : o.status === '進行中' ? 50 : 0;
      items[r.id] = o;
    }
    return items;
  }
  const SNAPS = {
    s1: { name: '基準計画', date: '2026-10-01', by: '山田 太郎', p: [1], vdue: { 10: '2027-03-24', 11: '2026-10-23', 12: '2027-03-19', 13: '2027-03-12', 15: '2027-09-30' },
      items: mkSnap('2026-10-01', r => (r.v === 12 || r.v === 13) && r.s >= '2026-10-20' ? -7 : 0, { 1203: ['2026-09-28', '2026-10-02'] }) },
    s2: { name: '工事契約時', date: '2026-11-02', by: '山田 太郎', p: [1], vdue: { 10: '2027-03-24', 11: '2026-10-23', 12: '2027-03-26', 13: '2027-03-19', 15: '2027-09-30' },
      items: mkSnap('2026-11-02', r => r.v === 12 && r.s >= '2026-11-12' && r.s < '2027-01-01' ? -7 : 0, {}) },
  };
  const cloneRows = list => list.map(r => ({ ...r }));
  function buildScenarioRows(shiftFn) {
    return liveRows.filter(r => !r.isNew).map(r => {
      const o = { ...r };
      const leaf = !liveRows.some(x => x.parent === r.id);
      if (leaf && o.s && o.d) {
        const d = shiftFn(o);
        if (d) { o.s = add(o.s, d); o.d = add(o.d, d); }
      }
      return o;
    });
  }
  const SCENARIOS = {
    sc1: { name: '工期短縮（休日施工あり）', sub: '編集可・3階施工を1週前倒し試算', rows: null },
    sc2: { name: '第2期 予算前倒し案', sub: '編集可・令和9年度予算要求を2週前倒し', rows: null },
  };
  let nextScId = 3;
  function ensureScenarioRows(key) {
    const sc = SCENARIOS[key];
    if (!sc) return liveRows;
    if (!sc.rows) {
      if (key === 'sc1') sc.rows = buildScenarioRows(r => r.v === 12 && r.s >= '2026-11-21' ? -7 : 0);
      else if (key === 'sc2') sc.rows = buildScenarioRows(r => r.v === 10 && r.s >= '2026-11-20' ? -14 : 0);
      else sc.rows = cloneRows(liveRows.filter(r => !r.isNew));
    }
    return sc.rows;
  }
  const WORLD = {
    live: { name: '現在（Redmine）', dot: '', sub: '編集はすぐ Redmine に反映' },
    draft: { name: '仮登録', dot: 'draft', sub: '現在＋自分の変更。反映するまで Redmine は変わらない' },
    sc1: { name: '計画案「工期短縮（休日施工あり）」', dot: 'sc', sub: '編集可・3階施工を1週前倒し試算' },
    sc2: { name: '計画案「第2期 予算前倒し案」', dot: 'sc', sub: '編集可・令和9年度予算要求を2週前倒し' },
    s1: { name: '10/1「基準計画」', dot: 'snap', sub: '読むだけ・山田 太郎 が保存' },
    s2: { name: '11/2「工事契約時」', dot: 'snap', sub: '読むだけ・山田 太郎 が保存' },
  };
  const isSnap = w => Object.prototype.hasOwnProperty.call(SNAPS, w);
  const isScenario = w => Object.prototype.hasOwnProperty.call(SCENARIOS, w);
  let world = 'live', overlay = 'none', order = 'tree', liveAt = '11/17 10:24', draftAt = null;
  let rows = liveRows, rels = LIVE_RELS;
  const snapRows = sid => { const S = SNAPS[sid]; return S.rows ? S.rows.filter(r => Hub.canViewIssue(r.id) || r.isNew).map(r => ({...r,snap:true})) : liveRows.filter(r => !r.isNew && S.items[r.id]).map(r => ({...r,...S.items[r.id],desc:null,tracker:null,priority:null,snap:true})); };
  // 他の人が Redmine で変えたこと（モック用）。仮登録でも変えた項目は、仮登録の値を残して「反映の時に競合」として扱う
  const EXT_PLAN = [
    { id: 1224, f: 'd', to: '2026-12-15', who: '高橋 次郎', at: '11/17 11:02' },   // B建設から照明器具の納期が遅れると連絡
    { id: 1213, f: 'who', to: '佐藤 花子', who: '山田 太郎', at: '11/17 11:15' },
    { id: 1225, f: 's', to: '2026-12-09', who: '鈴木 一郎', at: '11/17 11:40' },
  ];
  const ext = [];
  let byId = Object.fromEntries(rows.map(r => [r.id, r]));
  const kids = id => rows.filter(r => r.parent === id);
  const total = r => kids(r.id).length ? kids(r.id).reduce((a, k) => a + (total(k) || 0), 0) : r.est;
  const span = r => { const k = kids(r.id); if (!k.length) return [r.s, r.d]; const ss = k.map(span); return [ss.map(x => x[0]).filter(Boolean).sort()[0], ss.map(x => x[1]).filter(Boolean).sort().at(-1)]; };
  const collapsed = new Set(versions.filter(v => v.closed).map(v => 'v' + v.id)), checked = new Set(), changed = new Map();
  let mode = 'immediate', sel = null, gw = null, tlOn = true, nextId = 9001;

  const dayMs = 864e5, t0 = Date.parse(START + 'T00:00:00Z');
  const idx = d => Math.round((Date.parse(d + 'T00:00:00Z') - t0) / dayMs);
  const add = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * dayMs).toISOString().slice(0, 10);
  const fd = v => !v ? '<span class="muted">—</span>' : v.startsWith(YEAR) ? `${+v.slice(5, 7)}/${+v.slice(8, 10)}` : `${v.slice(0, 4)}/${+v.slice(5, 7)}/${+v.slice(8, 10)}`;
  const fdt = v => fd(v).replace(/<[^>]+>/g, '');
  // 期日超過の基準日：記録を見ている時は記録した日（その時点の計画として見る）
  const refDay = () => isSnap(world) ? SNAPS[world].date : TODAY;
  const isLate = r => r.d && r.d < refDay() && r.status !== '完了';
  const vdue = vid => isSnap(world) ? SNAPS[world].vdue[vid] : versions.find(v => v.id === vid)?.due;
  const depth = r => { let n = 0; const seen = new Set(); for(let p=r.parent; p && byId[p] && !seen.has(p); p=byId[p].parent){seen.add(p);n++;} return n; };
  const tw = key => `<button type="button" class="tw" data-tw="${key}" aria-label="開閉" aria-expanded="${!isRowCollapsed(key)}" ${quickSelected.size ? 'disabled' : ''}><svg viewBox="0 0 10 10"><path d="M3 2 7 5 3 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;

  // 動かすと一緒に動くもの：子（親を動かした時）と後続をたどった末端のタスク
  function affected(ids) {
    const out = new Set(), stack = [...ids];
    while (stack.length) {
      const id = stack.pop(); if (out.has(id)) continue;
      if (kids(id).length) { kids(id).forEach(k => stack.push(k.id)); continue; }
      out.add(id); rels.filter(([a]) => a === id).forEach(([, b]) => stack.push(b));
    }
    return out;
  }

  // 比べる相手の計画を作る（相手の行の一覧）
  function dsOf(w) {
    if (isSnap(w)) return snapRows(w);
    if (isScenario(w)) return ensureScenarioRows(w);
    // 現在（Redmine）：仮登録の変更を元の値に戻し、他の人の変更（仮登録と重なった分）を当てる
    return liveRows.filter(r => !r.isNew).map(r => {
      const o = { ...r };
      for (const c of changed.values()) if (c.id === r.id) o[c.f] = c.raw;
      for (const x of ext) if (x.id === r.id && x.conflict) o[x.f] = x.to;
      return o;
    });
  }
  function spanIn(list, id) {
    const r = list.find(x => x.id === id); if (!r) return null;
    const k = list.filter(x => x.parent === id); if (!k.length) return r.s && r.d ? [r.s, r.d] : null;
    const ss = k.map(x => spanIn(list, x.id)).filter(Boolean); if (!ss.length) return null;
    return [ss.map(x => x[0]).filter(Boolean).sort()[0], ss.map(x => x[1]).filter(Boolean).sort().at(-1)];
  }
  // 重ねて比べられる相手（決定 2026-11-20：記録 vs 現在、仮登録 vs 現在 だけ）
  function overlayOptions() {
    const scKeys = Object.keys(SCENARIOS);
    if (world === 'live') return [['none', 'なし'], ...scKeys.map(k => [k, WORLD[k].name]), ['s1', 'スナップショット ' + WORLD.s1.name], ['s2', 'スナップショット ' + WORLD.s2.name]];
    if (world === 'draft') return [['none', 'なし'], ['live', '現在（反映前）']];
    if (isScenario(world)) return [['none', 'なし'], ['live', '現在（Redmine）'], ...scKeys.filter(k => k !== world).map(k => [k, WORLD[k].name]), ['s1', 'スナップショット ' + WORLD.s1.name]];
    return [['none', 'なし'], ['live', '現在（Redmine）']];
  }
  const ovLabel = k => k === 'live' ? (world === 'draft' ? '現在（反映前）' : '現在') : k === 'none' ? 'なし' : WORLD[k].name;
  let oth = new Map();
  function buildOverlay() {
    oth = new Map(); if (overlay === 'none') return;
    const list = dsOf(overlay);
    for (const r of rows) { const sp = spanIn(list, r.id); if (sp) oth.set(r.id, sp); }
  }

  function visibleRows() {
    const out = [], FS = fsets(), vis = id => FS.match.has(id) || FS.ctx.has(id);
    if (order === 'person') {
      // Within each assignee: the same project/version order as the hierarchy, then start date.
      const leaves = rows.filter(r => !kids(r.id).length && FS.match.has(r.id));
      const projectRank = new Map(projects.map((p, i) => [Number(p.id), i]));
      const versionCatalog = isSnap(world) && Array.isArray(SNAPS[world]?.versions) ? SNAPS[world].versions : versions;
      const versionRank = new Map(budgetModel.orderedVersions(versionCatalog).map((v, i) => [Number(v.id), i]));
      const ranked = (a, b, ranks) => (ranks.get(Number(a)) ?? Number.MAX_SAFE_INTEGER) - (ranks.get(Number(b)) ?? Number.MAX_SAFE_INTEGER) || String(a ?? '').localeCompare(String(b ?? ''), 'ja', {numeric:true});
      const compare = (a, b) => ranked(a.p, b.p, projectRank)
        || Number(!a.v) - Number(!b.v)
        || ranked(a.v || null, b.v || null, versionRank)
        || (a.s || '9999-12-31').localeCompare(b.s || '9999-12-31')
        || Number(a.id) - Number(b.id);
      for (const n of [null, ...Object.keys(people)]) {
        const list = leaves.filter(r => (r.who || null) === n).sort(compare);
        if (!list.length) continue;
        const key = 'u' + (n || 'none');
        out.push({ kind: 'person', n, list, key });
        if (!isRowCollapsed(key)) list.forEach(r => out.push({ kind: 'issue', r, key: 'i' + r.id, flat: true }));
      }
      return out;
    }
    // 条件に合わない親は出さない（「一致したタスクの親も表示する」の時は灰色の文脈行として出す）
    const walk = (r, hidden, versionDepth=0) => { const show = vis(r.id); if (!hidden && show) out.push({ kind: 'issue', r, key: 'i' + r.id, ctx: FS.ctx.has(r.id), versionDepth }); kids(r.id).forEach(k => walk(k, hidden || (show && isRowCollapsed('i' + r.id)),versionDepth)); };
    for (const p of projects.filter(p => fst.p.includes(p.id) && (!isSnap(world) || SNAPS[world].p.includes(p.id)))) {
      out.push({ kind: 'project', p, key: 'p' + p.id });
      if (isRowCollapsed('p' + p.id)) continue;
      const catalog=new Map(versions.filter(v=>v.p===p.id).map(v=>[v.id,v]));
      const shown=new Set(FS.all?catalog.keys():rows.filter(r=>r.p===p.id&&vis(r.id)&&catalog.has(r.v)).map(r=>r.v));
      for(const id of shown){const parent=catalog.get(id)?.parentVersionId;if(catalog.has(parent))shown.add(parent);}
      const children=budgetModel.versionChildren([...catalog.values()].filter(v=>shown.has(v.id)));
      function walkVersion(v,versionDepth){
        const key='v'+v.id;
        out.push({kind:'version',v,key,versionDepth});
        if(isRowCollapsed(key))return;
        for(const child of children.get(v.id)??[])walkVersion(child,versionDepth+1);
        rows.filter(r=>r.v===v.id&&!r.parent).forEach(r=>walk(r,false,versionDepth));
      }
      for(const v of children.get(null)??[])walkVersion(v,0);
      rows.filter(r => r.p === p.id && !r.v && !r.parent).forEach(r => walk(r, false));
    }
    return out;
  }
  const extFor = id => ext.filter(x => x.id === id && x.sinceDraft);
  function cellHtml(r, c) {
    if (r.snap && SNAPS[world]?.availableFields && !SNAPS[world].availableFields.includes(({description:'desc',assigned_to:'who',start_date:'s',due_date:'d',estimated_hours:'est',project:'p',fixed_version:'v'})[c] || c)) return '<span class="muted" title="記録には残していない項目です">記録なし</span>';
    switch (c) {
      case 'id': { const ex = world === 'draft' ? extFor(r.id) : [];
        return r.isNew ? '<span class="newtag">新規</span>' : `<a class="idlink num" href="${escHtml(Hub.issueHref(r.id))}">#${r.id}</a>` + (ex.length ? `<span class="extdot" title="仮登録の作成後に Redmine で変更：${ex.map(x => `${x.at} ${x.who}`).join('、')}"></span>` : ''); }
      case 'status': return `<span data-lab-state="${({完了:'done',承認待ち:'pending',差し戻し:'returned'})[r.status]||''}" class="status ${statuses[r.status]}"><i></i>${r.status}</span>`;
      case 'status_updated_on': {
        if (r.isNew) return '<span class="muted" title="本登録時に確定します">—</span>';
        const date = r.status_updated_on && new Date(r.status_updated_on);
        if (!date || Number.isNaN(date.getTime())) return '<span class="muted" title="状態更新日の記録がありません">—</span>';
        const parts = Object.fromEntries(new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date).map(p => [p.type, p.value]));
        const day = `${parts.year}-${parts.month}-${parts.day}`;
        return `<span class="num" title="状態更新日時: ${day} ${parts.hour}:${parts.minute}（日本時間）">${day}</span>`;
      }
      case 'assigned_to': return r.who ? `<span class="who"><i style="background:${people[r.who]}">${escHtml(r.who[0])}</i>${escHtml(r.who)}</span>` : '<span class="who none">未割当</span>';
      case 'start_date': case 'due_date': { const [s, d] = kids(r.id).length ? span(r) : [r.s, r.d];
        let dl = ''; const o = c === 'due_date' && oth.get(r.id);
        if (o && d && o[1] !== d) { const n = idx(d) - idx(o[1]); dl = `<small class="dlt ${n > 0 ? 'up' : 'dn'}" title="${ovLabel(overlay)}では ${fdt(o[1])}">${n > 0 ? '+' : '−'}${Math.abs(n)}</small>`; }
        return `<span class="num">${fd(c === 'start_date' ? s : d)}</span>${dl}`; }
      case 'estimated_hours': return kids(r.id).length ? `<span class="agg num"><em>Σ</em>${(total(r) || 0).toFixed(1)}h</span>` : r.est == null ? '<span class="muted">—</span>' : `<span class="num">${r.est.toFixed(1)}h</span>`;
      case 'description': return r.desc ? `<span class="desc" title="${r.desc.replace(/"/g, '&quot;')}">${r.desc.split('\n')[0]}</span>${r.desc.includes('\n') ? '<span class="more">…</span>' : ''}` : '<span class="muted">—</span>';
      case 'project': { const p = projects.find(p => Number(p.id) === Number(r.p)); return p ? `<span class="project-cell" title="${escHtml(p.name)}"><i style="background:${p.color || '#64748b'}"></i><span>${escHtml(p.name)}</span></span>` : '<span class="muted">未設定</span>'; }
      case 'fixed_version': return r.v ? escHtml(versions.find(v => v.id === r.v)?.name || '未設定') : '<span class="muted">—</span>';
      default: return r[c] ?? '';
    }
  }
  const columnOrder = () => tlOn ? GANTT_ORDER : ORDER;
  const cols = () => columnOrder().filter(k => cur().has(k));
  const tableWidth = () => 44 + cols().reduce((a, k) => a + COLS[k][1], 0);

  function ganttGroupSummaries(visible) {
    const summaries = new Map(visible.filter(x => x.kind === 'project' || x.kind === 'version')
      .map(x => [x.key, {open: 0, late: 0, start: null, due: null}]));
    const projectParents = new Map(projects.map(p => [p.id, p.parent]));
    const versionParents = new Map(versions.map(v => [v.id, v.parentVersionId]));
    function include(row, prefix, id, parents) {
      const visited = new Set();
      for (; id && !visited.has(id); id = parents.get(id)) {
        visited.add(id);
        const summary = summaries.get(prefix + id);
        if (!summary) continue;
        summary.open += Number(row.status !== '完了');
        summary.late += Number(Boolean(isLate(row)));
        if (row.s && (!summary.start || row.s < summary.start)) summary.start = row.s;
        if (row.d && (!summary.due || row.d > summary.due)) summary.due = row.d;
      }
    }
    for (const row of rows) {
      if (!lastFS.match.has(row.id)) continue;
      include(row, 'p', row.p, projectParents);
      include(row, 'v', row.v, versionParents);
    }
    return summaries;
  }
  const ganttGroupLabel = summary => `未完${summary.open}・超過${summary.late}`;

  function render() {
    if (!overlayOptions().some(([k]) => k === overlay)) overlay = 'none';
    buildOverlay();
    const cs = cols(), vr = visibleRows();
    const summaries = ganttGroupSummaries(vr);
    document.getElementById('colBtn').textContent = `列 (${cs.length})`;
    const budgetVersions=typeof mgBudgetMarkedVersions==='function'?mgBudgetMarkedVersions():new Set();
    let h = `<colgroup><col style="width:44px">${cs.map(k => `<col data-colw="${k}" style="width:${COLS[k][1]}px">`).join('')}</colgroup>
      <thead><tr><th class="ckcol"><label class="ck"><input type="checkbox" id="all" aria-label="すべて選択">${CK}</label></th>${cs.map(k => `<th class="${k === 'estimated_hours' ? 'r-est' : ''}">${COLS[k][0]}<span class="colrs" data-rs="${k}" title="ドラッグで幅を変更・ダブルクリックで初期の幅" aria-hidden="true"></span></th>`).join('')}</tr></thead><tbody>`;
    for (const x of vr) {
      if (x.kind === 'project') {
        const summary = summaries.get(x.key);
        h += `<tr class="project ${isRowCollapsed(x.key) ? 'collapsed' : ''}" data-key="${x.key}"><td class="ckcol"></td><td class="subj" colspan="${cs.length}"><span style="padding-left:${(x.p.treeDepth||0)*16}px"></span>${tw(x.key)}<span class="dot" style="background:${x.p.color}"></span>${x.p.organizingFolder ? `<span class="gantt-project-path" title="${escHtml(x.p.path)}">${escHtml(x.p.path||x.p.name)}</span>` : `<button class="gantt-project-path sheet-link" type="button" data-sheet-project="${x.p.id}" title="${escHtml(x.p.path)}">${escHtml(x.p.path||x.p.name)}</button>`}<span class="meta num">${ganttGroupLabel(summary)}</span></td></tr>`;
      } else if (x.kind === 'version') {
        const budgetButton=budgetVersions.has(x.v.id)?` <button class="btn sm ghost" type="button" data-budget-rollup-version="${x.v.id}" aria-label="${escHtml(x.v.name)}の予算集計">予算</button>`:'';
        h += `<tr class="version ${isRowCollapsed(x.key) ? 'collapsed' : ''}" data-key="${x.key}"><td class="ckcol"></td><td class="subj" colspan="${cs.length}"><span style="padding-left:calc(20px + ${x.versionDepth ?? 0} * var(--lab-indent,20px))"></span>${tw(x.key)}<button type="button" class="vlabel mg-version-link" data-gantt-version="${x.v.id}"><svg aria-hidden="true" viewBox="0 0 12 12"><rect x="2.5" y="2.5" width="7" height="7" rx="1.5" transform="rotate(45 6 6)" fill="currentColor"/></svg>${escHtml(x.v.name)}</button><span class="meta num">期日 ${fd(vdue(x.v.id))}${x.v.closed ? '・終了' : ''}${x.v.isNew?'・仮追加':''}</span>${budgetButton}<span class="meta num">${ganttGroupLabel(summaries.get(x.key))}</span></td></tr>`;
      } else if (x.kind === 'person') {
        const ov = overlapDays(x.list).length;
        h += `<tr class="person ${isRowCollapsed(x.key) ? 'collapsed' : ''}" data-key="${x.key}"><td class="ckcol"></td><td class="subj" colspan="${cs.length}">${tw(x.key)}${x.n ? `<span class="who"><i style="background:${people[x.n]}">${x.n[0]}</i>${x.n}</span>` : '<span class="who none">未割当</span>'}<span class="meta num">${x.list.length}件${ov ? `・重なり ${ov}日` : ''}</span></td></tr>`;
      } else {
        const r = x.r, parent = kids(r.id).length > 0;
        h += `<tr data-key="${x.key}" class="${parent ? 'parent' : ''} ${isRowCollapsed(x.key) ? 'collapsed' : ''} ${r.status === '完了' ? 'done' : ''} ${checked.has(r.id) ? 'checked' : ''} ${r.isNew ? 'newrow' : ''} ${x.ctx ? 'fctx' : ''}">
          <td class="ckcol"><label class="ck"><input type="checkbox" data-ck="${r.id}" ${checked.has(r.id) ? 'checked' : ''} aria-label="${r.subject} を選択">${CK}</label></td>` +
          cs.map(c => { const k = r.id + ':' + c;
            const cls = ['cell', c === 'subject' ? 'subj' : '', c === 'estimated_hours' ? 'r-est' : '', c === 'due_date' && isLate(r) ? 'late' : '', changed.has(k) ? 'changed' : '', sel === k ? 'sel' : ''].join(' ');
            const lock=c==='subject'&&typeof mgBlockReason==='function'?mgBlockReason(r.id):'';
            const lockButton=lock?`<button type="button" class="gantt-block-lock" data-block-details="${r.id}" title="${escHtml(lock)}" aria-label="${escHtml(lock)}">🔒</button>`:'';
            const number = cs.includes('id') ? '' : `<span class="gantt-issue-number">${cellHtml(r, 'id')}</span>`;
            const inner = c === 'subject' ? (x.flat ? `<span style="padding-left:20px"></span><span class="sp18"></span>${lockButton}${number}<span class="t">${escHtml(r.subject)}</span>${r.parent && byId[r.parent] ? `<span class="pp">（${byId[r.parent].subject}）</span>` : ''}`
              : `<span style="padding-left:calc(${depth(r) + (r.v ? 1 + (x.versionDepth ?? 0) : 0)} * var(--lab-indent,20px))"></span>${parent ? tw(x.key) : '<span class="sp18"></span>'}${lockButton}${number}<span class="t">${escHtml(r.subject)}</span>${x.ctx ? '<span class="fctxl" title="条件に一致したタスクの親（文脈として表示）"></span>' : ''}`) : cellHtml(r, c);
            return `<td class="${cls}" data-cell="${k}" ${changed.has(k) ? `title="変更前: ${changed.get(k).label}"` : ''}>${inner}</td>`; }).join('') + '</tr>';
      }
    }
    const tbl = document.getElementById('tbl'); tbl.innerHTML = h + '</tbody>'; tbl.style.width = tableWidth() + 'px';
    // タイムライン
    const days = [...Array(DAYS).keys()].map(i => add(START, i));
    const we = d => [0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay());
    // 日：毎日の数字／週：月曜の数字と週の区切り／月：月の名前と月の区切りだけ。1月と左端には年を付ける
    const dow = d => new Date(d + 'T00:00:00Z').getUTCDay(), last = (d, i) => i === DAYS - 1 || add(d, 1).endsWith('-01');
    const cellCls = (d, i) => [scale !== '月' && we(d) ? 'we' : '', scale === '日' && d === TODAY ? 'today' : '', (i === 0 || d.endsWith('-01')) ? 'm' : '',
      scale === '週' && dow(d) === 0 ? 'edge' : '', scale === '月' && last(d, i) ? 'edge' : ''].join(' ');
    const mlabel = (d, i) => (i === 0 || d.endsWith('-01')) ? `<b>${(i === 0 || d.slice(5, 7) === '01') ? +d.slice(0, 4) + '年' : ''}${+d.slice(5, 7)}月</b>` : '';
    const num = d => scale === '日' || (scale === '週' && dow(d) === 1) ? `<span>${+d.slice(8)}</span>` : '';
    let t = `<div class="tlhead">${days.map((d, i) => `<div class="${cellCls(d, i)}">${mlabel(d, i)}${num(d)}</div>`).join('')}</div>`;
    const tx = scale === '日' ? idx(TODAY) * DW : idx(TODAY) * DW + DW / 2 - 1;
    t += `<div class="tlbody"><div class="tlgrid">${days.map((d, i) => `<div class="${cellCls(d, i)}"></div>`).join('')}</div><div class="todayframe" style="left:${tx}px"></div>`;
    const rowY = {};
    vr.forEach((x, i) => {
      let inner = '';
      const summary = summaries.get(x.key);
      if (summary?.start && summary.due && summary.start <= summary.due) {
        const left = idx(summary.start) * DW;
        const width = (idx(summary.due) - idx(summary.start) + 1) * DW;
        inner = `<div class="gantt-rollup" style="left:${left}px;width:${width}px" title="${ganttGroupLabel(summary)}"></div>`;
      }
      if (x.kind === 'version' && vdue(x.v.id)) inner += `<button type="button" class="ms" data-gantt-version="${x.v.id}" style="left:${idx(vdue(x.v.id)) * DW + DW / 2 - 7}px" title="${escHtml(x.v.name)} 期日 ${fdt(vdue(x.v.id))}" aria-label="${escHtml(x.v.name)}のユニット単票を開く"></button>`;
      if (x.kind === 'person') {
        // 続いている重なりは1本の帯にまとめる（週末をはさんでも続きとみなす）。帯には最大の件数を出す
        const bands = [];
        for (const [d, n] of overlapDays(x.list)) { const b = bands.at(-1); if (b && idx(d) - idx(b.e) <= 3) { b.e = d; b.n = Math.max(b.n, n); } else bands.push({ s: d, e: d, n }); }
        const pad = DW >= 10 ? 2 : 0;
        inner = bands.map(b => { const w = Math.max(3, (idx(b.e) - idx(b.s) + 1) * DW - pad * 2);
          return `<div class="ovl num" style="left:${idx(b.s) * DW + pad}px;width:${w}px" title="${fdt(b.s)}〜${fdt(b.e)} に最大 ${b.n} 件が重なっています（表示中のタスク。日別の工数ではありません）">${w >= 22 ? b.n + '件' : ''}</div>`; }).join('');
      }
      if (x.kind === 'issue') {
        const r = x.r, parent = kids(r.id).length > 0, [s, d] = parent ? span(r) : [r.s, r.d];
        rowY[r.id] = i * RH + RH / 2;
        if (!s || !d) { t += `<div class="tlrow issue" data-key="${x.key}"></div>`; return; }
        const pad = DW >= 10 ? 2 : 0, left = idx(s) * DW + pad, w = Math.max(3, (idx(d) - idx(s) + 1) * DW - pad * 2);
        const ch = changed.has(r.id + ':start_date') || changed.has(r.id + ':due_date');
        const link = `data-bar="${r.id}" data-gantt-issue="${r.id}" role="button" tabindex="0" aria-label="${escHtml(r.subject)}のタスクを開く"`;
        inner = parent ? `<div class="gbar parent" ${link} style="left:${left}px;width:${w}px"></div>`
          : `<div class="gbar ${r.status === '完了' ? 'done' : isLate(r) ? 'late' : r.status === '承認待ち' ? 'review' : r.status === '差し戻し' ? 'returned' : r.status === '新規' ? 'unstarted' : ''} ${ch ? 'changed' : ''} ${checked.has(r.id) ? 'picked' : ''}" ${link} style="left:${left}px;width:${w}px"><span class="lab-bar-title">${escHtml(r.subject)}</span></div>`;
        const o = oth.get(r.id);
        if (o && (o[0] !== s || o[1] !== d)) {
          const n = idx(d) - idx(o[1]);
          inner += `<div class="tlghost ${parent ? 'parent' : ''}" style="left:${idx(o[0]) * DW + pad}px;width:${Math.max(3, (idx(o[1]) - idx(o[0]) + 1) * DW - pad * 2)}px" title="${ovLabel(overlay)}：${fdt(o[0])}〜${fdt(o[1])}（期日 ${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n)}日）"></div>`;
        }
      }
      t += `<div class="tlrow ${x.kind} ${x.kind === 'issue' && checked.has(x.r.id) ? 'checked' : ''} ${x.ctx ? 'fctx' : ''}" data-key="${x.key}">${inner}</div>`;
    });
    lastRowY = rowY; lastRowCount = vr.length;
    t += `<svg class="deps" width="${DAYS * DW}" height="${vr.length * RH}"><defs><marker id="arr" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 6 3 0 6z" fill="#5b8def"/></marker></defs><g id="depg"></g></svg>`;
    const tl = document.getElementById('tl'); tl.innerHTML = t + '</div>'; tl.style.width = DAYS * DW + 'px';
    tl.className = 'tl sc-' + { '日': 'd', '週': 'w', '月': 'm' }[scale]; tl.style.setProperty('--day', DW + 'px');
    document.getElementById('cnt').textContent = lastFS.match.size;
    document.getElementById('esum').textContent = rows.filter(r => !kids(r.id).length && lastFS.match.has(r.id)).reduce((a, r) => a + (r.est || 0), 0).toFixed(1) + 'h';
    renderFsum();
    drawDeps(); syncChecks(); syncDraft(); syncWorld(); renderEval(); layout();
  }
  // 担当者ごとの重なり：同じ日に 2 件以上ある平日（タスクだけ。稼働日の個人予定・休暇・他プロジェクトは含めない）
  function overlapDays(list) {
    const out = [];
    for (let i = 0; i < DAYS; i++) {
      const d = add(START, i); if ([0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay())) continue;
      const n = list.filter(r => r.s && r.d && r.s <= d && d <= r.d && r.status !== '完了').length;
      if (n >= 2) out.push([d, n]);
    }
    return out;
  }

  // 見ている計画の帯
  function syncWorld() {
    const W = WORLD[world], snap = isSnap(world);
    document.getElementById('worldName').textContent = W.name;
    document.getElementById('worldDot').className = 'wdot ' + W.dot;
    document.getElementById('roTag').hidden = !snap;
    let p;
    if (world === 'live') p = `Redmine から ${liveAt} に取得 ・ 範囲：表示中の 2 プロジェクト`;
    else if (world === 'draft') p = `現在（${liveAt} 取得）＋ 自分の変更 ・ 基準は ${draftAt || liveAt} のまま`;
    else if (isScenario(world)) p = `独立した計画案（編集可・Redmine本番は変更されません） <button type="button" class="btn sm sc-adopt" id="adoptScBtn" style="margin-left:8px">仮登録へ取り込む</button>`;
    else { const S = SNAPS[world]; p = `${fdt(S.date)} に ${S.by} が保存 ・ 範囲：庁舎改修プロジェクト ・ <span class="miss">説明・トラッカー・優先度・依存関係は記録なし</span>`; }
    document.getElementById('prov').innerHTML = p;
    const on = overlay !== 'none';
    document.getElementById('ovName').textContent = ovLabel(overlay);
    document.getElementById('ovBtn').classList.toggle('on', on);
    document.getElementById('addBtn').disabled = snap;
    document.body.classList.toggle('readonly', snap);
    document.querySelectorAll('.seg.mode button').forEach(x => x.classList.toggle('on', !snap && x.dataset.mode === mode));
  }

  // 評価の帯（日程だけ。負荷は出さない：決定 2026-11-20）
  function renderEval() {
    const snap = isSnap(world), leaves = rows.filter(r => !kids(r.id).length);
    const fin = leaves.map(r => r.d).filter(Boolean).sort().at(-1);
    const late = leaves.filter(isLate).length;
    const vover = leaves.filter(r => r.v && r.d && r.d > vdue(r.v) && r.status !== '完了').length;
    const est = world === 'draft'; // 仮登録の値は画面での概算（反映の時にサーバーで確かめる）
    const ev = (cls, mk, body, tip) => `<span class="ev ${cls}" title="${tip}"><b class="mk">${mk}</b>${body}</span>`;
    const okOr = bad => bad ? ['warn', '△'] : est ? ['unk', '？'] : ['ok', '✓'];
    let finTxt = `完了予定 <b class="num">${fdt(fin)}</b>`;
    if (overlay !== 'none') {
      // 両方にあるタスクだけで比べる（範囲の違いで差が出ないように）
      const list = dsOf(overlay), common = leaves.filter(r => list.some(x => x.id === r.id));
      const a = common.map(r => r.d).filter(Boolean).sort().at(-1), b = common.map(r => spanIn(list, r.id)?.[1]).filter(Boolean).sort().at(-1);
      if (a && b) { const n = idx(a) - idx(b); finTxt += `<small>（${ovLabel(overlay)}より ${n === 0 ? '差なし' : (n > 0 ? '+' : '−') + Math.abs(n) + '日'}）</small>`; }
    }
    let h = ev(...okOr(false), finTxt, est ? '仮登録を当てた画面での概算です。反映の時にサーバーで確かめます' : snap ? '記録した値から出しています' : 'Redmine の値から出しています');
    h += ev(...okOr(late > 0), `期日超過 <b class="num">${late}</b> 件`, snap ? `記録した日（${fdt(SNAPS[world].date)}）の時点で期日を過ぎて未完了` : `今日（${fdt(TODAY)}）より前の期日で未完了（公式の期日だけで判定）`);
    h += ev(...okOr(vover > 0), `ユニット期日超過 <b class="num">${vover}</b> 件`, 'ユニットの期日より後に期日があるタスク');
    if (snap && !SNAPS[world].availableFields?.includes('relations')) h += ev('unk', '？', '後続への影響<small>（依存関係は記録なし）</small>', '保存されていない依存関係は比較できません');
    if (world === 'draft' && ext.some(x => x.sinceDraft)) { const n = ext.filter(x => x.sinceDraft).length; h += ev('warn', '△', `作成後の他の変更 <b class="num">${n}</b> 件`, '仮登録の作成後に Redmine で変わったタスク。反映の時に確かめます'); }
    document.getElementById('evals').innerHTML = h;
    document.getElementById('evhead').textContent = est ? '見込み（概算）' : snap ? '記録時点の計画' : '評価';
  }
  // 依存関係の矢印：選んだタスク（チェック・選んだセルの行・クリックしたバー）につながる分だけ出す
  let lastRowY = {}, lastRowCount = 0, pickedBar = null;
  const relationDisplay = { schedule: true, blocks: true };
  function drawDeps() {
    const g = document.getElementById('depg'); if (!g) return;
    const focus = new Set(checked); if (sel) focus.add(+sel.split(':')[0]); if (pickedBar) focus.add(pickedBar);
    const rowY = lastRowY;
    g.innerHTML = (relationDisplay.schedule ? rels : []).filter(([a, b]) => (focus.has(a) || focus.has(b)) && rowY[a] != null && rowY[b] != null).map(([a, b]) => {
      const A = byId[a], B = byId[b], x1 = (idx(A.d) + 1) * DW - 2, y1 = rowY[a], x2 = idx(B.s) * DW + 2, y2 = rowY[b];
      const mx = Math.max(x1 + 8, Math.min(x2 - 8, x1 + 8));
      return `<path d="M${x1} ${y1} H${mx} V${y2} H${x2 - 2}" marker-end="url(#arr)"/>`;
    }).join('');
    if(!relationDisplay.blocks||typeof mgBlockRelations!=='function')return;
    g.innerHTML += (mgBlockRelations()||[]).filter(({from,to})=>rowY[from]!=null&&rowY[to]!=null&&byId[from]?.d&&byId[to]?.d).map(({from,to})=>{
      const x1=(idx(byId[from].d)+1)*DW-2,x2=(idx(byId[to].d)+1)*DW-2;
      const resolved=todoIsClosed(byId[from].status),bend=Math.max(x1,x2)+12;
      return `<path d="M${x1} ${rowY[from]} H${bend} V${rowY[to]} H${x2}" style="stroke:var(${resolved?'--text-muted':'--warning-text'},${resolved?'#68748a':'#995900'});stroke-dasharray:${resolved?'2 4':'7 4'}" marker-end="url(#arr)"><title>${resolved?'解消済み':'未解消'} #${from} → #${to}</title></path>`;
    }).join('');
  }

  // 境目と幅
  const split = document.getElementById('split'), gridpane = document.getElementById('gridpane'), tlpane = document.getElementById('tlpane'), gutter = document.getElementById('gutter');
  function layout() {
    split.classList.toggle('notl', !tlOn);
    document.getElementById('scale').hidden = !tlOn; document.getElementById('todayBtn').hidden = !tlOn;
    const max = split.clientWidth - 220;
    const w = gw ?? Math.min(tableWidth() + 1, max);
    split.style.setProperty('--gw', Math.max(280, Math.min(w, max)) + 'px');
    // 表の側はスクロールバーを出さない。タイムラインの下の横スクロールバーの分だけ表の下に余白を足し、いちばん下までスクロールしても行がずれないようにする
    gridpane.style.paddingBottom = tlOn ? (tlpane.offsetHeight - tlpane.clientHeight) + 'px' : '';
  }
  window.addEventListener('resize', layout);
  // 表とタイムラインは縦に同時に動かす（片方を追いかけるのではなく、ホイールを両方に同じだけ当てる）
  let syncing = false;
  const sync = (a, b) => a.addEventListener('scroll', () => { if (syncing) return; const max = Math.max(0,b.scrollHeight-b.clientHeight); const target = Math.min(max,Math.max(0,a.scrollTop)); if (Math.abs(b.scrollTop-target)<1) return; syncing = true; b.scrollTop = target; syncing = false; }, { passive: true });
  sync(gridpane, tlpane); sync(tlpane, gridpane);
  const wheelBoth = e => {
    if (e.ctrlKey || !document.querySelector('.split:not(.notl)')) return;
    let dy = e.deltaY, dx = e.deltaX;
    if (e.shiftKey && !dx) { dx = dy; dy = 0; }
    if (!dy) return;
    const unit = e.deltaMode === 1 ? RH : e.deltaMode === 2 ? gridpane.clientHeight : 1;
    e.preventDefault();
    const top = Math.max(0, Math.min(tlpane.scrollHeight - tlpane.clientHeight, tlpane.scrollTop + dy * unit));
    syncing = true; tlpane.scrollTop = top; gridpane.scrollTop = top; syncing = false;
    if (dx) (e.currentTarget === tlpane ? tlpane : gridpane).scrollLeft += dx * unit;
  };
  gridpane.addEventListener('wheel', wheelBoth, { passive: false });
  tlpane.addEventListener('wheel', wheelBoth, { passive: false });
  document.addEventListener('mouseover', e => {
    const k = e.target.closest('[data-key]')?.dataset.key;
    document.querySelectorAll('.hov').forEach(x => x.dataset.key !== k && x.classList.remove('hov'));
    if (k) document.querySelectorAll(`[data-key="${k}"]`).forEach(x => x.classList.add('hov'));
  });

  // 列の幅（見出しの右端をドラッグ）
  document.addEventListener('pointerdown', e => {
    const h = e.target.closest('[data-rs]'); if (!h) return;
    e.preventDefault(); e.stopPropagation(); h.setPointerCapture(e.pointerId); h.classList.add('drag'); document.body.classList.add('colresizing'); split.classList.remove('auto');
    const k = h.dataset.rs, x0 = e.clientX, w0 = COLS[k][1], col = document.querySelector(`[data-colw="${k}"]`), tbl = document.getElementById('tbl');
    const move = ev => { COLS[k][1] = Math.max(48, Math.round(w0 + ev.clientX - x0)); col.style.width = COLS[k][1] + 'px'; tbl.style.width = tableWidth() + 'px'; layout(); };
    const up = () => { h.classList.remove('drag'); document.body.classList.remove('colresizing'); split.classList.add('auto'); h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up);
  }, true);
  document.addEventListener('dblclick', e => { const h = e.target.closest('[data-rs]'); if (h) { e.stopPropagation(); COLS[h.dataset.rs][1] = DEF_W[h.dataset.rs]; render(); } }, true);

  function syncChecks() {
    const all = document.getElementById('all'), n = checked.size;
    const visible = [...document.querySelectorAll('#tbl [data-ck]')];
    const selected = visible.filter(input => checked.has(Number(input.dataset.ck))).length;
    all.checked = selected > 0 && selected === visible.length;
    all.indeterminate = selected > 0 && selected < visible.length;
    // 選択中はツールバーの空いた所に印だけを出す（帯は差し込まない。表とタイムラインは動かない）
    document.getElementById('selBtn').hidden = !(n > 0 && !isSnap(world));
    document.getElementById('selcount').textContent = n;
  }
  function syncDraft() {
    const added = rows.filter(r => r.isNew).length, n = changed.size + added;
    // 仮登録の操作は「見ている計画」の帯の中に収める（帯の高さは変えない）
    document.getElementById('dgroup').hidden = world !== 'draft';
    document.getElementById('draftcount').textContent = n ? `変更 ${changed.size}・追加 ${added}（未反映）` : '変更はまだありません';
    const st = ext.filter(x => x.sinceDraft).length;
    document.getElementById('staleBtn').hidden = !st; document.getElementById('staleN').textContent = st;
    // ヘッダーの「仮登録」に件数のバッジ（即時反映や記録を見ている時も、仮登録が残っていれば出す）
    const b = document.getElementById('modeBadge'); b.hidden = !n; b.textContent = n;
    b.title = `仮登録に未反映の変更 ${changed.size} 件・追加 ${added} 件`;
  }
  // 選択中の印から開くメニュー（まとめて変更は仮登録の時だけ）
  function openSelMenu() {
    const a = document.getElementById('selBtn'), n = checked.size, lock = mode !== 'draft' ? 'disabled' : '';
    openPop(a, `<h5>${n}件を選択中</h5>` + (lock ? '<div class="lockrow">まとめて変更は仮登録で使えます<button class="btn sm draftout" type="button" id="toDraft">仮登録に切り替える</button></div>' : '') +
      `<button class="opt" data-bulkmenu="status" ${lock}>状態を変更<span class="more">›</span></button><button class="opt" data-bulkmenu="who" ${lock}>担当者を変更<span class="more">›</span></button><button class="opt" data-bulkmenu="shift" ${lock}>日付をずらす<span class="more">›</span></button>` +
      `<button class="opt" id="saveTpl" ${lock}>テンプレートに保存</button><hr><button class="opt" id="clearSel">選択を解除</button>`);
  }
  // 見ている計画を切り替える
  function setWorld(w) {
    if (isSnap(w) || isSnap(world) || isScenario(w) || isScenario(world)) { checked.clear(); sel = null; pickedBar = null; }
    document.body.classList.remove('drafting', 'scenario');
    if (isSnap(w)) {
      world = w; rows = snapRows(w); rels = []; mode = 'immediate';
    } else if (isScenario(w)) {
      world = w; rows = ensureScenarioRows(w); rels = LIVE_RELS; mode = 'scenario';
      document.body.classList.add('scenario');
      if (overlay === 'none' || overlay === w) overlay = 'live';
    } else {
      rows = liveRows; rels = LIVE_RELS; world = w; mode = w === 'draft' ? 'draft' : 'immediate';
      document.body.classList.toggle('drafting', mode === 'draft');
      if (w === 'draft') { if (!draftAt) draftAt = liveAt; if (overlay === 'none') overlay = 'live'; }
      else if (overlay === 'live') overlay = 'none';
    }
    byId = Object.fromEntries(rows.map(r => [r.id, r]));
    closePop(); render();
  }
  const roToast = () => toast('保存したドラフト・履歴は読むだけです。「仮登録へ読み込む」で編集を再開できます');
  function toast(msg, draft) {
    const t = document.getElementById('gantt-toast'); document.getElementById('toastText').textContent = msg;
    t.classList.toggle('draft', !!draft); document.getElementById('toastAct').hidden = true; t.classList.add('show'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 2400);
  }
  // 即時反映／仮登録の切替（ヘッダー）は「見ている計画」の 現在／自分の仮登録 と同じもの
  function setMode(m) { setWorld(m === 'draft' ? 'draft' : 'live'); }
  // 値の変更をまとめて適用（即時反映は緑に光る、仮登録は橙の印）
  const NAMES = { status: 'status', who: 'assigned_to', s: 'start_date', d: 'due_date', desc: 'description', p: 'project' };
  function apply(list, msg) {
    const keys = [];
    for (const [id, patch] of list) {
      const r = byId[id];
      for (const [f, v] of Object.entries(patch)) {
        if (r[f] === v) continue;
        const k = id + ':' + NAMES[f]; keys.push(k);
        if (mode === 'draft' && !r.isNew && !changed.has(k)) changed.set(k, { id, f, raw: r[f], label: f === 's' || f === 'd' ? fdt(r[f]) : f === 'desc' ? (r[f] || '（なし）') : (r[f] ?? '未割当') });
        r[f] = v; if (f === 'status' && v === '完了') r.done = 100;
      }
    }
    render();
    if (!keys.length) return;
    if (mode === 'draft') toast(msg || '仮登録に変更を追加しました', true);
    else { keys.forEach(k => document.querySelector(`[data-cell="${k}"]`)?.classList.add('flash')); toast(msg || '保存しました'); }
  }
  const shiftList = (ids, n) => [...ids].filter(id => byId[id]).map(id => [id, { s: byId[id].s ? add(byId[id].s, n) : null, d: byId[id].d ? add(byId[id].d, n) : null }]);

  // バーのドラッグ：子と後続も一緒に動く。選んだ複数のバーは仮登録の時だけまとめて動く
  const dragtip = document.getElementById('dragtip');
  document.addEventListener('pointerdown', e => {
    const bar = e.target.closest('[data-bar]'); if (!bar) return;
    const id = +bar.dataset.bar;
    if (isSnap(world)) { pickedBar = id; drawDeps(); return toast('保存内容は読むだけです。仮登録へ読み込むと編集できます'); }
    if (e.shiftKey) { checked.has(id) ? checked.delete(id) : checked.add(id); return render(); }
    let base = [id];
    if (checked.has(id) && checked.size > 1) {
      if (mode !== 'draft') { toast('複数のバーをまとめて動かすのは仮登録の時だけです', true); return; }
      base = [...checked];
    }
    e.preventDefault(); bar.setPointerCapture(e.pointerId); bar.classList.add('drag');
    const leaves = affected(base);
    const moving = [...document.querySelectorAll('[data-bar]')].filter(b => leaves.has(+b.dataset.bar) || base.includes(+b.dataset.bar));
    moving.forEach(b => { if (b !== bar && !base.includes(+b.dataset.bar)) b.classList.add('follow'); });
    document.querySelector('.deps')?.classList.add('fade');
    const x0 = e.clientX; let n = 0;
    const follow = leaves.size - base.filter(b => leaves.has(b)).length;
    const move = ev => {
      n = Math.round((ev.clientX - x0) / DW);
      moving.forEach(b => b.style.transform = `translateX(${n * DW}px)`);
      dragtip.style.display = 'block'; dragtip.style.left = ev.clientX + 12 + 'px'; dragtip.style.top = ev.clientY - 30 + 'px';
      dragtip.textContent = `${n >= 0 ? '+' : ''}${n}日` + (base.length > 1 ? `・選んだ ${base.length} 件` : '') + (follow > 0 ? `・一緒に動く ${follow} 件` : '');
    };
    const up = () => {
      bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); dragtip.style.display = 'none';
      moving.forEach(b => { b.style.transform = ''; b.classList.remove('follow'); }); bar.classList.remove('drag');
      document.querySelector('.deps')?.classList.remove('fade');
      if (!n) { pickedBar = id; drawDeps(); return; }
      if (n) apply(shiftList(leaves, n), leaves.size > 1 ? `${leaves.size} 件を ${n > 0 ? '+' : ''}${n}日 ずらしました` + (mode === 'draft' ? '（仮登録）' : '') : undefined); else render();
    };
    bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up);
  });

  // ポップオーバー
  const pop = document.getElementById('pop');
  function openPop(anchor, html, alignRight) {
    pop.innerHTML = html;
    const columnMenu = anchor.id === 'colBtn';
    pop.classList.toggle('column-menu', columnMenu);
    pop.style.maxHeight = '';
    pop.classList.add('show');
    const r = anchor.getBoundingClientRect();
    if (!columnMenu) {
      pop.style.left = (alignRight ? r.right - pop.offsetWidth : r.left) + 'px';
      pop.style.top = r.bottom + 4 + 'px';
      return;
    }

    const inset = 8;
    const area = pop.offsetParent.getBoundingClientRect();
    const screen = pop.closest('#f-gantt').getBoundingClientRect();
    const viewport = document.documentElement;
    const leftEdge = Math.max(0, screen.left) + inset;
    const rightEdge = Math.min(viewport.clientWidth, screen.right) - inset;
    const topEdge = Math.max(0, screen.top) + inset;
    const bottomEdge = Math.min(viewport.clientHeight, screen.bottom) - inset;
    const below = bottomEdge - r.bottom - 4;
    const above = r.top - topEdge - 4;
    const useAbove = pop.offsetHeight > below && above > below;
    pop.style.maxHeight = Math.max(0, useAbove ? above : below) + 'px';
    const left = Math.max(leftEdge, Math.min(r.right, rightEdge) - pop.offsetWidth);
    const top = useAbove ? r.top - 4 - pop.offsetHeight : r.bottom + 4;
    pop.style.left = (left - area.left) + 'px';
    pop.style.top = (top - area.top) + 'px';
  }
  const closePop = () => pop.classList.remove('show');
  function edit(td) {
    const [id, col] = td.dataset.cell.split(':'), r = byId[id];
    if (isSnap(world)) return roToast();
    if (kids(r.id).length && (col === 'start_date' || col === 'due_date')) return toast('親の日付は子から決まります');
    if (col === 'status') {
      const execution = Hub.issueExecutionCheck(id);
      const restricted = execution.rows && (world!=='live' || Hub.reservationBudget.mode==='trial');
      openPop(td, Object.keys(statuses).map(s => {
        const disabled = s!==r.status && ((Hub.issueExecutionLocked(r) && s!=='完了') ||
          (restricted && (execution.completed || ['完了','差し戻し'].includes(s))));
        return `<button class="opt" data-set="${id}:status:${s}" ${disabled?'disabled':''}><span class="status ${statuses[s]}"><i></i>${s}</span>${r.status === s ? '<span class="chk">✓</span>' : ''}</button>`;
      }).join(''));
    }
    else if (col === 'description') {
      openPop(td, `<h5>説明（#${r.id} ${r.subject}）</h5><textarea class="descedit" id="descEdit">${r.desc}</textarea><div class="popfoot"><button class="btn sm ghost" type="button" id="descCancel">キャンセル</button><button class="btn sm solid" type="button" id="descSave">保存</button></div>`);
      const ta = document.getElementById('descEdit'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
      document.getElementById('descCancel').onclick = closePop;
      document.getElementById('descSave').onclick = () => { closePop(); apply([[+id, { desc: ta.value }]]); };
      ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) document.getElementById('descSave').click(); });
    }
    else if (col === 'assigned_to') openPop(td, [...Object.keys(people), ''].map(p => `<button class="opt" data-set="${id}:who:${escHtml(p)}">${p ? `<span class="who"><i style="background:${people[p]}">${escHtml(p[0])}</i>${escHtml(p)}</span>` : '<span class="who none">未割当</span>'}${(r.who || '') === p ? '<span class="chk">✓</span>' : ''}</button>`).join(''));
    else if (col === 'start_date' || col === 'due_date') {
      const f = col === 'start_date' ? 's' : 'd', v = r[f];
      td.innerHTML = `<input class="inp num" type="date" value="${v || ''}">`; const inp = td.querySelector('input'); inp.focus();
      let fin = false; const done = ok => { if (fin) return; fin = true; ok && inp.value && inp.value !== v ? apply([[+id, { [f]: inp.value }]]) : render(); };
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
      inp.addEventListener('blur', () => done(true));
    }
  }
  const optWho = (p, attr) => `<button class="opt" ${attr}="${escHtml(p)}">${p ? `<span class="who"><i style="background:${people[p]}">${escHtml(p[0])}</i>${escHtml(p)}</span>` : '<span class="who none">未割当</span>'}</button>`;
  document.addEventListener('click', e => {
    const set = e.target.closest('[data-set]');
    if (set) { const [id, f, v] = set.dataset.set.split(':'); closePop(); return apply([[+id, { [f]: v || null }]]); }
    const bk = e.target.closest('[data-bulk]');
    if (bk) { closePop(); const [f, v] = bk.dataset.bulk.split(':'); const ids = [...checked];
      if (f === 'shift') { const leaves = affected(ids); return apply(shiftList(leaves, +v), `${leaves.size} 件を ${+v > 0 ? '+' : ''}${v}日 ずらしました（子・後続を含む）`); }
      return apply(ids.filter(id => !kids(id).length || f !== 'who').map(id => [id, { [f]: v || null }]), `${ids.length} 件の${f === 'status' ? '状態' : '担当者'}を変更しました（仮登録）`); }
    const bm = e.target.closest('[data-bulkmenu]');
    if (bm) { const m = bm.dataset.bulkmenu, selA = document.getElementById('selBtn');
      if (m === 'status') openPop(selA, Object.keys(statuses).map(s => `<button class="opt" data-bulk="status:${s}"><span class="status ${statuses[s]}"><i></i>${s}</span></button>`).join(''));
      if (m === 'who') openPop(selA, [...Object.keys(people), ''].map(p => optWho(p, 'data-bulk="who:' + p + '" data-x')).join('').replace(/ data-x="[^"]*"/g, ''));
      if (m === 'shift') openPop(selA, '<h5>子・後続も一緒にずれます</h5>' + [[-7, '−1週'], [-1, '−1日'], [1, '+1日'], [7, '+1週']].map(([n, l]) => `<button class="opt" data-bulk="shift:${n}">${l}</button>`).join(''));
      return; }
    const am = e.target.closest('[data-add]');
    if (am) { closePop(); const a = am.dataset.add; if (a === 'import') return openImport(); return toast({ issue: 'タスクを表の末尾に1行足します（モックでは未実装）', tpl: 'テンプレートから（モックでは未実装）', project: 'プロジェクトを追加（モックでは未実装）', version: 'ユニットを追加（モックでは未実装）' }[a]); }
    if (e.target.id === 'newScBtn') {
      closePop();
      const nm = window.prompt('新しい計画案（シナリオ）の名前を入力してください', `案${nextScId}（日程シミュレーション）`);
      if (!nm || !nm.trim()) return;
      const key = 'sc' + (nextScId++);
      SCENARIOS[key] = { name: nm.trim(), sub: '編集可・現在の計画から複製', rows: cloneRows(liveRows.filter(r => !r.isNew)) };
      WORLD[key] = { name: `計画案「${nm.trim()}」`, dot: 'sc', sub: '編集可・現在の計画から複製' };
      setWorld(key);
      toast(`${WORLD[key].name} を作成しました（Redmine本番に影響せず編集できます）`);
      return;
    }
    if (e.target.id === 'adoptScBtn' && isScenario(world)) {
      const scName = WORLD[world].name;
      const scRows = ensureScenarioRows(world);
      const patches = [];
      for (const sr of scRows) {
        const lr = liveRows.find(x => x.id === sr.id);
        if (!lr) continue;
        const patch = {};
        if (lr.s !== sr.s) patch.s = sr.s;
        if (lr.d !== sr.d) patch.d = sr.d;
        if (lr.status !== sr.status) patch.status = sr.status;
        if (lr.who !== sr.who) patch.who = sr.who;
        if (Object.keys(patch).length) patches.push([lr.id, patch]);
      }
      if (setWorld('draft') === false) return;
      if (patches.length) apply(patches, `${scName} の差分 ${patches.length} 件を「仮登録」へ取り込みました`);
      else toast(`${scName} と現在の差分はありませんでした`, true);
      return;
    }
    const wo = e.target.closest('[data-world]');
    if (wo) {
      closePop();
      const w = wo.dataset.world;
      if (w !== world) {
        setWorld(w);
        const msg = isSnap(w) ? `スナップショット ${WORLD[w].name} を表示しています（読むだけ）`
          : isScenario(w) ? `${WORLD[w].name} を表示しています（Redmine本番に影響せず編集できます）`
          : w === 'draft' ? '仮登録を表示しています。編集は仮登録に入ります'
          : '現在の Redmine を表示しています。編集はすぐ反映されます';
        toast(msg, w === 'draft');
      }
      return;
    }
    const ov = e.target.closest('[data-ov]');
    if (ov) { closePop(); overlay = ov.dataset.ov; return render(); }
    if (!e.target.closest('.pop') && !e.target.closest('#colBtn,#addBtn,[data-bulkmenu],#worldBtn,#ovBtn,#staleBtn,#selBtn')) closePop();
    const t = e.target.closest('[data-tw]');
    if (t && !quickSelected.size) { const k = t.dataset.tw; collapsed.has(k) ? collapsed.delete(k) : collapsed.add(k); return render(); }
    const td = e.target.closest('td.cell');
    if (td && !e.target.closest('a,input,label')) { document.querySelectorAll('td.sel').forEach(x => x.classList.remove('sel')); sel = td.dataset.cell; td.classList.add('sel'); pickedBar = null; drawDeps(); }
    else if (e.target.closest('#tlpane') && !e.target.closest('[data-bar]')) { pickedBar = null; sel = null; document.querySelectorAll('td.sel').forEach(x => x.classList.remove('sel')); drawDeps(); }
  });
  document.addEventListener('dblclick', e => {
    const row = e.target.closest('tr[data-key^="i"]');
    if (!row || e.target.closest('a,label,button,input,select,textarea')) return;
    const assignment = fst.f.assigned_to_id;
    const ownAssignment = fst.f.my_relation?.v.includes('assignee');
    if (assignment?.op === '=' || ownAssignment) {
      openIssue(+row.dataset.key.slice(1));
      return;
    }
    const cell=e.target.closest('td.cell');
    if(cell)edit(cell);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closePop(); closeImport(); }
    if (e.key === 'Enter' && sel && !e.target.closest('input,button,textarea,select,[role=separator]')) { const td = document.querySelector(`[data-cell="${sel}"]`); if (td) { e.preventDefault(); edit(td); } }
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'all') {
      for (const input of document.querySelectorAll('#tbl [data-ck]')) {
        const id = Number(input.dataset.ck);
        if (e.target.checked) checked.add(id); else checked.delete(id);
      }
      return render();
    }
    if (e.target.dataset.ck) { const id = +e.target.dataset.ck; e.target.checked ? checked.add(id) : checked.delete(id); return render(); }
    if (e.target.dataset.col) { e.target.checked ? cur().add(e.target.dataset.col) : cur().delete(e.target.dataset.col); gw = null; render(); }
    if (e.target.id === 'tlToggle') { tlOn = e.target.checked; closePop(); layout(); render(); toast(tlOn ? 'タイムラインあり：ガントで選んだ列に戻しました' : '表だけ：すべての列を表示しています'); }
  });
  document.getElementById('colBtn').onclick = e => {
    if (pop.classList.contains('show')) return closePop();
    openPop(e.currentTarget, `<h5>表示する列（${tlOn ? 'タイムラインあり' : '表だけ'}）</h5>` + columnOrder().map(k => `<label class="ck"><input type="checkbox" data-col="${k}" ${cur().has(k) ? 'checked' : ''} ${k === 'subject' ? 'disabled' : ''}>${CK}<span>${COLS[k][0]}</span>${(tlOn ? GANTT_DEFAULT.includes(k) : true) ? '<small>初期</small>' : ''}</label>`).join('') +
      '<hr><h5>関係線</h5>'+[['schedule','先行・後続線'],['blocks','ブロック線']].map(([key,label])=>`<label class="ck"><input type="checkbox" data-relation-display="${key}" ${relationDisplay[key]?'checked':''}>${CK}<span>${label}</span></label>`).join('')+
      '<hr><button class="opt" id="resetCols">初期の列と幅に戻す</button>', true);
  };
  pop.addEventListener('change', e=>{
    const key=e.target.dataset.relationDisplay;
    if(key){relationDisplay[key]=e.target.checked;drawDeps();}
  });
  pop.addEventListener('click', e => { if (e.target.id === 'resetCols') { cur().clear(); (tlOn ? GANTT_DEFAULT : ORDER).forEach(k => cur().add(k)); ORDER.forEach(k => COLS[k][1] = DEF_W[k]); gw = null; closePop(); render(); } });
  document.getElementById('addBtn').onclick = e => {
    if (pop.classList.contains('show')) return closePop();
    const it = (k, l, h) => `<button class="opt add" data-add="${k}"><span><b>${l}</b><small>${h}</small></span></button>`;
    openPop(e.currentTarget, it('issue', 'タスク', '題名・担当者・期日を入力して作成') + it('tpl', 'テンプレートから', '型・部品を選んで展開（仮登録に入ります）') + it('import', 'ファイル・貼り付けから', 'Excel・CSV・字下げのテキスト（仮登録に入ります）') + '<hr>' + it('project', 'プロジェクト', '') + it('version', 'ユニット', ''));
  };
  // ===== v3 の操作 =====
  document.getElementById('worldBtn').onclick = e => {
    if (pop.classList.contains('show')) return closePop();
    const it = w => `<button class="opt world" data-world="${w}"><i class="wdot ${WORLD[w].dot}"></i><span><b>${WORLD[w].name}</b><small>${WORLD[w].sub}</small></span>${world === w ? '<span class="chk">✓</span>' : ''}</button>`;
    const scList = Object.keys(SCENARIOS).map(it).join('');
    openPop(e.currentTarget,
      it('live') + it('draft') +
      '<hr><h5>計画案（シナリオ・編集可）</h5>' + scList +
      '<button type="button" class="opt add-sc" id="newScBtn">＋ 新しい計画案を作る…</button>' +
      '<hr><h5>スナップショット</h5>' + it('s1') + it('s2')
    );
  };
  document.getElementById('ovBtn').onclick = e => {
    if (pop.classList.contains('show')) return closePop();
    const opts = overlayOptions();
    openPop(e.currentTarget, `<h5>${WORLD[world].name} に重ねる相手</h5>` + opts.map(([k, l]) => `<button class="opt" data-ov="${k}">${l}${overlay === k ? '<span class="chk">✓</span>' : ''}</button>`).join('') +
      `<p class="pophint">${isScenario(world) ? '計画案と現在（または他の計画案・スナップショット）を比べられます。' : world === 'live' ? '現在に計画案やスナップショットを重ねて比べます。' : world === 'draft' ? '仮登録と現在（反映前）を比べます。' : 'スナップショットと現在を比べます。'}相手の位置は行の下端に細い線で出ます。</p>`, true);
  };
  document.querySelectorAll('#order button').forEach(b => b.onclick = () => {
    order = b.dataset.order; document.querySelectorAll('#order button').forEach(x => x.classList.toggle('on', x === b)); render();
    if (order === 'person') toast('担当者内を プロジェクト → ユニット → 開始日 の順で並べました');
  });
  const FN = { s: '開始日', d: '期日', who: '担当' };
  const fv = (f, v) => f === 'who' ? (v || '未割当') : fdt(v);
  document.getElementById('extBtn').onclick = () => {
    const x = EXT_PLAN[ext.length]; if (!x) return toast('（モック）用意した変更はここまでです');
    const r = liveRows.find(y => y.id === x.id), k = x.id + ':' + NAMES[x.f], cf = changed.has(k);
    const from = cf ? changed.get(k).raw : r[x.f];
    ext.push({ ...x, from, mine: cf ? r[x.f] : null, conflict: cf, sinceDraft: world === 'draft' || changed.size > 0 || liveRows.some(y => y.isNew) });
    if (!cf) r[x.f] = x.to;                 // 仮登録で変えていない項目は、そのまま最新の Redmine の値になる
    liveAt = x.at;
    if (isSnap(world)) { byId = Object.fromEntries(rows.map(y => [y.id, y])); }
    render();
    toast(`#${x.id} の${FN[x.f]}が Redmine で変わりました（${x.who}）` + (world === 'draft' ? '。見ている計画の帯の「作成後の変更」でお知らせします' : ''), world === 'draft');
  };
  document.getElementById('staleBtn').onclick = e => {
    if (pop.classList.contains('show')) return closePop();
    const list = ext.filter(x => x.sinceDraft);
    openPop(e.currentTarget, '<h5>仮登録の作成後に Redmine で変わったタスク</h5>' + list.map(x => { const r = liveRows.find(y => y.id === x.id);
      return `<div class="stl"><b>#${x.id} ${r.subject}</b><br>${FN[x.f]} ${fv(x.f, x.from)} → <b>${fv(x.f, x.to)}</b> <span class="wh">${x.at} ${x.who}</span>` +
        (x.conflict ? `<br><span class="tagc">仮登録でも ${fv(x.f, x.mine)} に変えています → 反映の時に競合として確かめます</span>` : '<br><span class="wh">仮登録では変えていない項目なので、画面は最新の値になっています</span>') + '</div>'; }).join('') +
      '<p class="pophint">仮登録の基準は作成した時のままで、自動では追従しません（知らせるだけ。2026-11-20 決定）。</p>');
  };
  document.getElementById('selBtn').onclick = () => pop.classList.contains('show') ? closePop() : openSelMenu();
  // 選択メニューの中のボタン（メニューは開くたびに作り直すので、ここで拾う）
  pop.addEventListener('click', e => {
    if (e.target.closest('#clearSel,#toDraft,#saveTpl')) e.stopPropagation();   // メニューを作り直すので、外側のクリック処理へは渡さない
    if (e.target.closest('#clearSel')) { closePop(); checked.clear(); return render(); }
    if (e.target.closest('#toDraft')) { setMode('draft'); toast('仮登録に切り替えました。まとめて変更が使えます', true); return openSelMenu(); }
    if (e.target.closest('#saveTpl')) { closePop(); return toast('選んだ行と子孫をテンプレートに保存（モックでは未実装）'); }
  });
  const toToday = smooth => tlpane.scrollTo({ left: Math.max(0, idx(TODAY) * DW - tlpane.clientWidth * 0.3), behavior: smooth ? 'smooth' : 'instant' });
  document.getElementById('todayBtn').onclick = () => toToday(true);
  document.querySelectorAll('#scale button').forEach(b => b.onclick = () => {
    document.querySelectorAll('#scale button').forEach(x => x.classList.toggle('on', x === b));
    scale = b.textContent.trim(); DW = SCALES[scale]; render();
  });
  document.querySelectorAll('.seg.mode button').forEach(b => b.onclick = () => setMode(b.dataset.mode));
  document.getElementById('discard').onclick = () => {
    for (const { id, f, raw } of changed.values()) if (byId[id]) byId[id][f] = raw;
    changed.clear(); for (let i = rows.length - 1; i >= 0; i--) if (rows[i].isNew) { checked.delete(rows[i].id); rows.splice(i, 1); }
    ext.forEach(x => { if (x.conflict) { const r = liveRows.find(y => y.id === x.id); r[x.f] = x.to; } x.sinceDraft = false; x.conflict = false; });
    draftAt = liveAt;
    byId = Object.fromEntries(rows.map(r => [r.id, r])); render(); toast('仮登録の変更を破棄しました', true);
  };
  document.getElementById('review').onclick = () => toast(changed.size || rows.some(r => r.isNew) ? '差分を確認して反映（モックでは未実装）' : '変更はありません', true);

  // 取り込み（ダイアログの一覧で確認 → 仮登録に追加）
  const dlg = document.getElementById('impDlg');
  function parseImport() {
    const lines = document.getElementById('impText').value.split('\n').filter(l => l.trim());
    let cursor = document.getElementById('impStart').value || TODAY;
    const items = lines.map(l => { const ind = l.match(/^[\t ]*/)[0].replace(/\t/g, '  ').length; const [title, days] = l.trim().split(/\s*[,，、]\s*/); return { depth: Math.floor(ind / 2), title, days: Math.max(1, +days || 1) }; });
    items.forEach((it, i) => { it.parent = items[i + 1] && items[i + 1].depth > it.depth; });
    // 稼働日だけで割り当てる（モックは土日を飛ばす。実装では稼働日カレンダーの休日も飛ばす）
    const off = d => [0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay());
    const work = d => { while (off(d)) d = add(d, 1); return d; };
    for (const it of items) if (!it.parent) { let d = work(cursor); it.s = d; for (let k = 1; k < it.days; k++) d = work(add(d, 1)); it.d = d; cursor = add(d, 1); }
    for (let i = items.length - 1; i >= 0; i--) if (items[i].parent) { const ch = []; for (let j = i + 1; j < items.length && items[j].depth > items[i].depth; j++) if (!items[j].parent) ch.push(items[j]); items[i].s = ch[0]?.s; items[i].d = ch.at(-1)?.d; }
    return items;
  }
  function renderImport() {
    const items = parseImport();
    document.getElementById('impPrev').innerHTML = '<tr><th>題名</th><th>開始</th><th>期日</th><th>稼働日数</th></tr>' + items.map(it => `<tr class="${it.parent ? 'p' : ''}"><td><span style="padding-left:${it.depth * 16}px"></span>${it.title}</td><td class="num">${fdt(it.s)}</td><td class="num">${fdt(it.d)}</td><td class="num">${it.parent ? '—' : it.days}</td></tr>`).join('');
    document.getElementById('impCount').textContent = `${items.length} 件`;
    document.getElementById('impAdd').textContent = `仮登録に追加（${items.length}件）`;
  }
  function openImport() { dlg.classList.add('open'); dlg.setAttribute('aria-hidden', 'false'); renderImport(); setTimeout(() => document.getElementById('impText').focus(), 50); }
  function closeImport() { dlg.classList.remove('open'); dlg.setAttribute('aria-hidden', 'true'); }
  dlg.querySelectorAll('[data-close]').forEach(b => b.onclick = closeImport);
  dlg.addEventListener('click', e => { if (e.target === dlg) closeImport(); });
  ['impText', 'impStart'].forEach(id => document.getElementById(id).addEventListener('input', renderImport));
  document.getElementById('impAdd').onclick = () => {
    if (world !== 'draft' && setWorld('draft') === false) return;
    nextId = Math.max(9000, ...Hub.getState().rows.map(r=>r.id), ...rows.map(r=>r.id))+1;
    const items = parseImport(), p = +document.getElementById('impProj').value, v = +document.getElementById('impVer').value || null;
    const top = +document.getElementById('impParent').value || null, stack = [];
    const targetProject=top?byId[top]?.p:p; if(!targetProject||!Hub.canViewProject(targetProject)||(top&&!Hub.canViewIssue(top)))return toast('登録先プロジェクトの権限を確認してください');
    for (const it of items) {
      while (stack.length && stack.at(-1).depth >= it.depth) stack.pop();
      const r = R(nextId++, top ? byId[top].p : p, top ? byId[top].v : v, it.title, '新規', null, it.s, it.d, null, 0, stack.at(-1)?.id ?? top);
      r.isNew = true; r.desc = ''; r.requester = Hub.who(); rows.push(r); byId[r.id] = r; stack.push({ depth: it.depth, id: r.id });
    }
    if(typeof mgStoreWorking==='function'&&!mgStoreWorking())return;
    closeImport();
    const switched = mode !== 'draft'; if (switched) setMode('draft');
    render(); toast(`${items.length} 件を仮登録に追加しました` + (switched ? '（仮登録に切り替えました）' : ''), true);
  };
  // ===== タスクのポップアップ（New Gantt の単票）：作業の記録（予定・実績）を子タスクのように並べる =====
  // 利用者 2026-11-20 決定：作業の記録を出すのは New Gantt のタスクのポップアップだけ。1件ずつのタイトルは作業時間のコメントに持ち、公開（タスクを見られる人に見える）。
  // データは稼働日 v9 の予定・実績と同じ（山田 太郎の分）。佐藤 花子の分は #1222 などに架空で足した。
  const WORK = {
    1212: [
      ['11/4', '水', '10:00', '11:30', 'act', '資料作成', 'お知らせ文の案の作成', 1.5, Y],
      ['11/5', '木', '14:00', '14:30', 'act', '調整・連絡', '広報課へ掲載の相談', 0.5, Y],
      ['11/9', '月', null, null, 'act', '資料作成', '館内掲示のレイアウト作成', 1.0, S],
      ['11/12', '木', '13:00', '14:00', 'act', '事務手続き', '市HPへの掲載の申請', 1.0, Y],
      ['11/16', '月', '9:00', '10:30', 'act', '調整・連絡', '広報課の修正依頼への対応', 1.5, Y],
      ['11/16', '月', '9:00', '11:00', 'plan', '調整・連絡', '原稿の修正版を広報課へ送付', 2.0, Y],
      ['11/19', '木', null, null, 'plan', '現地確認', '各フロアの掲示の張り替え', 1.0, S],
    ],
    1214: [
      ['11/9', '月', '15:00', '16:30', 'act', '資料作成', 'Q&Aの案の作成', 1.5, Y],
      ['11/16', '月', null, null, 'act', '資料作成', '質問の取りまとめ', 2.0, Y],
      ['11/16', '月', '10:00', '11:30', 'plan', '資料作成', '掲示板のQ&Aを追記', 1.5, Y],
      ['11/17', '火', '10:00', '10:30', 'act', '電話・来客対応', '電話の転送についての質問に回答', 0.5, Y],
    ],
    1227: [
      ['11/17', '火', null, null, 'plan', '調整・連絡', '市民館の空き状況の確認', 1.0, Y],
      ['11/17', '火', '13:00', '13:30', 'plan', '調整・連絡', '別館の会議室の予約', 0.5, Y],
    ],
    1003: [['11/18', '水', '9:30', '14:00', 'plan', '資料作成', 'ヒアリング資料（電気代の削減効果）', 4.5, Y]],
    1222: [
      ['11/12', '木', '13:00', '17:00', 'act', '現地確認', '3階倉庫の書類の箱詰め', 4.0, S],
      ['11/13', '金', '9:00', '12:00', 'act', '現地確認', '会議室の備品の運び出し', 3.0, S],
      ['11/16', '月', '13:30', '15:00', 'act', '調整・連絡', '別館2階の鍵の受け渡し', 1.5, S],
      ['11/19', '木', '9:00', '12:00', 'plan', '現地確認', '残りの書類の移動', 3.0, S],
    ],
  };
  const JOURNALS = {
    1212: [['佐藤 花子', '11日 前', '担当者 を 佐藤 花子 から 山田 太郎 に変更', '広報課との調整があるので係長にお願いします。掲示のレイアウトは作っておきました。'],
           ['山田 太郎', '1日 前', '状態 を 新規 から 進行中 に変更', '広報課から原稿の修正依頼（写真の差し替え・問い合わせ先の表記）。11/18 に修正版を送ります。']],
  };
  const wkey = d => { const [m, dd] = d.split('/').map(Number); return m * 100 + dd; };
  // サンプル添付ファイル（サムネイル付き画像・PDF・Excel）
  const SAMPLE_IMG_SVG = 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#eef4fc"/><rect x="28" y="24" width="584" height="312" rx="12" fill="#fff" stroke="#cfdbee" stroke-width="2"/><rect x="48" y="48" width="210" height="22" rx="6" fill="#246fc4" opacity=".18"/><text x="58" y="64" font-family="sans-serif" font-size="13" font-weight="700" fill="#1e5fa8">3階 仮移転レイアウト案（第2版）</text><rect x="48" y="88" width="165" height="95" rx="8" fill="#e8f6ee" stroke="#9ad4b2"/><text x="68" y="138" font-family="sans-serif" font-size="13" font-weight="700" fill="#1f6b3d">仮設会議室 A</text><rect x="232" y="88" width="175" height="95" rx="8" fill="#eaf2fd" stroke="#a6c7ef"/><text x="258" y="138" font-family="sans-serif" font-size="13" font-weight="700" fill="#1e5fa8">総務課 執務エリア</text><rect x="426" y="88" width="165" height="95" rx="8" fill="#fff3df" stroke="#f0cf95"/><text x="454" y="138" font-family="sans-serif" font-size="13" font-weight="700" fill="#8a4c0d">来庁者 仮設通路</text><rect x="48" y="204" width="543" height="106" rx="8" fill="#f7f9fc" stroke="#dce3ee" stroke-dasharray="6 4"/><text x="220" y="262" font-family="sans-serif" font-size="13" fill="#5a6478">LED照明・天井材 撤去エリア（閉庁日施工）</text></svg>`);
  const SCREENSHOT_SVG = 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="560" height="300" viewBox="0 0 560 300"><rect width="560" height="300" fill="#f4f6fb"/><rect x="24" y="20" width="512" height="260" rx="10" fill="#fff" stroke="#d5dce8"/><rect x="42" y="42" width="180" height="16" rx="4" fill="#246fc4" opacity=".25"/><rect x="42" y="74" width="476" height="44" rx="6" fill="#fdecec" stroke="#f3c6c6"/><text x="58" y="101" font-family="sans-serif" font-size="13" font-weight="700" fill="#b73232">広報課からの修正指摘：問い合わせ先表記を統一</text><rect x="42" y="134" width="476" height="118" rx="6" fill="#f8fafd" stroke="#e2e7f0"/><text x="58" y="168" font-family="sans-serif" font-size="12" fill="#525d73">・市HPお知らせ欄の電話番号を「内線 2310」へ修正</text><text x="58" y="196" font-family="sans-serif" font-size="12" fill="#525d73">・館内掲示ポスターの工事期間を「11/21〜12/28」へ更新</text></svg>`);
  const ATTACHMENTS = {
    1212: [
      { id: 'a1', name: '3階_仮移転レイアウト案_v2.png', kind: 'image', size: '428 KB', date: '11/15', url: SAMPLE_IMG_SVG },
      { id: 'a2', name: '広報紙_掲載原稿_修正依頼.pdf', kind: 'pdf', size: '1.2 MB', date: '11/16', text: '【広報紙 12月号 原稿確認メモ】\n1. タイトル：本庁舎3・4階 改修工事のお知らせ\n2. 工事期間：令和8年11月21日〜令和9年3月10日\n3. 窓口移転：期間中は別館2階へ一時移転します。' },
      { id: 'a3', name: '掲示箇所チェックリスト.xlsx', kind: 'xls', size: '64 KB', date: '11/14', text: '1階 正面玄関：掲示済\n3階 エレベーター前：11/18 掲示予定\n市HP トップページ：修正版待ち' },
    ],
    1200: [
      { id: 'a4', name: '3階_仮移転レイアウト案_v2.png', kind: 'image', size: '428 KB', date: '10/20', url: SAMPLE_IMG_SVG },
      { id: 'a5', name: '工事請負契約書_写し.pdf', kind: 'pdf', size: '2.4 MB', date: '10/30', text: '工事名：本庁舎3・4階照明LED化及び内装改修工事\n請負金額：96,800,000円（税込）\n受注者：B建設株式会社' },
    ],
  };
  let nextAttId = 10;
  const escHtml = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function renderMarkdownHtml(text, issueId) {
    if (!text || !text.trim()) return '<p style="color:var(--faint)">説明はまだありません。クリックして入力（Markdown・スクショ Ctrl+V 貼付対応）</p>';
    const atts = issueAttachments(issueId);
    const lines = text.split(/\r?\n/);
    let out = '', inUl = false;
    const inline = s => escHtml(s)
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) => {
        const hit = atts.find(a => a.name === src || a.url === src);
        const url = hit && hit.url ? hit.url : (src.startsWith('data:') ? src : SCREENSHOT_SVG);
        return `<img class="md-inline-img" src="${url}" alt="${alt || src}" data-lb-src="${escHtml(src)}" title="クリックで拡大">`;
      })
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/#(\d+)/g, '<a href="#" class="md-ref" data-open="$1">#$1</a>');
    for (const raw of lines) {
      const l = raw.trimEnd();
      if (/^-\s+/.test(l)) {
        if (!inUl) { out += '<ul>'; inUl = true; }
        out += `<li>${inline(l.replace(/^-\s+/, ''))}</li>`;
      } else {
        if (inUl) { out += '</ul>'; inUl = false; }
        if (/^##\s+/.test(l)) out += `<h4>${inline(l.replace(/^##\s+/, ''))}</h4>`;
        else if (l.trim()) out += `<p>${inline(l)}</p>`;
      }
    }
    if (inUl) out += '</ul>';
    return out;
  }

  let imJournalCollapsed = false;
  let modalId = null, wlKind = 'act', imLeftTab = 'todo', imDescEditing = false, imDescPreview = false, imDirty = false, imJournalTab = 'comments';
  let imDraft = null, imCmtFiles = [], imCmtText = '', imCmtPrivate = false;
  // A new ticket belongs only to this dialog until the user creates it.
  let imNewContext = null, imPendingSequence = 0;
  const imCurrentRow = () => imNewContext?.row || byId[modalId];
  function imDiscardPending() {
    const pending = imNewContext; imNewContext = null;
    if (pending) delete ATTACHMENTS[pending.row.id];
    return pending;
  }
  function imNotifyCancelled(pending) {
    if (pending && !pending.completed && !pending.cancelled) {
      pending.cancelled = true;
      if (typeof pending.options.onCancel === 'function') pending.options.onCancel();
    }
  }
  const mdl = document.getElementById('issueModal');
  const lb = document.getElementById('lightbox');

  function openLightbox(att) {
    if (!att) return;
    lb.querySelector('.lb-box').innerHTML = `
      <div class="lb-head"><b>${escHtml(att.name)}</b><span style="font-size:12px;color:var(--sub)">${att.size || ''}</span><span class="sp"></span><button type="button" class="btn sm" id="lbDl">ダウンロード</button><button type="button" class="im-close" id="lbClose" aria-label="閉じる">✕</button></div>
      <div class="lb-body">${att.kind === 'image' && att.url ? `<img src="${att.url}" alt="${escHtml(att.name)}">` : `<pre>${escHtml(att.text || '（プレビュー対象テキストなし）')}</pre>`}</div>`;
    lb.classList.add('open');
    lb.setAttribute('aria-hidden', 'false');
  }
  function closeLightbox() { lb.classList.remove('open'); lb.setAttribute('aria-hidden', 'true'); }
  lb.addEventListener('click', e => {
    if (e.target === lb || e.target.id === 'lbClose') return closeLightbox();
    if (e.target.id === 'lbDl') return toast('（モック）ファイルをダウンロードしました');
  });

  function openIssue(id, tab = 'todo', paymentSourceId) {
    const r = byId[id]; if (!r) return;
    modalId = id; wlKind = 'act'; imLeftTab = tab; imDescEditing = false; imDescPreview = false; imDirty = false; imJournalTab = 'comments'; imCmtFiles = []; imCmtText = ''; imCmtPrivate = false;
    const [s, d] = kids(r.id).length ? span(r) : [r.s, r.d];
    imDraft = { p: r.p, parent: r.parent || null, priority: r.priority || '通常', subject: r.subject, tracker: r.tracker || TRACKERS[0], category: r.category || '', status: r.status, who: r.who || '未割当', requester: r.requester || Hub.who(), s: s || '', d: d || '', est: r.est ?? '', done: r.done ?? 0, v: r.v || '', desc: r.desc || '' };
    renderIssue();
    showIssueSheet();
    Hub.setIssueUrl(world === 'live' && !r.isNew ? r.id : null);
    setTimeout(() => {
      if (modalId !== id) return;
      const source = paymentSourceId && [...mdl.querySelectorAll('[data-payment-source]')]
        .find(line => line.dataset.paymentSource === paymentSourceId);
      (source || mdl.querySelector('.im-close'))?.focus();
    }, 30);
  }
  function closeIssue({keepSurface=false}={}) {
    const pending = imDiscardPending();
    closeLightbox();
    mdl.close();
    mdl.classList.remove('open'); mdl.setAttribute('aria-hidden', 'true'); modalId = null; imDirty = false;
    Hub.setIssueUrl(null);
    if (!keepSurface && document.body.classList.contains('modal-only')) {
      // The parent first hides the overlay frame, then restores its Gantt background.
      if (window.parent !== window) parent.postMessage({ ngModalClosed: true }, '*');
      else mgSetModalOnly(false);
    }
    imNotifyCancelled(pending);
    imSheetBack = undefined;
    imStatusChoice = imSaveError = '';
  }

  function addMockAttachment(issueId, fileObj, insertToDesc = false) {
    const att = issueAttachment(fileObj);
    (ATTACHMENTS[issueId] ??= []).push(att);
    const isImg = att.kind === 'image';
    if (insertToDesc && imDraft) {
      const token = isImg ? `\n![${att.name}](${att.name})` : `\nattachment:${att.name}`;
      imDraft.desc = (imDraft.desc || '') + token;
      imDirty = true;
    }
    return att;
  }

  function issueAttachment(fileObj) {
    const isImg = fileObj.kind === 'image' || /^image\//.test(fileObj.type || '');
    const ext = (fileObj.name || '').split('.').pop()?.toLowerCase();
    const kind = isImg ? 'image' : ext === 'pdf' ? 'pdf' : ['xls', 'xlsx', 'csv'].includes(ext) ? 'xls' : 'doc';
    const att = {
      id: 'a' + (nextAttId++) + '-' + crypto.randomUUID(),
      name: fileObj.name || `screenshot_${nextAttId}.png`,
      kind,
      size: fileObj.size ? (typeof fileObj.size === 'number' ? Math.max(1, Math.round(fileObj.size / 1024)) + ' KB' : fileObj.size) : '184 KB',
      date: '11/17',
      url: fileObj.url || (isImg ? SCREENSHOT_SVG : null),
      text: fileObj.text || `${fileObj.name || 'ファイル'} の内容プレビュー（モック）`,
    };
    return att;
  }

  function relatedIssueButton(issue) {
    const [, due] = span(issue);
    const assignee = issue.who || '未割当';
    return `<button type="button" class="im-child" data-open="${issue.id}">
      <span class="num idn">#${issue.id}</span>
      <span class="sj">${escHtml(issue.subject)}</span>
      <span class="im-related-meta">
        <span class="status ${statuses[issue.status]}"><i></i>${escHtml(issue.status)}</span>
        <span class="num">期日 ${escHtml(due ? fdt(due) : '—')}</span>
        <span>担当 ${escHtml(assignee)}</span>
      </span>
    </button>`;
  }

  function renderIssue() {
    const r = imCurrentRow(); if (!r || !imDraft) return closeIssue();
    const isNew = !!imNewContext;
    const ro = isSnap(world) || (!isNew && !(r.isNew ? Hub.canEditProject(r.p) : Hub.canEditIssue(r.id)));
    const liveEdit = !isNew && !ro && world === 'live';
    const projectId = isNew ? Number(imDraft.p) : r.p;
    const parentRow = byId[imDraft.parent];
    const ch = kids(r.id);
    const predecessors = new Set();
    const successors = new Set();
    for (const [from, to] of rels) {
      if (+to === r.id && byId[from]) predecessors.add(byId[from]);
      if (+from === r.id && byId[to]) successors.add(byId[to]);
    }
    const relationsRecorded = !isSnap(world) || SNAPS[world].availableFields?.includes('relations');
    const list = (isSnap(world) ? [] : (WORK[r.id] || [])).slice().sort((a, b) => wkey(a[0]) - wkey(b[0]) || (a[4] === 'act' ? -1 : 1));
    const actH = list.filter(x => x[4] === 'act').reduce((a, x) => a + x[7], 0);
    const aheadH = list.filter(x => x[4] === 'plan' && wkey(x[0]) >= wkey('11/17')).reduce((a, x) => a + x[7], 0);
    const shown = list.filter(x => x[4] === wlKind);
    const rowsH = shown.map(x => {
      const comment=Hub.workComment.split(x[6]),hasContent=!!comment.body;
      const row=`<${hasContent?'summary':'div'} class="wl-row ${wkey(x[0]) > wkey('11/17') ? 'future' : ''}">
        <span class="wl-d num">${x[0]}（${x[1]}）</span><span class="wl-t num">${x[2] ? `${x[2]}–${x[3]}` : '<span class="muted">時刻なし</span>'}</span>
        <span class="wl-k ${x[4]}">${x[4] === 'act' ? '実績' : '予定'}</span><span class="wl-c">${escHtml(x[5])}</span>
        <span class="wl-ttl" title="${escHtml(comment.title)}"><span class="wl-ttl-text">${escHtml(comment.title||'作業記録')}</span>${hasContent?'<span class="wl-content-hint">内容</span>':''}</span><span class="wl-h num">${Number(x[7]||0).toFixed(1)}h</span>
        <span class="who wl-who" title="${escHtml(x[8])}"><i style="background:${people[x[8]]}">${escHtml(x[8][0])}</i></span></${hasContent?'summary':'div'}>`;
      return hasContent?`<details class="wl-record">${row}<div class="wl-content">${escHtml(comment.body)}</div></details>`:row;
    }).join('');
    const journal = isSnap(world) ? [] : (JOURNALS[r.id] || []);
    const note = j => j[2].includes('コメント') || (!j[2] && j[3]);
    const comments = journal.filter(j => j[5] || note(j) || (j[3] && ['復命','検収','差し戻し'].includes(j[2])));
    const history = journal.filter(j => j[4] || !note(j));
    const entries = imJournalTab === 'comments' ? comments : history;
    const journalScroll = mdl.querySelector('.im-jscroll')?.scrollTop || 0;
    const ticketScroll = mdl.querySelector(`.im-ticket-scroll[data-issue="${r.id}"]`)?.scrollTop || 0;
    const atts = issueAttachments(r.id);

    const descBlock = (!imDescEditing || ro)
      ? `<div class="md-view" id="imDescView" title="${ro ? '' : 'クリックして編集'}">${renderMarkdownHtml(imDraft.desc, r.id)}</div>`
      : `<div class="md-editor">
          <div class="md-bar">
            <button type="button" class="md-btn" data-md="bold" title="太字 (Ctrl+B)"><b>B</b></button>
            <button type="button" class="md-btn" data-md="ul" title="箇条書き">• リスト</button>
            <button type="button" class="md-btn" data-md="code" title="コード">&lt;/&gt;</button>
            <button type="button" class="md-btn" data-md="h2" title="見出し">H2</button>
            <span class="md-sep"></span>
            <button type="button" class="md-btn accent" id="imPasteDemo" title="クリップボード画像貼付（Ctrl+V）のデモ">📷 スクショ貼付</button>
            <span class="sp"></span>
            <button type="button" class="md-btn ${!imDescPreview ? 'accent' : ''}" data-md-mode="edit">編集</button>
            <button type="button" class="md-btn ${imDescPreview ? 'accent' : ''}" data-md-mode="preview">プレビュー</button>
          </div>
          ${imDescPreview
            ? `<div class="md-view" style="border:0;border-radius:0">${renderMarkdownHtml(imDraft.desc, r.id)}</div>`
            : `<textarea class="md-ta" id="imDescTa" placeholder="Markdown で入力…（スクショはそのまま Ctrl+V で貼付可）">${escHtml(imDraft.desc)}</textarea>`}
          <div class="md-foot"><span>Ctrl+V で画像貼付・#番号でタスク参照・Markdown対応</span><span class="sp"></span><button type="button" class="btn sm" id="imDescDone">完了</button></div>
        </div>`;

    const attCardsHtml = atts.map(a => `
      <li class="im-file-row">
        <button type="button" class="btn sm ghost" data-att-preview="${a.id}">${escHtml(a.name)}</button>
        ${ro ? '' : `<button type="button" class="btn sm ghost" data-att-ins="${a.id}">挿入</button><button type="button" class="btn sm ghost" data-att-del="${a.id}">削除</button>`}
      </li>`).join('');

    const watchers = (Hub.inbox?.watchersFor?.(r.id) || [r.who, '佐藤 花子', '伊藤 美咲']).filter((v, i, arr) => v && people[v] && arr.indexOf(v) === i);

    const panel = mdl.querySelector('.im-panel');
    panel.innerHTML = `
      <div class="im-ticket">
        <div class="im-head">
          ${sheetBackButton(imSheetBack)}
          <span class="sheet-kind im-trpill"><span aria-hidden="true">▤</span> タスク単票</span>
          <span class="im-num num">${isNew ? '未登録' : '#'+r.id}</span>
          <span class="im-trpill">${escHtml(imDraft.tracker)}</span>
          ${isNew ? `<label class="im-crumb im-project-select"><span>プロジェクト</span><select data-im-f="p" aria-label="プロジェクト" required ${parentRow ? 'disabled' : ''}><option value="">選択してください</option>${projects.filter(p=>Hub.canEditProject(p.id)).map(p=>`<option value="${p.id}" ${p.id===projectId?'selected':''}>${escHtml(p.name)}</option>`).join('')}</select></label>` : `<nav class="im-crumb" aria-label="所属">${mgSheetCrumbs(projectId,r.v)}</nav>`}
          <span class="mg-context ${ro ? 'saved' : world === 'draft' ? 'working' : ''}">${escHtml(WORLD[world]?.name || '現在')}${ro ? '・読むだけ' : ''}</span>
          ${isNew ? '' : mgExecutionSheetActions(r)}
          ${isNew ? '' : '<a href="#" class="im-open-redmine" id="imOpenRedmine">Redmine で開く ↗</a>'}
        </div>
        <div class="im-ticket-scroll" data-issue="${r.id}">
          <div class="im-top">
            <div class="im-properties">
            <div class="im-top-row1">
              <input type="text" class="im-title-in" id="imTitle" data-im-f="subject" placeholder="タスクの題名" value="${escHtml(imDraft.subject)}" ${ro ? 'disabled' : ''}>
            </div>
            ${isNew && (parentRow || imNewContext.options.contextLabel) ? `<div class="im-new-context">${imNewContext.options.contextLabel ? escHtml(imNewContext.options.contextLabel) : ''}${parentRow ? `${imNewContext.options.contextLabel ? ' ／ ' : ''}親タスク：#${parentRow.id} ${escHtml(parentRow.subject)}` : ''}</div>` : ''}
            <div class="im-props-bar-meta">
              <label class="im-pitem"><span>ユニット</span><select data-im-f="v" ${ro ? 'disabled' : ''}><option value="">なし</option>${versions.filter(v => v.p === projectId).map(v => `<option value="${v.id}" ${String(v.id) === String(imDraft.v) ? 'selected' : ''}>${escHtml(v.name)}</option>`).join('')}</select></label>
              <label class="im-pitem"><span>トラッカー（作業・手続き）</span><select data-im-f="tracker" ${ro ? 'disabled' : ''}>${TRACKERS.map(tr => `<option ${tr === imDraft.tracker ? 'selected' : ''}>${tr}</option>`).join('')}</select></label>
              <label class="im-pitem"><span>カテゴリ（対象種別）</span><select data-im-f="category" ${ro ? 'disabled' : ''}><option value="">なし</option>${CATEGORIES.map(c => `<option ${c === imDraft.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
              <label class="im-pitem"><span>依頼者</span><select data-im-f="requester" ${ro || r.status === '承認待ち' || (r.requester && r.requester !== Hub.who() && !r.isNew) ? 'disabled' : ''}>${Object.keys(people).map(p=>`<option value="${escHtml(p)}" ${p === imDraft.requester ? 'selected' : ''}>${escHtml(p)}</option>`).join('')}</select></label>
            </div>
            <div class="im-props-bar">
              ${liveEdit || ro ? `<div class="im-pitem"><span>状態</span><strong data-issue-state>${escHtml(r.status)}</strong></div>` : `<label class="im-pitem"><span>状態</span><select data-im-f="status">${Object.keys(statuses).filter(st=>['新規','進行中'].includes(st)||st===imDraft.status).map(st=>`<option ${st===imDraft.status?'selected':''}>${st}</option>`).join('')}</select></label>`}
              ${mgBlockReason(r.id)?`<button type="button" class="btn sm" data-ltab="related">🔒 ${escHtml(mgBlockReason(r.id))}${todoIsClosed(r.status)?'・タスクは完了済み':''}</button>`:''}
              <label class="im-pitem"><span>担当者</span><select data-im-f="who" ${ro ? 'disabled' : ''}>${[...Object.keys(people), '未割当'].map(p => `<option ${p === imDraft.who ? 'selected' : ''}>${escHtml(p)}</option>`).join('')}</select></label>
              <label class="im-pitem"><span>開始日</span><input type="date" data-im-f="s" value="${imDraft.s}" ${ro ? 'disabled' : ''}></label>
              <label class="im-pitem"><span>期日</span><input type="date" data-im-f="d" value="${imDraft.d}" ${ro ? 'disabled' : ''} ${isLate(r) ? 'style="color:var(--error-text);font-weight:600"' : ''}></label>
              <label class="im-pitem"><span>予定工数 (h)</span><input type="number" step="0.5" min="0" data-im-f="est" value="${imDraft.est}" placeholder="h" ${ro ? 'disabled' : ''}></label>
            </div>
            <div class="im-props-bar2">
              ${isNew ? `<div class="im-do-inline">
                <span>作成後の送り先:</span>
                <button type="button" class="do-send-btn ${imNewContext.bucket==='today' ? 'on' : ''}" data-send-do="today" aria-pressed="${imNewContext.bucket==='today'}">今日やる</button>
                <button type="button" class="do-send-btn ${imNewContext.bucket==='week' ? 'on' : ''}" data-send-do="week" aria-pressed="${imNewContext.bucket==='week'}">今週やる</button>
                <button type="button" class="do-send-btn fav ${imNewContext.bucket==='fav' ? 'on' : ''}" data-send-do="fav" aria-pressed="${imNewContext.bucket==='fav'}">☆ お気に入り</button>
              </div>` : ''}
              <div class="im-watchers-inline">
                <span>ウォッチャー</span>
                <div class="watchers">${watchers.map(w => `<span class="w-pill" title="${w}"><i style="background:${people[w]}">${w[0]}</i>${w.split(' ')[0]}</span>`).join('')}</div>
              </div>
            </div>
            </div>
              <section class="im-block">
                <div class="im-bh"><h3>説明</h3><span class="sp"></span>${(!ro && !imDescEditing) ? '<button type="button" class="btn sm ghost" id="imDescEditBtn">編集</button>' : ''}</div>
                ${descBlock}
              </section>
            <section class="im-block im-attachments">
                <div class="im-bh"><h3>添付ファイル</h3><span class="cnt num">${atts.length}</span><span class="sp"></span></div>
                ${atts.length ? `<ul class="im-file-list">${attCardsHtml}</ul>` : ''}
                ${ro ? '' : `<label class="att-drop" id="imAttDrop"><input type="file" id="imAttInput" multiple hidden><span>📎 ファイルをここにドロップ、クリックして選択、または説明欄で Ctrl+V 画像貼付</span></label>`}
              </section>
          </div>
          <div class="im-lhead">
            <div class="seg im-lseg" role="group" aria-label="タスク詳細切替">
              ${[['todo', 'タスク'], ['worklog', '活動'], ['budget', '予算']].map(([key, label]) =>
                `<button type="button" data-ltab="${key}" aria-pressed="${imLeftTab === key || (key==='todo'&&imLeftTab==='related')}" class="${imLeftTab === key || (key==='todo'&&imLeftTab==='related') ? 'on' : ''}">${label}${key==='budget' && !isNew && world==='live' ? mgExecutionMissingBadge(r.id) : ''}</button>`).join('')}
            </div>
          </div>
          <div class="im-main">
            ${['todo','related'].includes(imLeftTab) ? `
              <div class="im-task-tabs" role="group" aria-label="タスクの内訳">
                <button type="button" class="btn sm" data-ltab="todo" aria-pressed="${imLeftTab==='todo'}">TODO</button>
                <button type="button" class="btn sm" data-ltab="related" aria-pressed="${imLeftTab==='related'}">関連タスク</button>
              </div>
              ${imLeftTab==='todo'?issueTodoMarkup(r, world !== 'live' || ro, isNew):`
              <div class="im-related-grid">
                <div class="im-related-column im-related-hierarchy">
                  ${!isNew && parentRow ? `<section class="im-block">
                    <div class="im-bh"><h3>親タスク</h3></div>
                    ${relatedIssueButton(parentRow)}
                  </section>` : ''}

                  <section class="im-block">
                    <div class="im-bh"><h3>子タスク</h3><span class="cnt num">${ch.length}</span><span class="sp"></span>${ro || isNew ? '' : '<button type="button" class="im-add" title="子タスクを足す">+</button>'}</div>
                    ${ch.length ? ch.map(relatedIssueButton).join('') : '<p class="im-empty">子タスクはありません</p>'}
                  </section>
                </div>
                ${isNew ? '' : `<div class="im-related-column im-related-dependencies">
                  <section class="im-block">
                    <div class="im-bh"><h3>先行タスク</h3></div>
                    ${predecessors.size ? [...predecessors].map(relatedIssueButton).join('') : `<p class="im-empty">${relationsRecorded ? '先行タスクはありません' : 'この保存には依存関係が記録されていません'}</p>`}
                  </section>
                  <section class="im-block">
                    <div class="im-bh"><h3>後続タスク</h3></div>
                    ${successors.size ? [...successors].map(relatedIssueButton).join('') : `<p class="im-empty">${relationsRecorded ? '後続タスクはありません' : 'この保存には依存関係が記録されていません'}</p>`}
                  </section>
                </div>`}
              </div>
               ${isNew ? '' : mgBlockPanel(r.id,ro) + mgPaymentPanel(r.id)}
              `}
            ` : imLeftTab === 'budget' ? `
              <section class="im-block mg-budget-issue" aria-label="タスクの予算">${mgTaskBudget(r)}</section>
            ` : `
              <section class="im-block wl">
                <div class="im-bh">
                  <span class="wl-sum"><span class="${r.est != null && actH > r.est ? 'over' : ''}">実績 <b class="num">${actH.toFixed(1)}h</b></span><span>予定工数 <b class="num">${r.est != null ? r.est.toFixed(1) + 'h' : '—'}</b></span><span>これからの予定 <b class="num">${aheadH.toFixed(1)}h</b></span></span>
                  <span class="sp"></span><div class="seg wl-seg">${[['act', '実績'], ['plan', '予定']].map(([k, l]) => `<button type="button" data-wl="${k}" aria-pressed="${wlKind === k}" class="${wlKind === k ? 'on' : ''}">${l}</button>`).join('')}</div>
                </div>
                ${shown.length ? `<div class="wl-list">${rowsH}</div>` : `<p class="im-empty">${wlKind === 'act' ? '実績はまだありません。' : '予定はまだありません。'}</p>`}
                <div class="wl-foot"><span>ホームのカレンダーで入れた予定・実績です。</span><button type="button" class="btn sm ghost" id="toCal" ${isNew ? 'disabled title="作成後にホームへ移動できます"' : ''}>ホームで開く ↗</button></div>
              </section>
            `}
          </div>
        </div>
        <div class="im-foot">
          ${imDirty ? '<span class="im-dirty"><i></i>未保存の変更あり</span>' : '<span style="font-size:11.5px;color:var(--faint)">属性・説明を変更すると保存できます（Ctrl+S）</span>'}
          ${!liveEdit?`<p id="imSaveError" role="alert" ${imSaveError?'':'hidden'}>${escHtml(imSaveError)}</p>`:''}
          ${world==='draft' ? mgWorkflowButtons(r,ro) : ''}
          <span class="sp"></span>
          <button type="button" class="btn sm" id="imCloseFoot">${isNew ? 'キャンセル' : '閉じる'}</button>
          ${ro || liveEdit ? '' : `<button type="button" class="btn sm solid" id="imSave">${isNew ? '作成' : '保存'}</button>`}
        </div>
      </div>
      <aside class="im-jcol" aria-label="タスクのコメントと履歴">
        <div class="im-jhead">
          <div class="im-jseg" role="group" aria-label="表示する記録">
            <button type="button" data-jtab="comments" aria-pressed="${imJournalTab === 'comments'}">コメント <span class="num">${comments.length}</span></button>
            <button type="button" data-jtab="history" aria-pressed="${imJournalTab === 'history'}">履歴 <span class="num">${history.length}</span></button>
          </div>
          <div class="im-jactions">
            <button type="button" class="im-jtoggle">
              <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11" rx="2"/><path d="M10.5 3v10M5 6l2 2-2 2" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </button>
            <button type="button" class="im-close" aria-label="閉じる">✕</button>
          </div>
        </div>
        ${!liveEdit ? '' : `<div class="im-jcompose"><div class="cmt-box">
          ${mgIssueStateField(r)}
          <p id="imSaveError" role="alert" ${imSaveError?'':'hidden'}>${escHtml(imSaveError)}</p>
          <textarea id="imCmtTa" aria-label="コメントを入力" placeholder="コメントを入力…（Ctrl+Enter で保存）"></textarea>
          ${imCmtFiles.length ? `<div class="cmt-chips">${imCmtFiles.map((f, idx) => `<span class="cmt-chip">📎 ${escHtml(f.name)}<button type="button" data-cmt-rm="${idx}" aria-label="${escHtml(f.name)}を外す">✕</button></span>`).join('')}</div>` : ''}
          <div class="cmt-bar">
            <label class="cmt-clip"><input type="file" id="imCmtFile" multiple hidden>📎 添付</label>
            <label class="ck"><input type="checkbox" id="imCmtPriv" ${imCmtPrivate ? 'checked' : ''}>${CK}<span>非公開</span></label>
            <span class="sp"></span>
            <button type="button" class="btn sm solid" id="imSave">変更とコメントをまとめて保存</button>
          </div>
        </div></div>`}
        <div class="im-jscroll">
          ${entries.length ? [...entries].reverse().map(([by, at, action, message, changes]) => `<article class="im-jcard">
            <span class="im-javatar" style="background:${people[by] || '#536b85'}" aria-hidden="true">${escHtml(by[0])}</span>
            <div class="im-jcontent"><div class="jh"><b>${escHtml(by)}</b><span class="muted">${escHtml(at)}</span></div>
            ${action && action !== 'コメント' ? `<div class="im-jaction">${escHtml(action)}</div>` : ''}
             ${message ? `<p>${escHtml(message)}</p>` : ''}
            ${changes && message!==changes && imJournalTab==='history' ? `<p class="im-jchanges">${escHtml(changes)}</p>` : ''}</div></article>`).join('') : `<p class="im-empty">${imJournalTab === 'comments' ? 'まだコメントはありません' : '変更履歴はありません'}</p>`}
        </div>
      </aside>`;
    const descriptionInput=document.getElementById('imDescTa');
    if(descriptionInput)descriptionInput.value=imDraft.desc||'';
    syncSegThumbG(mdl.querySelector('.im-lseg'));
    const commentInput = document.getElementById('imCmtTa');
    if (commentInput) commentInput.value = imCmtText;
    mdl.querySelector('.im-jscroll').scrollTop = journalScroll;
    mdl.querySelector('.im-ticket-scroll').scrollTop = ticketScroll;
    syncSegThumbG(mdl.querySelector('.wl-seg'));
    syncIssueJournalPane();
  }

  function syncIssueJournalPane() {
    const panel = mdl.querySelector('.im-panel');
    const toggle = panel.querySelector('.im-jtoggle');
    panel.classList.toggle('im-jcollapsed', imJournalCollapsed);
    toggle.setAttribute('aria-expanded', String(!imJournalCollapsed));
    const label = imJournalCollapsed ? 'コメント・履歴ペインを開く' : 'コメント・履歴ペインを畳む';
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
  }

  function saveIssueModal() {
    const r = byId[modalId]; if (!r || !imDraft || isSnap(world)) return;
    r.subject = imDraft.subject.trim() || r.subject;
    r.tracker = imDraft.tracker || r.tracker;
    r.category = imDraft.category || '';
    r.status = imDraft.status;
    r.who = imDraft.who === '未割当' ? null : imDraft.who;
    if (!kids(r.id).length) { r.s = imDraft.s || null; r.d = imDraft.d || null; }
    r.est = imDraft.est === '' ? null : +imDraft.est;
    r.done = +imDraft.done;
    r.v = imDraft.v ? +imDraft.v : null;
    r.desc = imDraft.desc;
    imDirty = false; imDescEditing = false;
    render();
    renderIssue();
    if (window.parent !== window) {
      parent.postMessage({ ngIssueUpdated: { id: r.id, subject: r.subject, status: r.status, done: r.done, due: r.d ? fdt(r.d) : '—' } }, '*');
    }
    toast(`#${r.id} を保存しました`);
  }

  mdl.addEventListener('input', e => {
    if (e.target.id === 'imCmtTa') imCmtText = e.target.value;
    if (e.target.id === 'imStateUpdate') imStatusChoice = e.target.value;
    if (e.target.id === 'imCmtPriv') imCmtPrivate = e.target.checked;
    const f = e.target.dataset?.imF;
    if (f && imDraft) {
      imDraft[f] = e.target.value;
      if (f === 'tracker') { const pill = mdl.querySelector('.im-trpill:not(.sheet-kind)'); if (pill) pill.textContent = e.target.value; }
      if (!imDirty) { imDirty = true; const ft = mdl.querySelector('.im-foot'); if (ft && !ft.querySelector('.im-dirty')) ft.firstElementChild.outerHTML = '<span class="im-dirty"><i></i>未保存の変更あり</span>'; }
    }
    if (e.target.id === 'imDescTa' && imDraft) {
      imDraft.desc = e.target.value;
      if (!imDirty) { imDirty = true; const ft = mdl.querySelector('.im-foot'); if (ft && !ft.querySelector('.im-dirty')) ft.firstElementChild.outerHTML = '<span class="im-dirty"><i></i>未保存の変更あり</span>'; }
    }
  });

  mdl.addEventListener('change', e => {
    if (imNewContext && e.target.dataset?.imF === 'p') {
      imDraft.p = e.target.value ? Number(e.target.value) : null;
      imNewContext.row.p = imDraft.p;
      if (!versions.some(v=>v.p===imDraft.p && String(v.id)===String(imDraft.v))) imDraft.v = '';
      imDirty = true; renderIssue(); return;
    }
    if (e.target.id === 'imAttInput' && modalId) {
      const files = [...(e.target.files || [])];
      files.forEach(f => addMockAttachment(modalId, { name: f.name, type: f.type, size: f.size }, false));
      if (files.length) { renderIssue(); toast(`${files.length} 件のファイルを添付しました`); }
    }
    if (e.target.id === 'imCmtFile') {
      const files = [...(e.target.files || [])];
      files.forEach(f => imCmtFiles.push({ name: f.name, type: f.type, size: f.size }));
      if (files.length) renderIssue();
    }
  });

  mdl.addEventListener('dragover', e => {
    const z = e.target.closest('#imAttDrop');
    if (z) { e.preventDefault(); z.classList.add('over'); }
  });
  mdl.addEventListener('dragleave', e => {
    const z = e.target.closest('#imAttDrop');
    if (z) z.classList.remove('over');
  });
  mdl.addEventListener('drop', e => {
    const z = e.target.closest('#imAttDrop');
    if (!z || !modalId) return;
    e.preventDefault(); z.classList.remove('over');
    const files = [...(e.dataTransfer?.files || [])];
    if (!files.length) return;
    files.forEach(f => addMockAttachment(modalId, { name: f.name, type: f.type, size: f.size }, false));
    renderIssue();
    toast(`${files.length} 件のファイルを添付しました`);
  });

  mdl.addEventListener('paste', e => {
    if (e.target.id !== 'imDescTa' || !modalId) return;
    const items = [...(e.clipboardData?.items || [])];
    const imgItem = items.find(it => it.type.startsWith('image/'));
    if (!imgItem) return;
    e.preventDefault();
    const f = imgItem.getAsFile();
    const att = addMockAttachment(modalId, { name: f?.name || `pasted_${nextAttId}.png`, kind: 'image', size: f?.size || '210 KB', url: SCREENSHOT_SVG }, true);
    renderIssue();
    toast(`画像「${att.name}」を添付して本文へ挿入しました`);
  });

  mdl.addEventListener('click', e => {
    if (e.target.closest('#lightbox')) return;
    if (e.target.closest('.im-close') || e.target.id === 'imCloseFoot') return closeIssue();
    if (e.target.closest('[data-sheet-back]') && imSheetBack) {
      const back=imSheetBack;
      closeIssue({keepSurface:true});
      return back();
    }
    if (e.target.id === 'imOpenRedmine') { e.preventDefault(); return toast('実装時は Redmine 本体のタスク画面を別タブで開きます'); }
    if (e.target.closest('#imDescView') || e.target.id === 'imDescEditBtn') {
      if (e.target.closest('[data-lb-src]')) {
        const src = e.target.closest('[data-lb-src]').dataset.lbSrc;
        const att = issueAttachments(modalId).find(a => a.name === src) || { name: src, kind: 'image', url: SCREENSHOT_SVG };
        return openLightbox(att);
      }
      if (e.target.closest('[data-open]')) { e.preventDefault(); return openIssue(+e.target.closest('[data-open]').dataset.open); }
      if (!isSnap(world)) { imDescEditing = true; imDescPreview = false; renderIssue(); setTimeout(() => document.getElementById('imDescTa')?.focus(), 20); }
      return;
    }
    if (e.target.id === 'imDescDone') { imDescEditing = false; imDescPreview = false; return renderIssue(); }
    const mdMode = e.target.closest('[data-md-mode]');
    if (mdMode) { imDescPreview = mdMode.dataset.mdMode === 'preview'; return renderIssue(); }
    const mdAct = e.target.closest('[data-md]');
    if (mdAct) {
      const ta = document.getElementById('imDescTa'); if (!ta) return;
      const k = mdAct.dataset.md, st = ta.selectionStart, en = ta.selectionEnd, sel = ta.value.slice(st, en) || 'テキスト';
      const rep = k === 'bold' ? `**${sel}**` : k === 'ul' ? `\n- ${sel}` : k === 'code' ? `\`${sel}\`` : `\n## ${sel}`;
      ta.value = ta.value.slice(0, st) + rep + ta.value.slice(en);
      imDraft.desc = ta.value; imDirty = true; ta.focus();
      return;
    }
    if (e.target.id === 'imPasteDemo' && modalId) {
      const att = addMockAttachment(modalId, { name: `画面キャプチャ_${nextAttId}.png`, kind: 'image', size: '196 KB', url: SCREENSHOT_SVG }, true);
      imDescPreview = true;
      renderIssue();
      return toast(`スクショ「${att.name}」を添付して本文へ挿入しました`);
    }
    const attIns = e.target.closest('[data-att-ins]');
    if (attIns && modalId) {
      e.stopPropagation();
      const att = issueAttachments(modalId).find(a => a.id === attIns.dataset.attIns);
      if (att && imDraft) {
        imDraft.desc = (imDraft.desc || '') + (att.kind === 'image' ? `\n![${att.name}](${att.name})` : `\nattachment:${att.name}`);
        imDirty = true; renderIssue(); toast(`「${att.name}」のリンクを説明へ挿入しました`);
      }
      return;
    }
    const attDel = e.target.closest('[data-att-del]');
    if (attDel && modalId) {
      e.stopPropagation();
      const id=attDel.dataset.attDel;
      if(!Hub.canEditIssue(modalId))return;
      if(Hub.state.issueAttachments?.[modalId]?.some(file=>file.id===id)&&!Hub.removeIssueAttachment(modalId,id))return toast('添付を削除できませんでした');
      ATTACHMENTS[modalId] = (ATTACHMENTS[modalId] || []).filter(a => a.id !== id);
      renderIssue(); toast('添付ファイルを削除しました');
      return;
    }
    const attPrev = e.target.closest('[data-att-preview]');
    if (attPrev && modalId) {
      const att = issueAttachments(modalId).find(a => a.id === attPrev.dataset.attPreview);
      return openLightbox(att);
    }
    const execution = e.target.closest('[data-issue-set-execution]');
    if (execution && modalId) {
      const previous = imStatusChoice;
      imStatusChoice = execution.dataset.issueSetExecution;
      saveIssueModal();
      if (imStatusChoice) imStatusChoice = previous;
      return;
    }
    const ltab = e.target.closest('[data-ltab]');
    if (ltab) {
      imLeftTab = ltab.dataset.ltab;
      renderIssue();
      mdl.querySelector(`[data-ltab="${imLeftTab}"]`).focus({ preventScroll: true });
      return;
    }
    if (e.target.closest('.im-jtoggle')) {
      imJournalCollapsed = !imJournalCollapsed;
      syncIssueJournalPane();
      return;
    }
    const jtab = e.target.closest('[data-jtab]');
    if (jtab) { imJournalTab = jtab.dataset.jtab; mdl.querySelector('.im-jscroll').scrollTop = 0; renderIssue(); return mdl.querySelector(`[data-jtab="${imJournalTab}"]`).focus(); }
    const cmtRm = e.target.closest('[data-cmt-rm]');
    if (cmtRm) { imCmtFiles.splice(+cmtRm.dataset.cmtRm, 1); return renderIssue(); }
    const w = e.target.closest('[data-wl]'); if (w) { wlKind = w.dataset.wl; return renderIssue(); }
    const blockAdd=e.target.closest('[data-block-add]'),blockRemove=e.target.closest('[data-block-remove]');
    if(blockAdd||blockRemove){
      const chosen=Number(blockAdd?.parentElement.querySelector('select').value);
      if(blockAdd&&!chosen)return toast('タスクを選択してください');
      const [from,to]=blockRemove?blockRemove.dataset.blockRemove.split(':').map(Number):blockAdd.dataset.blockAdd==='in'?[chosen,modalId]:[modalId,chosen];
      const changed=world==='draft'?Hub.editDraftBlockRelation(rows,from,to,!!blockRemove):Hub.editBlockRelation(from,to,!!blockRemove);
      if(changed){render();renderIssue();}
      return;
    }
    const relatedLink = e.target.closest('[data-open]');
    if (relatedLink) {
      e.preventDefault();
      return mgFollowIssueLink(+relatedLink.dataset.open, relatedLink.closest('.im-related-grid') ? 'related' : 'todo');
    }
    if (e.target.id === 'imSave') return saveIssueModal();
    if (e.target.id === 'toCal') { if (window.parent !== window) { closeIssue(); parent.postMessage({ ngTab: '稼働日' }, '*'); } else toast('一体化モックではホームタブへ移ります'); }
  });
  document.addEventListener('keydown', e => {
    if (lb.classList.contains('open')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && mdl.classList.contains('open') && !document.querySelector('#mgDialog[open], .budget-confirm-dialog[open]')) {
      e.preventDefault(); saveIssueModal();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && e.target.id === 'imCmtTa') {
      e.preventDefault(); saveIssueModal();
    }
  });
  // 表の番号をクリックするとポップアップ
  document.addEventListener('click', e => { const a = e.target.closest('a.idlink'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); e.stopPropagation(); openIssue(+a.closest('tr').dataset.key.slice(1)); }, true);

  // ===== フィルターペイン（現物 filter_pane.js と同じ構成：ビュー → よく使う条件 → プロジェクト → 条件 → 表示） =====
  // 文言・演算子・既定の条件・よく使う条件は filter_view_selector.js / filter_conditions.js / filter_summary.js / filter/project_tree.js の日本語のまま。
  // データは架空。保存ビュー・Redmine フィルタ・既定（★）はモックの中だけで動く。
  let ME = Hub.who();
  const opt = a => a.map(x => Array.isArray(x) ? { id: String(x[0]), name: x[1] } : { id: x, name: x });
  const FIELDS = [
    { field: 'my_relation', name: '自分との関係', kind: 'self_relation', group: 'basic', options: opt([['assignee','自分が担当者'],['requester','自分が依頼者'],['project_manager','自分が管理者であるプロジェクト']]) },
    { field: 'status_id', name: 'ステータス', kind: 'status', group: 'basic', options: opt(Object.keys(statuses)) },
    { field: 'assigned_to_id', name: '担当者', kind: 'basic', group: 'basic', options: opt([['me', '<< 自分 >>'], ...Object.keys(people).map(n => [n, n]), ['', '未割当']]) },
    { field: 'requester_id', name: '依頼者', kind: 'basic', group: 'basic', options: opt([['me','<< 自分 >>'], ...Object.keys(people).map(n=>[n,n])]) },
    { field: 'tracker_id', name: 'トラッカー', kind: 'basic', group: 'basic', options: opt(TRACKERS) },
    { field: 'priority_id', name: '優先度', kind: 'basic', group: 'basic', options: opt(['低め', '通常', '高め', '急いで']) },
    { field: 'fixed_version_id', name: 'ユニット', kind: 'basic', group: 'basic', options: opt(versions.map(v => [v.id, v.name])) },
    { field: 'due_date', name: '期日', kind: 'date', group: 'date' },
    { field: 'start_date', name: '開始日', kind: 'date', group: 'date' },
    { field: 'parent_relation', name: '親子関係', kind: 'relation', group: 'relation' },
  ];
  const FDEF = Object.fromEntries(FIELDS.map(d => [d.field, d]));
  function operatorsFor(kind) {
    const inc = ['=', '含む'], exc = ['!', '除外'];
    if (kind === 'self_relation') return [['=', 'いずれかに該当'], ['all', '制限なし']];
    if (kind === 'status') return [['o', '未完了'], ['c', '完了'], inc, exc];
    if (kind === 'date') return [['<t-', '期限切れ（今日より前）'], ['t', '今日'], ['w', '今週'], ['nw', '来週'], ['m', '今月'], ['><t+', '今日から %{n} 日以内'], ['><', '期間を指定'], ['!*', '未設定'], ['*', '設定あり']];
    if (kind === 'relation') return [['parent:!*', '最上位のみ'], ['child:*', '子を持つ'], ['child:!*', '子を持たない']];
    return [inc, exc, ['all', 'すべて']];
  }
  const QUICK = [
    {id:'my_related',name:'自分に関係するタスク',f:{my_relation:{op:'=',v:['assignee','requester','project_manager']}},replacesOwnRelations:true},
    {id:'my_managed_projects',name:'自分が管理者であるプロジェクト',f:{my_relation:{op:'=',v:['project_manager']}},replacesOwnRelations:true},
    {id:'my_requests',name:'自分の依頼',f:{requester_id:{op:'=',v:['me']},status_id:{op:'o',v:[]}}},
    {id:'my_acceptance',name:'自分の検収待ち',f:{requester_id:{op:'=',v:['me']},status_id:{op:'=',v:['承認待ち']}}},
    {id:'unassigned',name:'未割当',f:{assigned_to_id:{op:'=',v:['']},status_id:{op:'o',v:[]}}},
    { id: 'mine_open', name: '自分の未完了', f: { status_id: { op: 'o', v: [] }, assigned_to_id: { op: '=', v: ['me'] } } },
    { id: 'week', name: '今週が期日', f: { due_date: { op: 'w', v: [] } } },
    { id: 'overdue', name: '期限切れ', f: { due_date: { op: '<t-', v: ['1'] }, status_id: { op: 'o', v: [] } } },
    { id: 'undated', name: '日付未設定', f: { start_date: { op: '!*', v: [] }, due_date: { op: '!*', v: [] } } },
  ];
  const FPV = {
    views: [
      { id: 1, name: '自部署のプロジェクト', st: { projectScope: 'mine', p: [], f: {}, anc: true } },
      { id: 2, name: '自分の未完了', st: { p: [1, 2], f: { status_id: { op: 'o', v: [] }, assigned_to_id: { op: '=', v: ['me'] } }, anc: true } },
      { id: 3, name: '契約・検査・支払（伊藤・渡辺・佐藤）', st: { p: [1], f: { assigned_to_id: { op: '=', v: [I, W, S] } }, anc: true } },
      { id: 4, name:'自分の依頼', st:{projectScope:'all', p:[], f:{requester_id:{op:'=',v:['me']},status_id:{op:'o',v:[]}}, anc:true} },
      { id: 5, name:'自分の検収待ち', st:{projectScope:'all', p:[], f:{requester_id:{op:'=',v:['me']},status_id:{op:'=',v:['承認待ち']}}, anc:true} },
      { id: 6, name:'未割当のバックログ', st:{projectScope:'all', p:[], f:{assigned_to_id:{op:'=',v:['']},status_id:{op:'o',v:[]}}, anc:true} },
    ],
    queries: [{ id: 41, name: '工事中のタスク', st: { p: [1], f: { status_id: { op: 'o', v: [] }, fixed_version_id: { op: '=', v: ['12'] } }, anc: true },
      warnings: ['並び順（優先度）は反映されません', '表示する列は反映されません'] }],
    def: 'v:1',
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  const defaultFilterViews = clone(FPV.views);
  let fst = clone(FPV.views[0].st), fsrc = { t: 'v', id: 1 };
  let fpViewOpen = false, fpCreate = false, fpFs = '', fpPop = null, nextView = 10;
  let drafts = {}, lastFS = null;
  const quickFilters = {
    overdue: {label: '超過', matches: row => Boolean(isLate(row))},
    review: {label: '承認待', matches: row => row.status === '承認待ち'},
    unassigned: {label: '未割当', matches: row => row.status !== '完了' && Hub.issueTodos.matches(row, [''])},
  };
  const quickSelected = new Set();
  const isRowCollapsed = key => !quickSelected.size && collapsed.has(key);
  const quickButtons = [...document.querySelectorAll('[data-gantt-quick]')];
  for (const button of quickButtons) button.addEventListener('click', () => {
    const key = button.dataset.ganttQuick;
    if (!quickSelected.delete(key)) quickSelected.add(key);
    checked.clear();
    render();
    renderFP();
  });
  const normSt = s => ({ projectScope: s.projectScope || 'custom', p: s.projectScope && s.projectScope !== 'custom' ? [] : [...(s.customProjectIds || s.p)].sort((a, b) => a - b), f: Object.fromEntries(Object.keys(s.f).sort().map(k => [k, { op: s.f[k].op, v: s.f[k].v.map(String).sort() }])), anc: s.anc !== false });
  const sameSt = (a, b) => JSON.stringify(normSt(a)) === JSON.stringify(normSt(b));
  const sameCond = (a, b) => !!a && !!b && a.op === b.op && JSON.stringify(a.v.map(String).sort()) === JSON.stringify(b.v.map(String).sort());
  const srcObj = () => fsrc ? (fsrc.t === 'v' ? FPV.views : FPV.queries).find(x => x.id === fsrc.id) : null;
  function restoreFilterViews() {
    const saved = Hub.ganttViews.read();
    FPV.views = saved?.views?.length ? saved.views : clone(defaultFilterViews);
    FPV.def = saved ? saved.def : 'v:1';
    const [type, id] = (FPV.def || 'v:1').split(':');
    const favorite = (type === 'q' ? FPV.queries : FPV.views).find(view => view.id === Number(id));
    fsrc = favorite ? {t: type, id: favorite.id} : {t:'v', id:1};
    fst = clone(favorite?.st || defaultFilterViews[0].st);
    fst.f = Object.fromEntries(Object.entries(fst.f).filter(([key]) => Object.hasOwn(FDEF, key)));
    nextView = Math.max(9, ...FPV.views.map(view => view.id)) + 1;
    drafts = {};
    fpPop = null;
    fpViewOpen = false;
    fpCreate = false;
  }
  function saveFilterViews(views, def = FPV.def) {
    if (!Hub.ganttViews.write({views, def})) {
      toast('保存ビューを保存できませんでした');
      return false;
    }
    FPV.views = views;
    FPV.def = def;
    return true;
  }
  const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

  // 日付の範囲（今日 = TODAY。週は月曜はじまり）
  const WEEK0 = (() => { const w = new Date(TODAY + 'T00:00:00Z').getUTCDay(); return add(TODAY, -((w + 6) % 7)); })();
  function dateRange(x) {
    const y = +TODAY.slice(0, 4), m = +TODAY.slice(5, 7);
    switch (x.op) {
      case 't': return [TODAY, TODAY];
      case 'w': return [WEEK0, add(WEEK0, 6)];
      case 'nw': return [add(WEEK0, 7), add(WEEK0, 13)];
      case 'm': return [TODAY.slice(0, 8) + '01', new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)];
      case '><t+': return [TODAY, add(TODAY, +x.v[0] || 0)];
      case '><': return x.v[0] && x.v[1] ? [x.v[0], x.v[1]] : null;
      case '<t-': return ['', add(TODAY, -(+x.v[0] || 1))];
    }
    return null;
  }
  const sd = v => v ? `${+v.slice(5, 7)}/${+v.slice(8, 10)}` : '';
  const resolvedText = x => { const r = dateRange(x); if (!r) return ''; const a = sd(r[0]), b = sd(r[1]); return a || b ? (a === b ? a : `${a}〜${b}`) : ''; };
  function rowVal(r, field) {
    return { status_id: r.status, assigned_to_id: r.who, requester_id: r.requester, tracker_id: r.tracker, priority_id: r.priority, fixed_version_id: r.v }[field];
  }
  function fmatch(r, field, x) {
    const def = FDEF[field];
    if (def.kind === 'self_relation') {
      if (x.op === 'all' || !x.v.length) return true;
      const actor = Hub.who();
      const related = { assignee: Hub.issueTodos.matches(r,[actor]), requester: r.requester === actor, project_manager: Hub.isProjectManager?.(r.p) === true };
      return x.v.some(key => related[key] === true);
    }
    if (def.kind === 'relation') { const has = kids(r.id).length > 0; return x.op === 'parent:!*' ? !r.parent : x.op === 'child:*' ? has : !has; }
    if (def.kind === 'date') {
      const [s, d] = kids(r.id).length ? span(r) : [r.s, r.d], val = field === 'start_date' ? s : d;
      if (x.op === '!*') return !val; if (x.op === '*') return !!val; if (!val) return false;
      const rg = dateRange(x); if (!rg) return true; return (!rg[0] || val >= rg[0]) && (!rg[1] || val <= rg[1]);
    }
    if (x.op === 'o') return r.status !== '完了'; if (x.op === 'c') return r.status === '完了';
    if (x.op === 'all') return true;
    const vals = x.v.map(v => v === 'me' ? Hub.who() : String(v)), cur = String(rowVal(r, field) ?? ''), inn = field === 'assigned_to_id' ? Hub.issueTodos.matches(r,vals) : vals.includes(cur);
    return x.op === '=' ? inn : x.op === '!' ? !inn : true;
  }
  // 一致したタスク（match）と、文脈として出す親（ctx）
  function fsets() {
    const keys = Object.keys(fst.f), pool = rows.filter(r => fst.p.includes(r.p) && (order !== 'person' || !kids(r.id).length));
    const filter=document.getElementById('blockFilter')?.value||'';
    const eligible = pool.filter(r => keys.every(k => fmatch(r, k, fst.f[k])) && (
      !filter || (filter==='blocked' ? mgBlockers(r.id).length : !todoIsClosed(r.status)&&(mgBlockRelations()||[]).some(edge=>edge.from===r.id&&byId[edge.to]&&!todoIsClosed(byId[edge.to].status)))
    ));
    const active = [...quickSelected];
    const match = new Set(eligible.filter(row => active.every(key => quickFilters[key].matches(row))).map(row => row.id));
    const ctx = new Set();
    if ((keys.length || filter) && !active.length && fst.anc) for (const id of match) for (let p = byId[id]?.parent; p; p = byId[p]?.parent) if (!match.has(p)) ctx.add(p);
    const quickCounts = Object.fromEntries(Object.keys(quickFilters).map(key => [
      key, eligible.filter(row => quickFilters[key].matches(row) && active.every(activeKey => activeKey === key || quickFilters[activeKey].matches(row))).length,
    ]));
    return lastFS = { all: !keys.length && !filter && !active.length, match, ctx, total: pool.length, quickCounts };
  }
  document.getElementById('blockFilter').addEventListener('change',()=>{render();renderFP();});
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-block-details]');
    if(!button)return;
    event.stopImmediatePropagation();
    openIssue(Number(button.dataset.blockDetails),'related');
  },true);
  const countText = () => { const f = lastFS || fsets(); return `該当 ${f.match.size} 件／全 ${f.total} 件`; };
  function describeVal(k, x) {
    const def = FDEF[k], o = operatorsFor(def.kind).find(e => e[0] === x.op); if (!o) return '';
    let v = o[1];
    if (def.kind === 'date') { v = v.replace('%{n}', x.v[0] || ''); const r = resolvedText(x); if (r) v = `${v}（${r}）`; }
    else if (x.op === '=' || x.op === '!') v += ' ' + x.v.map(id => (def.options.find(o => o.id === String(id)) || { name: '選択済み' }).name).join('、');
    return v;
  }

  // 状態を変える（URL と再読込は現物では application.refreshFromState。モックはその場で描き直す）
  function applyF(next) {
    fst = {...next, f: Object.fromEntries(Object.entries(next.f).filter(([key]) => Object.hasOwn(FDEF, key)))};
    syncSelectedProjects();
    render();
    renderFP();
  }
  function setFilters(filters) { applyF({ ...fst, f: filters }); }
  function removeFields(keys, msg) {
    const before = clone(fst.f), f = clone(fst.f); keys.forEach(k => { delete f[k]; delete drafts[k]; });
    setFilters(f);
    toastUndo(msg, () => { setFilters(Object.assign(clone(fst.f), Object.fromEntries(keys.filter(k => before[k]).map(k => [k, before[k]])))); focusFk(keys[0] + ':operator') || focusFk('add'); });
  }
  function commit(field, x) { delete drafts[field]; setFilters({ ...clone(fst.f), [field]: { op: x.op, v: [...x.v].map(String) } }); }
  function defaultFilter(def) { return def.kind === 'date' ? { op: 'w', v: [] } : def.kind === 'relation' ? { op: 'parent:!*', v: [] } : { op: 'all', v: [] }; }
  const requiresValues = (def, x) => def.kind === 'date' ? x.op === '><' || x.op === '><t+' : !(x.op === 'o' || x.op === 'c' || x.op === '*' || x.op === '!*' || def.kind === 'relation');
  function setOperator(field, op) {
    const def = FDEF[field], x = drafts[field] || fst.f[field], next = { op, v: [] };
    if (op === '<t-') next.v = ['1'];
    else if (op === '><t+') next.v = [x.op === '><t+' ? String(x.v[0]) : '7'];
    else if (op === '><') next.v = x.op === '><' ? [...x.v] : ['', ''];
    else if ((op === '=' || op === '!') && (x.op === '=' || x.op === '!')) next.v = [...x.v];
    fpPop = null;
    if (op === '><' || ((op === '=' || op === '!') && !next.v.length)) { drafts[field] = next; renderFP(); focusFk(field + ':operator'); }
    else { commit(field, next); focusFk(field + ':operator'); }
  }
  const quickPressed = q => Object.keys(q.f).every(k => sameCond(fst.f[k], q.f[k]));
  // Project-scope controls share the current filter state with detailed filters and saved views.
  const projectScopeLabels = {all:'全社', mine:'自部署', member:'自分が参加', managed:'自分が管理', custom:'カスタム'};
  const projectPicker = document.getElementById('projectPicker');
  const projectSearch = document.getElementById('fpPq');
  const selectedOnly = document.getElementById('projectSelectedOnly');
  const projectResults = document.getElementById('fpPres');
  let effectiveProjectScope = 'mine';

  function syncSelectedProjects() {
    fst.projectScope ||= 'custom';
    if (fst.projectScope === 'custom') fst.customProjectIds ??= [...fst.p];
    const state = Hub.getState(), actor = state.people.find(person => person.name === Hub.who());
    const selection = ganttProjectSelection(projectCatalog, actor, fst.projectScope, fst.customProjectIds);
    fst.p = selection.ids;
    effectiveProjectScope = selection.scope;
  }

  function renderProjectPicker() {
    document.getElementById('projectFilterBtn').textContent = `PJ：${projectScopeLabels[effectiveProjectScope]}（${fst.p.length}件）`;
    projectPicker.querySelectorAll('[data-project-scope]').forEach(button => {
      button.setAttribute('aria-pressed', button.dataset.projectScope === fst.projectScope);
    });
    const focus = projectResults.contains(document.activeElement) ? document.activeElement.dataset : null;
    const selection = new Set(fst.p);
    const query = projectSearch.value.trim().toLowerCase();
    const matching = projects.filter(project => (!selectedOnly.checked || selection.has(project.id)) && project.path.toLowerCase().includes(query));
    function branch(folderIds) {
      const parentId = folderIds.at(-1);
      const depth = folderIds.length;
      const choices = matching.filter(project => project.folderIds.length === depth && project.folderIds.at(-1) === parentId);
      const childFolders = projectCatalog.filter(project => project.organizingFolder && project.folderIds.length === depth &&
        project.folderIds.at(-1) === parentId && matching.some(item => item.folderIds.includes(project.id)));
      const folders = childFolders.map(folder => {
        const descendants = projects.filter(project => project.folderIds.includes(folder.id));
        const checked = descendants.filter(project => selection.has(project.id)).length;
        return `<label class="project-choice project-folder" style="--folder-depth:${depth}"><input type="checkbox" data-project-folder="${folder.id}" ${checked === descendants.length ? 'checked' : ''} ${checked > 0 && checked < descendants.length ? 'data-mixed' : ''}>${esc(folder.name)} (${checked}/${descendants.length})</label>${branch([...folderIds, folder.id])}`;
      });
      return folders.join('') + choices.map(project =>
        `<label class="project-choice" style="--folder-depth:${depth}"><input type="checkbox" data-project-choice="${project.id}" ${selection.has(project.id) ? 'checked' : ''}>${esc(project.name)}</label>`
      ).join('');
    }
    projectResults.innerHTML = `<p class="fp-psum" aria-live="polite">${fst.p.length}件選択</p>${branch([]) || '<p>該当するプロジェクトはありません。</p>'}`;
    projectResults.querySelectorAll('[data-mixed]').forEach(input => { input.indeterminate = true; });
    if (focus) {
      const selector = focus.projectFolder ? `[data-project-folder="${focus.projectFolder}"]` : `[data-project-choice="${focus.projectChoice}"]`;
      (projectResults.querySelector(selector) || selectedOnly).focus();
    }
  }

  projectPicker.addEventListener('click', event => {
    const button = event.target.closest('[data-project-scope]');
    if (button) applyF({...fst, projectScope: button.dataset.projectScope});
  });
  projectPicker.addEventListener('change', event => {
    const input = event.target;
    if (input === selectedOnly) return renderProjectPicker();
    const folder = Number(input.dataset.projectFolder), projectId = Number(input.dataset.projectChoice);
    if (!folder && !projectId) return;
    const ids = folder ? projects.filter(project => project.folderIds.includes(folder)).map(project => project.id) : [projectId];
    const selection = new Set(fst.p);
    for (const id of ids) {
      if (input.checked) selection.add(id);
      else selection.delete(id);
    }
    applyF({...fst, projectScope: 'custom', customProjectIds: [...selection]});
  });
  projectSearch.addEventListener('input', renderProjectPicker);
  projectPicker.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !projectPicker.open) return;
    event.stopPropagation();
    projectPicker.open = false;
    projectPicker.querySelector('summary').focus();
  });
  document.addEventListener('pointerdown', event => {
    if (projectPicker.open && !projectPicker.contains(event.target)) projectPicker.open = false;
  });
  function fieldList() {
    const labels = { basic: '基本', date: '日付', relation: '親子', custom: 'カスタムフィールド' }, q = fpFs.toLowerCase();
    return ['basic', 'date', 'relation', 'custom'].map(g => {
      const defs = FIELDS.filter(d => d.group === g && d.name.toLowerCase().includes(q)); if (!defs.length) return '';
      return `<div class="fp-fgroup" role="group" aria-label="${labels[g]}"><div class="fp-h">${labels[g]}</div>` + defs.map(d => {
        const used = !!fst.f[d.field];
        return `<button type="button" class="fp-popt" role="option" data-fadd="${d.field}" data-fk="${d.field}:operator" aria-selected="${used}" aria-disabled="${used}" ${used ? 'disabled' : ''}>${d.name}${used ? '<span class="fp-used">使用中</span>' : ''}</button>`;
      }).join('') + '</div>';
    }).join('');
  }
  function condRow(def, x) {
    const f = def.field, ops = operatorsFor(def.kind), cur = ops.find(e => e[0] === x.op), opName = cur ? cur[1].replace('%{n}', 'n') : 'すべて';
    let h = `<div class="fp-row" data-frow="${f}"><span class="fp-fname">${def.name}</span>
      <button type="button" class="fp-op" data-fop="${f}" data-fk="${f}:operator" aria-haspopup="listbox" aria-expanded="${fpPop?.kind === 'op' && fpPop.field === f}" aria-label="演算子: ${opName}、クリックで変更">${opName}</button>`;
    if (requiresValues(def, x)) {
      if (x.op === '><t+') {
        h += `<input class="fp-num" type="number" min="1" max="365" step="1" data-fnum="${f}" data-fk="${f}:number" aria-label="${def.name}" aria-description="1〜365の整数を入力してください" value="${esc(x.v[0] || '')}">`;
      } else if (def.kind === 'date' && x.op === '><') {
        h += ['開始', '終了'].map((l, i) => `<label class="fp-dlabel">${l}<input class="fp-date" type="date" data-fdate="${f}:${i}" data-fk="${f}:${i ? 'to' : 'from'}" aria-label="${def.name} ${l}" value="${esc(x.v[i] || '')}"></label>`).join('');
      } else {
        h += `<div class="fp-vals">` + x.v.map(v => { const o = def.options.find(o => o.id === String(v)), n = o ? o.name : '選択済み';
          return `<span class="fp-chip"><span class="fp-chipl">${esc(n)}</span><button type="button" class="fp-chipx" data-fchiprm="${f}|${esc(v)}" aria-label="${esc(n)}を外す">×</button></span>`; }).join('')
          + `<button type="button" class="fp-vadd" data-fval="${f}" data-fk="${f}:values" aria-haspopup="listbox" aria-expanded="${fpPop?.kind === 'val' && fpPop.field === f}" aria-label="${def.name}の値を追加">＋</button></div>`;
      }
    }
    if (def.kind === 'self_relation') h += '<div class="fp-relation-hint">選んだ関係のいずれかに該当（OR）。ほかの条件とは AND で絞り込みます。</div>';
    if (def.kind === 'date') { const r = resolvedText(x); if (r) h += `<div class="fp-resolved">${r}</div>`; }
    if (drafts[f]) h += `<div class="fp-pending">値を指定すると条件を適用します</div>`;
    if (fpPop?.kind === 'op' && fpPop.field === f) h += `<div class="fp-pop" role="listbox" aria-label="演算子">` + ops.map(e => `<button type="button" class="fp-popt" role="option" data-fopv="${f}|${e[0]}" data-fk="${f}:operator" aria-selected="${e[0] === x.op}">${e[1].replace('%{n}', 'n')}</button>`).join('') + '</div>';
    if (fpPop?.kind === 'val' && fpPop.field === f) h += `<div class="fp-pop" role="listbox" aria-multiselectable="true" aria-label="${def.name} の値">` + def.options.map(o => { const s = x.v.map(String).includes(o.id);
      return `<button type="button" class="fp-popt" role="option" data-fvalv="${f}|${esc(o.id)}" data-fk="${f}:values" aria-selected="${s}">${esc(o.name)}${s ? '<span class="fp-used">選択中</span>' : ''}</button>`; }).join('') + '</div>';
    h += `<button type="button" class="fp-rm" data-frm="${f}" data-fk="${f}:remove" aria-label="${def.name}を外す">外す</button></div>`;
    return h;
  }
  function renderFP() {
    const body = document.getElementById('fpBody'), fk = document.activeElement?.dataset?.fk;
    const src = srcObj(), changed = src && !sameSt(fst, src.st), title = src ? src.name : '— 未保存の条件 —';
    const hasConditions = Object.keys(fst.f).length > 0 || Object.keys(drafts).length > 0;
    let h = `<section class="fp-view"><div class="fp-h fp-view-label">ビュー</div><button type="button" class="fp-act fp-clear" data-fa="clear" ${hasConditions ? '' : 'disabled'}>全解除</button><button type="button" class="fp-vtrig" data-fk="view" aria-haspopup="listbox" aria-expanded="${fpViewOpen}" title="${esc(title)}">${esc(title)}</button>`;
    if (fpViewOpen) {
      let list = '', stars = '';
      [['v', FPV.views, '保存ビュー', '保存'], ['q', FPV.queries, 'Redmine フィルタ', 'Redmine']].forEach(([t, items, gname, badge]) => {
        list += `<div class="fp-vgroup" role="group" aria-label="${gname}"><div class="fp-vgh">${gname}</div>`; stars += '<div class="fp-vgh" aria-hidden="true"></div>';
        items.forEach(it => {
          const s = fsrc && fsrc.t === t && fsrc.id === it.id, w = it.warnings || [], key = t + ':' + it.id, d = FPV.def === key;
          list += `<button type="button" class="fp-vopt" role="option" data-fv="${key}" aria-selected="${s}" title="${esc([it.name, ...w].join('\n'))}"><span class="fp-vname">${esc(it.name)}</span><span class="fp-vsrc">${badge}</span>${w.length ? `<span class="fp-vwarn">未反映 ${w.length}</span>` : ''}</button>`;
          stars += `<button type="button" class="fp-star" data-fstar="${key}" aria-pressed="${d}" aria-label="${esc(it.name)}${d ? ' の既定を解除' : ' を既定にする'}">${d ? '★' : '☆'}</button>`;
        });
        list += '</div>';
      });
      h += `<div class="fp-vpop"><div class="fp-vlist" role="listbox" aria-label="ビューを選択">${list}</div><div class="fp-vstars" role="group" aria-label="既定のビュー">${stars}</div><button type="button" class="fp-act wide" data-fa="create">＋ 今の条件を保存ビューにする</button></div>`;
    }
    if (changed) h += `<div class="fp-changes"><span class="fp-dirty">変更あり</span>${fsrc.t === 'v' ? '<button type="button" class="fp-act" data-fa="update">上書き保存</button>' : ''}<button type="button" class="fp-act" data-fa="new">新規保存</button><button type="button" class="fp-act" data-fa="restore">元に戻す</button></div>`;
    if (src && src.warnings?.length) h += `<details class="fp-warn" open><summary>反映されない設定</summary><ul>${src.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>`;
    if (fpCreate) h += `<form class="fp-create" id="fpCreate"><input class="fp-in" id="fpVname" data-fk="vname" aria-label="保存ビュー名" placeholder="保存名を入力"><button type="submit" class="fp-act">保存</button><button type="button" class="fp-act" data-fa="cancel">キャンセル</button></form>`;
    h += '</section>';
    h += `<section class="fp-quick" aria-label="よく使う条件"><div class="fp-h">よく使う条件</div>${QUICK.map(q => `<button type="button" class="fp-qbtn" data-fq="${q.id}" data-fk="quick:${q.id}" aria-pressed="${quickPressed(q)}">${q.name}</button>`).join('')}</section>`;
    h += '<section class="fp-rows">' + FIELDS.map(d => { const x = drafts[d.field] || fst.f[d.field]; return x ? condRow(d, x) : ''; }).join('')
      + `<button type="button" class="fp-add" data-fk="add" aria-haspopup="dialog" aria-expanded="${fpPop?.kind === 'field'}">＋ 条件を追加</button>`
      + (fpPop?.kind === 'field' ? `<div class="fp-pop fp-fpop" role="dialog" aria-label="条件を追加"><input type="search" class="fp-in" id="fpFs" data-fk="fs" aria-label="項目名を検索" value="${esc(fpFs)}"><div class="fp-flist" id="fpFlist" role="listbox" aria-label="追加する条件">${fieldList()}</div></div>` : '') + '</section>';
    h += `<section class="fp-foot"><div class="fp-h">表示</div><label class="fp-anc"><input type="checkbox" data-fanc data-fk="display:ancestors" ${fst.anc ? 'checked' : ''} aria-label="一致したタスクの親も表示する"><span>一致したタスクの親も表示する</span></label>
      <div class="fp-counts">${countText()}</div></section>`;
    body.innerHTML = h;
    if (fk) focusFk(fk) || (fk.includes(':') && focusFk('add'));
  }
  function focusFk(k) { const n = document.querySelector(`#fpBody [data-fk="${k}"]`); if (n && !n.disabled) { n.focus(); return true; } return false; }
  // ツールバーの条件の要約（現物の filter_summary と同じく、選んだプロジェクトと条件を並べる。押すとペインを開く）
  function renderFsum() {
    const el = document.getElementById('fsum'); if (!el) return;
    el.innerHTML = Object.entries(fst.f).map(([k, x]) => `<button type="button" class="chip" data-fpopen title="${FDEF[k].name}: ${esc(describeVal(k, x))}">${FDEF[k].name} <b>${esc(describeVal(k, x))}</b></button>`).join('');
    renderProjectPicker();
    for (const button of quickButtons) {
      const key = button.dataset.ganttQuick;
      button.textContent = `${quickFilters[key].label} ${lastFS.quickCounts[key]}`;
      button.setAttribute('aria-pressed', quickSelected.has(key));
    }
    const c = document.querySelector('#fpBody .fp-counts'); if (c) c.textContent = countText();
  }
  function setPane(open) {
    const p = document.getElementById('fpane'); p.classList.toggle('collapsed', !open); document.body.classList.toggle('fp-collapsed', !open);
    const t = document.getElementById('fpCollapse'); t.setAttribute('aria-expanded', open); t.setAttribute('aria-label', open ? 'フィルターペインを折り畳む' : 'フィルターペインを展開する'); t.title = t.getAttribute('aria-label');
    layout(); render();
  }
  function toastUndo(msg, undo) {
    toast(msg); const t = document.getElementById('gantt-toast'), b = document.getElementById('toastAct');
    b.hidden = false; b.onclick = () => { b.hidden = true; t.classList.remove('show'); undo(); };
    clearTimeout(t._t); t._t = setTimeout(() => { t.classList.remove('show'); b.hidden = true; }, 5000); b.focus();
  }
  document.getElementById('fpCollapse').onclick = () => setPane(document.getElementById('fpane').classList.contains('collapsed'));
  document.getElementById('fsum').addEventListener('click', e => { if (e.target.closest('[data-fpopen]') && document.getElementById('fpane').classList.contains('collapsed')) setPane(true); });
  const fpb = document.getElementById('fpBody');
  fpb.addEventListener('click', e => {
    const g = s => e.target.closest(s);
    let n;
    if (g('[data-fk="view"]')) { fpViewOpen = !fpViewOpen; renderFP(); if (fpViewOpen) (fpb.querySelector('.fp-vopt[aria-selected="true"]') || fpb.querySelector('.fp-vopt'))?.focus(); return; }
    if ((n = g('[data-fv]'))) { const [t, id] = n.dataset.fv.split(':'); fsrc = { t, id: +id }; fpViewOpen = false; drafts = {}; applyF(clone(srcObj().st)); focusFk('view'); return; }
    if ((n = g('[data-fstar]'))) { const k = n.dataset.fstar, on = FPV.def === k; if (!saveFilterViews(FPV.views, on ? null : k)) return; renderFP(); focusFk('view'); fpb.querySelector(`[data-fstar="${k}"]`)?.focus(); return toast(on ? '既定フィルタを解除しました' : '既定フィルタを設定しました'); }
    if ((n = g('[data-fa]'))) {
      const a = n.dataset.fa, src = srcObj();
      if (a === 'create' || a === 'new') { fpViewOpen = false; fpCreate = true; renderFP(); return document.getElementById('fpVname').focus(); }
      if (a === 'cancel') { fpCreate = false; return renderFP(); }
      if (a === 'update') { if (!saveFilterViews(FPV.views.map(view => view === src ? {...view, st:clone(fst)} : view))) return; renderFP(); return toast('保存ビューを上書きしました'); }
      if (a === 'restore') { drafts = {}; return applyF(clone(src.st)); }
      if (a === 'clear') {
        const keys = Object.keys(fst.f);
        drafts = {};
        fpViewOpen = false;
        fpPop = null;
        if (keys.length) return removeFields(keys, 'フィルター条件を全解除しました');
        renderFP();
        focusFk('view');
        return;
      }
    }
    if ((n = g('[data-fq]'))) {
      const q = QUICK.find(x => x.id === n.dataset.fq);
      if (quickPressed(q)) { const others = QUICK.filter(o => o !== q && quickPressed(o)); removeFields(Object.keys(q.f).filter(k => !others.some(o => o.f[k] && sameCond(o.f[k], q.f[k]))), `${q.name}の条件を外しました`); }
      else {
        const next = clone(fst.f);
        if (q.replacesOwnRelations) for (const key of ['assigned_to_id','requester_id']) {
          if (sameCond(next[key], { op: '=', v: ['me'] })) { delete next[key]; delete drafts[key]; }
        }
        Object.keys(q.f).forEach(k => delete drafts[k]); setFilters({ ...next, ...clone(q.f) });
      }
      return focusFk('quick:' + q.id);
    }
    if ((n = g('[data-frm]'))) { const f = n.dataset.frm; return removeFields([f], `${FDEF[f].name}の条件を外しました`); }
    if ((n = g('[data-fopv]'))) { const [f, op] = n.dataset.fopv.split('|'); return setOperator(f, op); }
    if ((n = g('[data-fop]'))) { const f = n.dataset.fop; fpPop = fpPop?.kind === 'op' && fpPop.field === f ? null : { kind: 'op', field: f }; renderFP(); return fpb.querySelector('.fp-pop .fp-popt')?.focus(); }
    if ((n = g('[data-fvalv]'))) {
      const [f, v] = n.dataset.fvalv.split('|'), x = drafts[f] || fst.f[f], s = x.v.map(String).includes(v), vals = s ? x.v.filter(y => String(y) !== v) : [...x.v, v];
      commit(f, { op: vals.length ? (x.op === '!' ? '!' : '=') : 'all', v: vals }); fpPop = { kind: 'val', field: f }; renderFP();
      return fpb.querySelector(`[data-fvalv="${f}|${v}"]`)?.focus();
    }
    if ((n = g('[data-fval]'))) { const f = n.dataset.fval; fpPop = fpPop?.kind === 'val' && fpPop.field === f ? null : { kind: 'val', field: f }; renderFP(); return fpb.querySelector('.fp-pop .fp-popt')?.focus(); }
    if ((n = g('[data-fchiprm]'))) { const [f, v] = n.dataset.fchiprm.split('|'), x = fst.f[f], next = x.v.filter(y => String(y) !== v); return commit(f, { op: next.length ? x.op : 'all', v: next }); }
    if (g('[data-fk="add"]')) { fpPop = fpPop?.kind === 'field' ? null : { kind: 'field' }; fpFs = ''; renderFP(); return document.getElementById('fpFs')?.focus(); }
    if ((n = g('[data-fadd]'))) { if (n.disabled) return; const d = FDEF[n.dataset.fadd]; fpPop = null; commit(d.field, defaultFilter(d)); return focusFk(d.field + ':operator'); }
  });
  fpb.addEventListener('input', e => {
    if (e.target.id === 'fpFs') { fpFs = e.target.value; document.getElementById('fpFlist').innerHTML = fieldList(); }
  });
  fpb.addEventListener('change', e => {
    const t = e.target;
    if (t.matches('[data-fanc]')) return applyF({ ...fst, anc: t.checked });
    if (t.dataset.fnum) { const f = t.dataset.fnum, v = String(t.value), n = Number(v), ok = /^\d+$/.test(v) && n >= 1 && n <= 365;
      t.setAttribute('aria-invalid', ok ? 'false' : 'true'); if (ok) commit(f, { op: (drafts[f] || fst.f[f]).op, v: [String(n)] }); return; }
    if (t.dataset.fdate) { const [f, i] = t.dataset.fdate.split(':'), x = drafts[f] || fst.f[f], v = [...x.v]; v[+i] = t.value;
      const ok = v.every(d => /^\d{4}-\d{2}-\d{2}$/.test(d)) && v[0] <= v[1];
      if (ok) commit(f, { op: '><', v }); else { drafts[f] = { op: '><', v }; fpb.querySelectorAll(`[data-fdate^="${f}:"]`).forEach(n => n.setAttribute('aria-invalid', 'true')); } }
  });
  fpb.addEventListener('submit', e => {
    e.preventDefault(); const name = document.getElementById('fpVname').value.trim(); if (!name) return document.getElementById('fpVname').focus();
    const v = { id:nextView, name, st:clone(fst) };
    if (!saveFilterViews([...FPV.views, v])) return;
    nextView++;
    fsrc = { t: 'v', id: v.id }; fpCreate = false; renderFP(); focusFk('view'); toast('保存ビューを作成しました');
  });
  fpb.addEventListener('keydown', e => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape' && (fpPop || fpViewOpen)) { e.preventDefault(); e.stopPropagation(); const back = fpPop?.kind === 'field' ? 'add' : fpPop ? fpPop.field + (fpPop.kind === 'op' ? ':operator' : ':values') : 'view'; fpPop = null; fpViewOpen = false; renderFP(); focusFk(back); return; }
    const pop = e.target.closest('.fp-pop, .fp-vlist'); if (!pop || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const opts = [...pop.querySelectorAll('.fp-popt:not([disabled]), .fp-vopt')], i = opts.indexOf(document.activeElement); if (!opts.length) return;
    e.preventDefault(); opts[e.key === 'Home' ? 0 : e.key === 'End' ? opts.length - 1 : e.key === 'ArrowDown' ? (i + 1) % opts.length : (i - 1 + opts.length) % opts.length].focus();
  });
  restoreFilterViews();
  syncSelectedProjects();
  renderFP();

  setPane(false);

  // ---- v4: セグメント・タブの滑るピル ----
  function syncSegThumbG(container) {
    if (!container) return;
    const onBtn = container.querySelector(':scope > button.on');
    if (!onBtn) return;
    container.classList.add('has-thumb');
    if (container.classList.contains('mode')) {
      container.classList.toggle('thumb-draft', onBtn.dataset.mode === 'draft');
    }
    let thumb = container.querySelector(':scope > .seg-thumb');
    if (!thumb) {
      thumb = document.createElement('span');
      thumb.className = 'seg-thumb';
      thumb.setAttribute('aria-hidden', 'true');
      container.prepend(thumb);
    }
    thumb.style.transform = `translateX(${onBtn.offsetLeft}px)`;
    thumb.style.width = `${onBtn.offsetWidth}px`;
  }
  function syncAllThumbsG() {
    document.querySelectorAll('.tabs, .seg').forEach(g => syncSegThumbG(g));
  }
  document.addEventListener('click', e => {
    const g = e.target.closest('.tabs, .seg');
    if (g) requestAnimationFrame(() => syncSegThumbG(g));
  });
  document.addEventListener('designlabchange',event=>{
    if(event.target!==document.documentElement) return;
    const height=event.detail['row-height']??36;
    if(height===RH) return;
    const row=gridpane.scrollTop/RH;
    RH=height;
    document.body.style.setProperty('--row',RH+'px');
    render();
    gridpane.scrollTop=tlpane.scrollTop=row*RH;
  });
  window.addEventListener('resize', syncAllThumbsG);
  requestAnimationFrame(syncAllThumbsG);
  setTimeout(syncAllThumbsG, 180);

  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
      const btn = document.getElementById('toastAct');
      if (btn && !btn.hidden) { e.preventDefault(); btn.click(); }
    }
  });

  // ===== v6：右コメント・通知ペイン（notification_pane.js 相当・Tactile Minimalism 統一） =====
  const NOTIFS = [
    { id: 'n1', tab: 'comments', issueId: 1212, projId: 1, user: '佐藤 花子', action: 'コメント', time: '11/17 09:42', unread: true,
      excerpt: '広報課から原稿の修正依頼が来ています（写真の差し替え・問い合わせ先の表記統一）。11/18 午前までに修正版を送付予定です。', changes: [] },
    { id: 'n2', tab: 'comments', issueId: 1222, projId: 1, user: '高橋 次郎', action: 'コメント + 更新', time: '11/17 08:55', unread: true,
      excerpt: '別館2階の鍵の受け渡しが完了しました。残りの書庫移動は 11/19 午前に実施します。', changes: ['状態: 進行中 → 承認待ち'] },
    { id: 'n3', tab: 'comments', issueId: 1214, projId: 1, user: '山田 太郎', action: 'コメント', time: '11/16 17:15', unread: false,
      excerpt: '庁内掲示板へ Q&A を追記しました。追加質問があれば 11/17 中に回答します。', changes: [] },
    { id: 'n4', tab: 'comments', issueId: 301, projId: 2, user: '高橋 次郎', action: 'コメント', time: '11/16 15:20', unread: true,
      excerpt: '積算単価の最新改定表を反映中です。確認をお願いします。', changes: [] },
    { id: 'n5', tab: 'updates', issueId: 1212, projId: 1, user: '山田 太郎', action: '更新', time: '11/16 16:40', unread: false,
      excerpt: '', changes: ['期日: 11/13（超過）'] },
    { id: 'n6', tab: 'updates', issueId: 1206, projId: 1, user: '佐藤 花子', action: '更新', time: '11/16 14:10', unread: false,
      excerpt: '', changes: ['ステータス: 新規 → 進行中'] },
    { id: 'n7', tab: 'updates', issueId: 1227, projId: 1, user: '山田 太郎', action: '更新', time: '11/15 18:05', unread: false,
      excerpt: '', changes: ['担当者: 未割当 → 山田 太郎', '開始日: 11/16'] },
  ];
  let npTab = 'comments', npScope = 'selected';

  function pushNotifComment(issueId, txt) {
    if (window.parent?.MockHub?.inbox) return;
    const r = byId[issueId]; if (!r) return;
    NOTIFS.unshift({ id: 'n' + Date.now(), tab: 'comments', issueId, projId: r.p, user: '山田 太郎', action: 'コメント', time: 'たった今', unread: false, excerpt: txt || 'ファイルを添付しました', changes: [] });
    renderNotifPane();
  }

  function renderNotifPane() {
    if (window.parent?.MockHub?.inbox) return;
    const body = document.getElementById('npBody'); if (!body) return;
    const filtered = NOTIFS.filter(n => npScope === 'all' || fst.p.includes(n.projId));
    const cList = filtered.filter(n => n.tab === 'comments');
    const uList = filtered.filter(n => n.tab === 'updates');
    const shown = npTab === 'comments' ? cList : uList;
    const unreadTotal = filtered.filter(n => n.unread).length;
    const badge = document.getElementById('npUnreadBadge');
    if (badge) { badge.textContent = String(unreadTotal); badge.hidden = unreadTotal === 0; }

    body.innerHTML = `
      <div class="np-ctrl">
        <div class="seg np-scope-seg" role="radiogroup" aria-label="表示範囲">
          <button type="button" data-np-scope="selected" class="${npScope === 'selected' ? 'on' : ''}">選択中のみ</button>
          <button type="button" data-np-scope="all" class="${npScope === 'all' ? 'on' : ''}">全プロジェクト</button>
        </div>
        <div class="seg np-tab-seg" role="tablist" aria-label="通知種別">
          <button type="button" data-np-tab="comments" class="${npTab === 'comments' ? 'on' : ''}">コメント<span class="ncnt num">${cList.length}</span></button>
          <button type="button" data-np-tab="updates" class="${npTab === 'updates' ? 'on' : ''}">更新通知<span class="ncnt num">${uList.length}</span></button>
        </div>
      </div>
      <div class="np-list" role="list">
        ${shown.length ? shown.map(n => {
          const r = byId[n.issueId], proj = projects.find(p => p.id === n.projId) || projects[0];
          const subj = r ? r.subject : `#${n.issueId}`;
          return `<div class="np-card ${n.unread ? 'unread' : ''}" role="listitem" data-np-open="${n.id}">
            <div class="np-cmeta">${n.unread ? '<span class="np-udot" title="未読"></span>' : ''}<span class="np-iss num" title="#${n.issueId} ${escHtml(subj)}">#${n.issueId} ${escHtml(subj)}</span><span class="np-tm num">${n.time}</span></div>
            <div class="np-who"><i style="background:${people[n.user] || '#5b8def'}">${n.user[0]}</i><b>${n.user}</b><span>が${n.action}</span></div>
            ${n.changes.length ? `<ul class="np-changes">${n.changes.map(c => `<li>${escHtml(c)}</li>`).join('')}</ul>` : ''}
            ${n.excerpt ? `<div class="np-excerpt">${escHtml(n.excerpt)}</div>` : ''}
            <div class="np-cfoot"><span class="np-proj"><i style="background:${proj.color}"></i>${proj.name}</span></div>
          </div>`;
        }).join('') : '<p class="im-empty" style="padding:16px 8px;text-align:center">表示する通知はありません</p>'}
      </div>`;
    syncSegThumbG(body.querySelector('.np-scope-seg'));
    syncSegThumbG(body.querySelector('.np-tab-seg'));
  }

  function setNotifPane(open) {
    if (window.parent?.MockHub?.inbox) { window.parent.MockHub.inbox.setView({collapsed:!open}); return; }
    const p = document.getElementById('npane');
    if (!p) return;
    p.classList.toggle('collapsed', !open);
    document.body.classList.toggle('np-collapsed', !open);
    const t = document.getElementById('npCollapse');
    if (!t) return;
    t.setAttribute('aria-expanded', open);
    t.setAttribute('aria-label', open ? 'コメントペインを折り畳む' : 'コメントペインを展開する');
    t.title = t.getAttribute('aria-label');
    layout(); render();
  }
  document.getElementById('npCollapse')?.addEventListener('click', () => setNotifPane(document.getElementById('npane')?.classList.contains('collapsed')));
  document.getElementById('npBody')?.addEventListener('click', e => {
    if (window.parent?.MockHub?.inbox) return;
    const sc = e.target.closest('[data-np-scope]');
    if (sc) { npScope = sc.dataset.npScope; return renderNotifPane(); }
    const tb = e.target.closest('[data-np-tab]');
    if (tb) { npTab = tb.dataset.npTab; return renderNotifPane(); }
    const card = e.target.closest('[data-np-open]');
    if (card) {
      const item = NOTIFS.find(x => x.id === card.dataset.npOpen);
      if (item) {
        if (item.unread) { item.unread = false; renderNotifPane(); }
        openIssue(item.issueId);
      }
    }
  });
  renderNotifPane();

  window.addEventListener('message', e => {
    const req=e.data && e.data.ngOpenIssueModal;
    if(!req?.id)return;
    document.documentElement.classList.add('modal-only');
    document.body.classList.add('modal-only');
    if(window.MockGantt)window.MockGantt.openIssue(Number(req.id),true);
  });

