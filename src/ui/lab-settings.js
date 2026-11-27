const labGroups = {
  calendar:'カレンダー', gantt:'ガント', cards:'カード', table:'表', controls:'共通操作部品'
};
const labScreens = {home:'ホーム', gantt:'タスク', activity:'活動', inbox:'通知'};
const labScopes = {
  global:'全体', ...Object.fromEntries(Object.entries(labGroups).map(([k,v])=>['group/'+k,k==='controls'?v:v+'共通'])),
  'part/timed':'時間枠カード', 'part/today':'今日やる', 'part/week':'今週やる',
  'part/unassigned':'未了担当タスク', 'part/category':'活動カテゴリ', 'part/bar':'ガントバー',
  ...Object.fromEntries(Object.entries(labScreens).map(([k,v])=>['screen/'+k,v]))
};
const labFields = [];
function labField(tab, key, label, fallback, scope, options) {
  labFields.push({tab,key,label,fallback,scope,...options});
}
function labColors(scope, fields) {
  for (const [key,label,fallback] of fields) labField('display',key,label,fallback,scope,{type:'color'});
}
function labNumber(tab,key,label,fallback,scope,min,max,unit='px',step=1) {
  labField(tab,key,label,fallback,scope,{type:'number',min,max,unit,step});
}
function labChoice(tab,key,label,fallback,scope,choices) {
  labField(tab,key,label,fallback,scope,{type:'choice',choices});
}
labColors('*',[
  ['surface','背景','#eef1f6'],['ink','基本文字','#182233'],['muted','補助文字','#526176'],
  ['grid-line','罫線','#cbd2df'],['accent','アクセント','#246fc4'],['status','選択','#246fc4'],
  ['hover','ホバー','#eaf2fd'],['focus','フォーカス','#246fc4'],['warning','警告・期限超過','#b42318'],
  ['error','エラー','#a22029'],['done','完了','#22734b'],['pending','承認待ち','#845600'],
  ['returned','差し戻し','#9c2954'],['record','本登録','#275582'],['draft','ドラフト','#825415'],
  ['history','履歴','#5e5688'],['department','所属','#476179'],['category','活動カテゴリ','#405a76']
]);
labColors('cards calendar gantt table',[['planned','予定','#ffffff'],['actual','実績','#ffffff']]);
for (const [key,label,min,max] of [['font-scale','文字サイズ',85,125],['spacing-scale','要素の余白',70,130],['radius-scale','角丸',0,150],['border-scale','枠線の強さ',25,200],['icon-scale','アイコン',75,150]]) {
  labNumber('display',key,label,100,'*',min,max,'%');
}
labNumber('display','weight','文字の太さ',400,'*',300,700,'',100);
labNumber('display','leading','行間',150,'*',100,200,'%');
labNumber('display','shadow','影の濃さ',20,'cards controls',0,50,'%');
labNumber('display','card-width','カード幅',220,'cards',120,360);
labNumber('display','card-padding','カードの内側余白',6,'cards',2,18);
labNumber('display','cell-padding','表セルの横余白',8,'table gantt',2,22);
labNumber('display','pane-padding','ペインの余白',10,'controls',2,22);
const showChoice = {always:'常時',interaction:'操作・フォーカス時',detail:'詳細表示',off:'非表示'};
for (const [key,label] of [['card-time','カード時刻'],['card-status','ステータス'],['card-project','プロジェクト名'],['card-parent','関連アイコン']]) {
  labChoice('display',key,label,'always','cards',showChoice);
}
labChoice('display','card-wrap','カード件名','default','cards',{default:'既定',wrap:'折り返す',clip:'1行で省略'});
labNumber('operation','motion','アニメーション時間',100,'*',0,250,'%');
labNumber('operation','drop-motion','着地の時間',180,'calendar',0,500,'ms');
labNumber('operation','pane-motion','ペインの時間',160,'controls',0,500,'ms');
labChoice('operation','easing','加減速','ease','*',{ease:'標準',linear:'一定', 'ease-in-out':'前後を緩やかに','ease-out':'終わりを緩やかに'});
labChoice('operation','fade','着地をフェード','on','calendar',{on:'あり',off:'なし'});
labNumber('operation','tip-enter','ツールチップの出現',0,'calendar',0,1200,'ms');
labNumber('operation','tip-exit','ツールチップの消失',0,'calendar',0,1200,'ms');
labNumber('operation','pointer-threshold','マウスのドラッグ開始距離',4,'calendar',0,20);
labNumber('operation','touch-threshold','タッチのドラッグ開始距離',6,'calendar',0,30);
labNumber('operation','touch-hold','タッチ長押し',0,'calendar',0,750,'ms',10);
labChoice('operation','ghost','追従カード','on','calendar',{on:'表示',off:'隠す'});
labNumber('operation','ghost-offset','追従カードの右オフセット',10,'calendar',0,36);
labChoice('operation','drop-preview','着地プレビュー','on','calendar',{on:'表示',off:'隠す'});
labChoice('operation','drop-feedback','着地・キャンセル表示','default','calendar',{default:'既定',notice:'通知を表示'});
labChoice('operation','auto-scroll','端で自動スクロール','default','calendar',{default:'既定',on:'有効',off:'無効'});
labNumber('operation','drop-edge','ドロップ判定の余裕',0,'calendar',0,20);
labChoice('operation','snap-mode','ドラッグ中の追従','default','calendar',{default:'既定',snap:'完全スナップ',magnetic:'磁気抵抗',follow:'ポインター追従'});
labChoice('operation','grid','時間の表示罫線','30','calendar',{'0':'なし','15':'15分','30':'30分','60':'60分'});
labChoice('operation','snap','操作刻み（業務仕様の候補）','15','calendar',{'5':'5分','15':'15分','30':'30分'});
labNumber('operation','hour-height','時間軸の高さ',56,'calendar',32,100);
labChoice('operation','minor-grid','補助罫線','on','calendar',{on:'表示',off:'非表示'});
labChoice('operation','time-label','時間軸のラベル','on','calendar',{on:'表示',off:'非表示'});
labChoice('operation','now-line','現在時刻線','on','calendar',{on:'表示',off:'非表示'});
labChoice('operation','overlap','重なったカード','default','calendar',{default:'既定',stack:'重ねて表示'});
labNumber('operation','resize-edge','リサイズ判定幅',7,'calendar',4,18);
labNumber('operation','row-height','ガントの行高',36,'gantt',25,64);
labNumber('operation','indent','親子のインデント',16,'gantt',0,36);
labNumber('operation','bar-height','ガントバーの高さ',20,'gantt',8,32);
labNumber('operation','bar-radius','ガントバーの角丸',0,'gantt',0,16);
labChoice('operation','gantt-title','ガントバーの件名','default','gantt',{default:'既定',inside:'バー上',off:'非表示'});
for (const [key,label] of [['progress','進捗'],['dependencies','依存線'],['today-line','今日線'],['holidays','休日表示'],['row-move','行移動ハンドル'],['fixed-border','固定列の境界'],['scrollbar','スクロール操作部']]) {
  labChoice('operation',key,label,'on','gantt',{on:'表示',off:'非表示'});
}
const labThemes = {
  'fluent-teams':labFluentColors,
  current:{}, muted:{surface:'#f2f2f0','grid-line':'#c2c7cb',accent:'#526d82',status:'#526d82',planned:'#e8edf1',actual:'#e8efe8'},
  blue:{surface:'#eef3fa',ink:'#162640',muted:'#435c77',accent:'#285995',status:'#285995',planned:'#dfeeff',actual:'#edf1f8'},
  accessible:{ink:'#172132',accent:'#005a91',status:'#005a91',warning:'#a94400',done:'#006453',pending:'#684700',returned:'#882467',planned:'#e1effe',actual:'#fff0ce'}
};
const labFilters = {none:'通常',low:'低彩度・色相限定',gray:'グレースケール',protan:'1型',deutan:'2型',tritan:'3型',contrast:'低コントラスト',blur:'ぼかし',still:'アニメーション無効'};
const labDecisions = ['実験中','採用候補','採用決定','不採用','保留'];
const labScenarios = {normal:'通常の作業',dense:'予定密集',urgent:'突発業務',approval:'承認待ち・期限超過',manager:'管理者',multiple:'兼務',newcomer:'新入社員',yearend:'年度末',empty:'空のプロジェクト',history:'計画変更履歴'};
const labDevices = {real:'実際のウィンドウ',desktop:'PC（1440px）',laptop:'ノートPC（1280px）',landscape:'iPad横（1024px）',portrait:'iPad縦（768px）',narrow:'狭い画面（390px）'};
const labStorageKey = 'new-gantt-mockup-design-lab-v2';
const labVersion = 2;
const labBlank = () => ({theme:'current',filter:'none',scopes:{}});
const labDefault = () => ({...labBlank(),theme:'fluent-teams'});
const labOwn = (object, key) => Object.hasOwn(object ?? {}, key);
const labText = (value, limit=1000) => typeof value === 'string' ? value.trim().slice(0,limit) : '';

function labFieldApplies(field, group) {
  return !group || field.scope === '*' || field.scope.split(' ').includes(group);
}
function labScopeGroup(scope) {
  const [type,name] = scope.split('/');
  if (type === 'group') return name;
  if (type === 'part') return name === 'bar' ? 'gantt' : 'cards';
  return null;
}
function labNormalizeValue(field, value) {
  if (field.type === 'color') return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : undefined;
  if (field.type === 'choice') return typeof value === 'string' && labOwn(field.choices,value) ? value : undefined;
  if (typeof value === 'number' && Number.isFinite(value)) return Math.min(field.max, Math.max(field.min,value));
}
function labNormalize(input) {
  const value = labBlank();
  if (!input || typeof input !== 'object') return value;
  if (labOwn(labThemes,input.theme)) value.theme = input.theme;
  if (labOwn(labFilters,input.filter)) value.filter = input.filter;
  for (const scope of Object.keys(labScopes)) {
    const entries = input.scopes?.[scope];
    if (!entries || typeof entries !== 'object') continue;
    const values = {};
    for (const field of labFields) {
      if (!labFieldApplies(field,labScopeGroup(scope))) continue;
      const normalized = labNormalizeValue(field,entries[field.key]);
      if (normalized !== undefined) values[field.key] = normalized;
    }
    if (Object.keys(values).length) value.scopes[scope] = values;
  }
  return value;
}
function labResolve(config, field, {group,part,screen}={}, omit) {
  let match = {value:labThemes[config.theme][field.key] ?? field.fallback, source:labOwn(labThemes[config.theme],field.key) ? '配色プリセット' : '初期値'};
  for (const scope of ['global',group && 'group/'+group,part && 'part/'+part,screen && 'screen/'+screen]) {
    if (!scope || scope === omit || !labOwn(config.scopes[scope],field.key)) continue;
    match = {value:config.scopes[scope][field.key],source:labScopes[scope]};
  }
  return match;
}
function labContext(scope, screen) {
  const [type,name] = scope.split('/');
  return {group:labScopeGroup(scope) || (type==='screen' ? {home:'calendar',gantt:'gantt',activity:'table',inbox:'table'}[screen] : undefined),part:type==='part'?name:undefined,screen:type==='screen'?name:undefined};
}
function labProfile(input) {
  const name = labText(input?.name,80);
  if (!name) return null;
  return {id:labText(input.id,80)||crypto.randomUUID(),name,config:labNormalize(input.config),
    decision:labDecisions.includes(input.decision)?input.decision:labDecisions[0],
    reason:labText(input.reason), conditions:labText(input.conditions), review:labText(input.review),
    date:labText(input.date,40)};
}
function labLoad(storage) {
  let input;
  try { input = JSON.parse(storage.getItem(labStorageKey)); } catch {}
  if (input?.version === labVersion) {
    const profiles = Array.isArray(input.profiles) ? input.profiles.slice(0,60).map(labProfile).filter(Boolean) : [];
    return {version:labVersion,config:labNormalize(input.config),profiles,
      active:profiles.some(p=>p.id===input.active)?input.active:'',
      history:Array.isArray(input.history)?input.history.slice(0,40).map(x=>labText(x,160)):[]};
  }
  let legacy;
  try { legacy = JSON.parse(storage.getItem('new-gantt-mockup-appearance-v1')); } catch {}
  const isFresh = !input && !legacy;
  const config = isFresh ? labDefault() : labNormalize({scopes:{global:legacy}});
  const profiles = isFresh ? [labProfile({
    id:'fluent-teams-candidate',name:'Fluent 2 / Teams',config,
    decision:'採用候補',reason:'公式Teamsライトテーマを適用したモック評価用の候補'
  })] : [];
  return {version:labVersion,config,profiles,active:'',history:[]};
}
function labChanges(before,after) {
  const changes=[];
  for (const key of ['theme','filter']) if (before[key]!==after[key]) {
    changes.push({type:'display',scope:labScopes.global,key,label:key==='theme'?'配色':'評価条件',before:before[key],after:after[key]});
  }
  if (before.theme!==after.theme) {
    for (const field of labFields) {
      if (before.scopes.global?.[field.key]!==after.scopes.global?.[field.key]) continue;
      const a=labResolve(before,field).value, b=labResolve(after,field).value;
      if (a!==b) changes.push({type:field.tab,scope:labScopes.global,key:field.key,label:field.label,
        before:a,after:b,inheritance:'配色プリセット'});
    }
  }
  for (const [scope,scopeLabel] of Object.entries(labScopes)) {
    for (const field of labFields) {
      const a=before.scopes[scope]?.[field.key], b=after.scopes[scope]?.[field.key];
      if (a===b) continue;
      const context=labContext(scope,scope.split('/')[1]);
      changes.push({type:field.key==='snap'?'business':field.tab,scope:scopeLabel,key:field.key,label:field.label,
        before:a??labResolve(before,field,context).value,after:b??labResolve(after,field,context).value,
        inheritance:b===undefined?'上書き解除':a===undefined?'上書きを追加':'上書きを変更'});
    }
  }
  return changes;
}
