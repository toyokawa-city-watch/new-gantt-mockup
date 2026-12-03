const CABLE_SEED_VERSION = '2026-12-02_1';

function restoreMockSeed(raw) {
  try {
    const state = JSON.parse(raw);
    return state?.schema === 'municipal240-v1' && state.seedVersion === CABLE_SEED_VERSION &&
      Array.isArray(state.rows) ? state : null;
  } catch {
    return null;
  }
}

window.MOCK_SEED = (() => {
  const today = '2027-11-16';
  const fiscalYear = 2027;
  const departments = [
    ['システムG','#246fc4',['山田 太郎','佐藤 花子','鈴木 一郎','岡田 航','星野 真琴','森川 紬']],
    ['設備部','#32765c',['高橋 健一','伊藤 美咲','滝沢 陸','藤崎 遼','成瀬 結衣','真壁 健','小宮 晴人','浜崎 瞳','西浦 岳','霧島 凛','三枝 湊','沖田 礼奈']],
    ['営業部','#9b6629',['榊原 美穂','桐谷 直也','高森 舞','柏木 海斗','大崎 奈央','神谷 蓮','結城 琴音','沢渡 勝']],
    ['顧客サービス部','#765bbb',['朝倉 麻衣','桜庭 玲','奥村 杏','雪村 奏','深町 仁','並木 咲','江波 奈津','志賀 碧','相原 悠人','安西 風香','木崎 葵']],
    ['放送制作部','#a64e70',['黒瀬 結','南雲 洋介','久城 渚','風間 恵','宮原 澪','松浦 哲','横瀬 梓']],
    ['経営企画部','#34748b',['篠宮 由紀','渡辺 彩','北見 梨花','小野寺 圭','井川 透','柳瀬 紗季']],
  ];
  const people = departments.flatMap(([dept,color,names]) => names.map((name,index) => ({
    name,dept,color,manager:index===0,managedDepts:index===0?[dept]:[],
    directoryRead:name==='渡辺 彩',
    role:name==='渡辺 彩'?'閲覧オブザーバ':index===0?'部署管理者':'担当者',
  })));
  const projects = departments.map(([name,color,members],index) => ({
    id:101+index,name,color,dept:name,members,managers:[members[0]],parent:null,organizingFolder:true,
  }));
  const versions = [], rows = [], relations = [], blockRelations = [], entries = [], journals = {};
  const project = (id, name, department, fields={}) => {
    const [dept,color,staff] = departments[department];
    const members=[...new Set([...staff.filter(name=>name!=='渡辺 彩'),...(fields.members??[])])];
    const managers=[staff[0]];
    const record = {
      id,name,dept,color,parent:101+department,public:fields.public??true,caseKind:fields.caseKind,
      members,managers,memberRecords:members.map(name=>({name,type:'employee',
        role:name===managers[0]?'manager':'contributor',memo:''})),
    };
    projects.push(record);
    return record;
  };
  const unit = (id,p,name,due) => {
    const record={id,p,name,due,closed:false,owner:projects.find(project=>project.id===p).managers[0]};
    versions.push(record);
    return record;
  };
  const task = (id, p, v, subject, status, who, s, d, options={}) => {
    const owner=projects.find(project=>project.id===p).managers[0];
    const record={id,p,v,subject,status,who,s,d,est:options.est??4,parent:options.parent??null,
      done:status==='完了'?100:status==='承認待ち'?100:status==='新規'?0:50,
      tracker:options.tracker??'施工・検査',category:options.category??'回線・放送設備',priority:'通常',
      desc:options.desc??'',requester:options.requester??owner,
      created_on:(s||today)+'T09:00:00+09:00',status_updated_on:(d&&d<today?d:today)+'T09:00:00+09:00'};
    rows.push(record);
    return record;
  };
  const work = (kind,date,user,p,id,s,e,cat,t,extra={}) => {
    entries.push({uid:'cable-work-'+(entries.length+1),kind,date,user,p,id,s,e,cat,t,
      scopeType:'project',scopeId:String(p),...extra});
  };
  const monthAt = index => (fiscalYear+Math.floor((index+3)/12))+'-'+String((index+3)%12+1).padStart(2,'0');
  const review = (id,uid,action,by,text) => {(journals[id]??=[]).push({uid,action,by,text,
    at:'2027-11-16T09:00:00+09:00',private:false});};

  const systemCases = [
    '基幹システム刷新','P1 顧客管理システム','加入者マイページ・電子請求書','光回線開通・機器登録の自動化',
    '障害監視と加入者通知の連携','着信と契約履歴の連携','STB貸出・交換・回収管理',
    '番組表と契約判定の改修','口座振替取込・未収金消込','加入・解約・工事ダッシュボード',
  ];
  const systemIds = [1,8,20,21,22,23,24,25,26,27];
  for (const [index,name] of systemCases.entries()) {
    const p=systemIds[index];
    project(p,name,0,{caseKind:'system',public:index!==4,members:['伊藤 美咲','朝倉 麻衣','篠宮 由紀']});
    unit(1000+p,p,index===1?'V1 顧客管理システム刷新':name+' 実施工程',monthAt(Math.min(index+2,11))+'-25');
    const stages=['要件整理','実施決裁','開発・結合試験','切替・検収'];
    for (const [step,stage] of stages.entries()) {
      const start=monthAt(Math.min(index+step,11));
      const d=start+'-24';
      const completed=d<today;
      const holder=departments[0][2][(index+step)%departments[0][2].length];
      const id=7200+index*10+step;
      task(id,p,1000+p,name+'｜'+stage,completed?'完了':step===2?'進行中':'新規',holder,
        start+'-07',d,{tracker:step===1?'予算・決算':'システム対応',category:'システム改修'});
      if(step)blockRelations.push({type:'blocks',from:id-1,to:id});
    }
  }

  const businessCases = [
    [5,1,'光伝送設備更新',2],[28,1,'光幹線5区間更新',3],[29,2,'東浜18棟の光切替',5],[30,1,'放送設備の非常用電源',4],
    [31,3,'旧型STBの計画交換',6],[32,1,'災害対策資材の調達',1],[33,4,'高校野球の地域中継',3],
    [34,4,'夏祭り中継と配信',4],[35,2,'春の転居・加入促進',0],[36,2,'法人光回線の開通',7],
    [37,3,'窓口の繁忙期増員',10],[38,4,'秋のチャンネル改編',6],[39,1,'停電時の配電経路見直し',5],
    [40,5,'翌年度の施工枠確保',11],[41,5,'複数拠点の外注検収',8],[42,0,'クラウド基盤移行施策',3],
  ];
  for (const [index,[p,department,name,month]] of businessCases.entries()) {
    project(p,name,department,{caseKind:'business',members:['山田 太郎','佐藤 花子','伊藤 美咲','朝倉 麻衣','篠宮 由紀']});
    const period=monthAt(month);
    unit(1000+p,p,name+'｜実施',period+'-26');
    if(p!==29) {
      task(7400+index,p,1000+p,name+'｜実施・報告',period+'-26'<today?'完了':'進行中',
        departments[department][2][index%departments[department][2].length],period+'-06',period+'-26');
    }
  }
  const roles = [
    [7001,'営業｜管理組合の合意取得','完了','榊原 美穂','2027-09-08','2027-09-28','予定どおり切り替える12棟の合意を取得'],
    [7002,'設備｜棟別配線調査と再訪問','差し戻し','伊藤 美咲','2027-10-11','2027-11-12','機器室に入れなかった4棟は再訪問が必要'],
    [7003,'顧客サービス｜入居者別の工事予約','進行中','朝倉 麻衣','2027-11-01','2027-11-24','予約を確定した12棟は11月施工。残り2棟は12月枠'],
    [7004,'システムG｜開通連携の検収','承認待ち','佐藤 花子','2027-11-08','2027-11-16','棟番号と機器番号の連携を検収'],
    [7005,'経営企画｜外注工事の検収','新規','篠宮 由紀','2027-12-06','2027-12-20','再訪問分を別明細で検収する'],
    [7006,'設備｜部材到着後の残棟切替','新規',null,'2028-03-24','2028-04-14','光分岐部材の納期により翌年度へ繰越'],
  ];
  for(const [id,name,status,who,s,d,desc] of roles) {
    task(id,29,1029,'東浜18棟の光切替 · '+name,status,who,s,d,{desc,requester:'山田 太郎'});
    if(id>7001)blockRelations.push({type:'blocks',from:id-1,to:id});
  }
  const procurements=[
    ['外注工事の決裁','完了','2027-10-25','2027-10-29'],
    ['切替工事を発注','完了','2027-11-01','2027-11-05'],
    ['外注工事の執行・検収','進行中','2027-11-08','2027-11-24'],
    ['請求書を照合','新規','2027-11-25','2027-11-30'],
    ['支払手続きを登録','新規','2027-12-01','2027-12-10'],
  ];
  for(const [index,[label,status,s,d]] of procurements.entries()){
    const id=7060+index;
    task(id,41,1041,label,status,'篠宮 由紀',s,d,{tracker:index===2?'施工・検査':'発注・契約'});
    if(index)blockRelations.push({type:'blocks',from:id-1,to:id});
  }
  project(43,'機器監視の非公開対策',0,{public:false});
  unit(1043,43,'監視方式調査','2027-12-03');
  task(7050,43,1043,'非公開 · 監視装置の切替調査','進行中','鈴木 一郎','2027-11-10','2027-12-03');
  work('act','2027-11-15','鈴木 一郎',43,7050,780,840,'システム入力','監視装置の設定比較');
  work('act',today,'伊藤 美咲',22,7242,785,845,'障害監視','非公開の通知配信ルールを照合');

  const routineNames=[
    ['監視アラートの一次対応','加入・解約集計'],
    ['共架・伝送設備の点検','宅内工事の委託手配'],
    ['集合住宅と法人回線の案件確認','加入促進の実績集計'],
    ['契約・請求照会の受付','訪問工事の日程調整'],
    ['番組供給と編成の確認','取材と機材の手配'],
    ['調達と外注検収の照合','月次予算と会計の照合'],
  ];
  for (const [deptIndex,department] of departments.entries()) {
    for (let index=0;index<12;index++) {
      const month=monthAt(index);
      const p=deptIndex===0&&index===7?4:200+deptIndex*12+index;
      project(p,Number(month.slice(0,4))+'年'+Number(month.slice(5))+'月（定例）',deptIndex);
      unit(2000+p,p,department[0]+' '+month+' 定例業務',month+'-25');
      for(const [step,label] of routineNames[deptIndex].entries()) {
        const id=8000+deptIndex*100+index*2+step;
        const holder=department[2][(index+step+1)%department[2].length];
        const closed=month<'2027-11';
        task(id,p,2000+p,label,closed?'完了':index===7?'進行中':'新規',holder,month+'-08',month+'-25',{
          category:department[0]+'定例',tracker:'定例業務',
        });
        work(closed?'act':'plan',month+'-12',holder,p,id,540+step*65,600+step*65,'定例確認',label);
      }
    }
  }

  task(7101,1,1001,'基幹更新のリリース案内を整理','進行中','山田 太郎','2027-11-10','2027-11-15');
  task(7102,1,1001,'開通連携の検収項目を調整','進行中','山田 太郎','2027-11-15',today);
  task(7103,1,1001,'切替後の稼働確認を報告','新規','山田 太郎','2027-11-18','2027-11-19');
  task(7104,1,1001,'設定手順を更新','差し戻し','山田 太郎','2027-11-11','2027-11-16');
  task(7105,1,1001,'保守向けの手順を検収','承認待ち','佐藤 花子','2027-11-08','2027-11-16');
  relations.push([7101,7102],[7102,7103]);
  work('act','2027-11-15','榊原 美穂',29,7001,510,570,'訪問営業','管理組合の合意を文書で確認');
  work('act','2027-11-15','伊藤 美咲',29,7002,570,660,'宅内工事','設備室の再訪問対象を選別');
  work('plan',today,'朝倉 麻衣',29,7003,630,690,'工事受付','12棟分の入居者別予約を確定');
  work('plan','2027-12-07','篠宮 由紀',29,7005,540,600,'外注検収','再訪問の請求を確認');
  work('act',today,'山田 太郎',1,7101,510,570,'資料作成','リリース案内を確認');
  work('plan',today,'山田 太郎',1,7102,750,810,'システム入力','開通チェックリストを更新');
  work('plan',today,'山田 太郎',29,7004,900,945,'打合せ・会議','Outlook · 開通連携確認',{outlook:true,source:'outlook'});
  work('plan',today,'山田 太郎',1,7103,660,690,'打合せ・会議','Outlook · 保守引継ぎ',{outlook:true,source:'outlook',uid:'cable-outlook-done'});
  work('act',today,'山田 太郎',1,7103,660,690,'打合せ・会議','保守引継ぎ',{sourceUid:'cable-outlook-done'});
  const routineWork=(date,user,s,e,cat)=>work('act',date,user,null,null,s,e,cat,cat,
    {scopeType:'group',scopeId:'システムG'});
  routineWork(today,'山田 太郎',585,645,'システム入力');
  routineWork(today,'岡田 航',510,730,'電話・来客応対');
  routineWork(today,'岡田 航',780,900,'質問回答・照会');
  work('act',today,'岡田 航',1,7101,915,960,'資料作成','切替時のお知らせを確認');
  work('act',today,'佐藤 花子',29,7004,510,730,'システム入力','開通連携の結合試験');
  work('act',today,'佐藤 花子',29,7004,780,1035,'システム入力','回線とSTBの登録を照合');
  review(7004,'cable-review-cutover','復命','佐藤 花子','東浜18棟の光切替の開通連携を確認してください');
  review(7105,'cable-review-runbook','復命','佐藤 花子','保守向けの手順を検収してください');
  review(7104,'cable-return','差し戻し','朝倉 麻衣','窓口からの問い合わせ先を追記してください');
  review(7003,'cable-shared','進捗共有','朝倉 麻衣','12棟分の予約を確定。2棟は12月に調整中です');

  return {seedVersion:CABLE_SEED_VERSION,today,fiscalYear,company:'凪浜ケーブルネット',
    serviceArea:{municipalities:['凪浜市','朝凪町','潮路町'],households:30000,subscribers:12000},
    projects,versions,people,rows,relations,blockRelations,entries,journals,
    issueWatchers:{7003:['山田 太郎','伊藤 美咲'],7004:['山田 太郎','朝倉 麻衣']},
    issueTodos:{7102:[{id:'cable-check-1',who:'山田 太郎',status:'進行中',d:today,memo:'機器番号を確認'}]},
    todo:{'山田 太郎':{today:[7102],week:[7101,7103],fav:[7004]},'佐藤 花子':{today:[7004],week:[7105],fav:[]}},
  };
})();
