function mountAppearance(panel, opener, surface, storage) {
  const saved = labLoad(storage);
  const adapter = labMountSurface(surface);
  const hub = window.MockHub;
  const tabs={display:'表示',operation:'操作',scenario:'シナリオ',compare:'比較・出力'};
  const themes={current:'現行（旧UI）','fluent-teams':'Fluent 2 / Teams',muted:'既存の低彩度',blue:'青系・無彩色',accessible:'色覚の多様性に配慮'};
  const inputs={real:'実際の入力',mouse:'マウス',touch:'タッチ'};
  const baseline='7592fbf995ea1765e2f12cd31856661cbc83d19a';
  let release='';
  const by = selector => panel.querySelector(selector);
  let activeTab='display', scope='global', compareA='', compareB='', device='real', input='real';
  let status='', readError=false, inputTimer;
  const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const options = (items,selected) => Object.entries(items).map(([value,label])=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`).join('');
  const select = (id,label,items,selected) => `<label>${label} <select data-lab-control="${id}">${options(items,selected)}</select></label>`;
  const button = (action,label,disabled=false) => `<button type="button" class="hbtn" data-lab-action="${action}" ${disabled?'disabled':''}>${label}</button>`;
  const getProfile = id => saved.profiles.find(p=>p.id===id);
  const current = () => getProfile(saved.active);
  const isDirty = () => labChanges(current()?.config??(saved.config.theme==='fluent-teams'?labDefault():labBlank()),saved.config).length>0;

  function persist(message) {
    if (message) {
      saved.history.unshift(new Date().toLocaleString('ja-JP')+' '+message);
      saved.history.splice(40);
    }
    try { storage.setItem(labStorageKey,JSON.stringify(saved)); readError=false; }
    catch { readError=true; }
    report(message??'');
  }
  function report(message) {
    status=message;
    by('[data-lab-status]').textContent=readError?'この画面で保持しています。ブラウザに保存できません。':status;
  }
  function apply() { adapter.apply(saved.config,device,input); }
  function setConfig(config,message) {
    saved.config=labNormalize(config);
    apply();
    persist(message);
  }
  function patch(key,value) {
    const next=structuredClone(saved.config);
    const values=next.scopes[scope]??={};
    if(value===undefined) delete values[key];
    else values[key]=value;
    setConfig(next);
  }
  function displayValue(field,value) { return field.choices?.[value]??String(value)+(field.unit||''); }
  function showFieldStatus() {
    const context=labContext(scope,scope.split('/')[1]);
    for(const row of fields.querySelectorAll('[data-lab-field]')) {
      const field=labFields.find(f=>f.key===row.dataset.labField);
      const local=labOwn(saved.config.scopes[scope],field.key);
      const effective=labResolve(saved.config,field,context);
      const inherited=labResolve(saved.config,field,context,scope);
      row.querySelector('small').textContent=`有効 ${displayValue(field,effective.value)}（${effective.source}） · 継承 ${displayValue(field,inherited.value)}（${inherited.source}） · 初期 ${displayValue(field,field.fallback)}`;
      row.querySelector('button').disabled=!local;
    }
  }
  function renderFields() {
    const query=by('[data-lab-search]').value.trim().toLowerCase();
    const context=labContext(scope,scope.split('/')[1]);
    fields.innerHTML=labFields.filter(field=>field.tab===activeTab && labFieldApplies(field,labScopeGroup(scope)) && (!query || (field.label+' '+field.key).toLowerCase().includes(query))).map(field=>{
      const {value}=labResolve(saved.config,field,context);
      const attrs=`id="lab-${field.key}" data-appearance-key="${field.key}"`;
      const control=field.type==='choice'?`<select ${attrs}>${options(field.choices,value)}</select>`:`<input ${attrs} type="${field.type}" value="${value}" ${field.type==='number'?`min="${field.min}" max="${field.max}" step="${field.step}"`:''}>`;
      return `<div class="lab-field" data-lab-field="${field.key}"><label for="lab-${field.key}">${field.label}</label>${control}${button('unset','解除')}<small></small></div>`;
    }).join('') || '<p>該当する項目がありません。</p>';
    showFieldStatus();
    by('[data-lab-control="scope"]').value=scope;
    by('[data-lab-control="theme"]').value=saved.config.theme;
    by('[data-lab-control="filter"]').value=saved.config.filter;
  }
  function scenarioMarkup() {
    const state=hub.state;
    return `<p class="lab-detail">シナリオは一時作業です。通常に戻ると、元のデータと取り消し履歴に戻ります。</p>
      ${select('scenario','シナリオ',hub.getDesignScenario()==='date'?{...labScenarios,date:'通常データ（基準日を変更中）'}:labScenarios,hub.getDesignScenario())}
      ${select('actor','操作する人',Object.fromEntries(state.people.map(p=>[p.name,p.name+' · '+p.dept])),state.actor)}
      <label>基準日 <input type="date" data-lab-control="date" value="${esc(state.today)}" min="2026-04-01" max="2027-09-30"></label>
      ${select('device','疑似画面幅',labDevices,device)}
      ${select('input','検証する入力',inputs,input)}
      <p class="lab-detail">ウィンドウ内で幅を制限します。実端末の描画と入力方式の確認は個別に記録してください。</p>`;
  }
  function compareMarkup() {
    const profile=current(), before=getProfile(compareA)?.config??labBlank(), after=getProfile(compareB)?.config??workingB?.config??saved.config;
    const changes=labChanges(before,after);
    const profileOptions=Object.fromEntries(saved.profiles.map(p=>[p.id,p.name]));
    return `<p class="lab-detail">比較基準 ${baseline.slice(0,7)} · 配信 <span data-lab-release>${release?release.slice(0,7):'開発プレビュー'}</span> · プリセット ${esc(profile?.name??'作業中')} · ${isDirty()?'未保存の変更あり':'保存済みの内容'}</p>
      <div class="lab-line">${select('profile','プリセット',{'':'作業中',...profileOptions},saved.active)}${button('restore','復元',!profile)}</div>
      <label>プリセット名 <input data-lab-name maxlength="80" value="${esc(profile?.name??'')}"></label>
      <div class="lab-line">${button('save','名前を付けて保存')}${button('update','上書き保存',!profile)}${button('duplicate','複製',!profile)}</div>
      <div class="lab-line">${select('a','A',{'':themes.current,...profileOptions},compareA)}${button('show-a','Aを表示')}</div>
      <div class="lab-line">${select('b','B',{'':'現在の設定',...profileOptions},compareB)}${button('show-b','Bを表示')}</div>
      <details open><summary>差分 ${changes.length}件</summary><ul class="lab-diff">${changes.map(d=>`<li>${esc(d.scope)} / ${esc(d.label)}　${esc(d.before)} → ${esc(d.after)}</li>`).join('')}</ul></details>
      ${select('decision','採否',Object.fromEntries(labDecisions.map(d=>[d,d])),profile?.decision)}
      ${[['reason','理由'],['conditions','確認条件と操作結果'],['review','未決事項']].map(([key,label])=>`<label class="lab-form-label">${label}<textarea data-lab-note="${key}" maxlength="1000">${esc(profile?.[key])}</textarea></label>`).join('')}
      ${button('decision','採用判断を記録',!profile)}
      <div class="lab-line">${button('json','JSON出力')}${button('markdown','Markdown出力')}${button('import','JSONを読み込む')}<input hidden type="file" accept="application/json,.json" data-lab-import></div>
      <details><summary>調整履歴</summary><ul class="lab-diff">${saved.history.map(entry=>'<li>'+esc(entry)+'</li>').join('')}</ul></details>`;
  }
  function render() {
    for (const tab of panel.querySelectorAll('[data-lab-tab]')) tab.setAttribute('aria-selected',String(tab.dataset.labTab===activeTab));
    const editing=activeTab==='display'||activeTab==='operation';
    by('[data-lab-section="settings"]').hidden=!editing;
    by('[data-lab-theme]').hidden=activeTab!=='display';
    by('[data-lab-section="scenario"]').hidden=activeTab!=='scenario';
    by('[data-lab-section="compare"]').hidden=activeTab!=='compare';
    if(editing) renderFields();
    if(activeTab==='scenario') by('[data-lab-section="scenario"]').innerHTML=scenarioMarkup();
    if(activeTab==='compare') by('[data-lab-section="compare"]').innerHTML=compareMarkup();
  }
  function saveProfile(overwrite=false,duplicate=false) {
    const prior=current();
    const name=duplicate?prior?.name+' のコピー':labText(by('[data-lab-name]').value,80);
    if (!name) return report('プリセット名を入力してください。');
    if (!overwrite && saved.profiles.length>=60) return report('保存できるプリセットは60件です。');
    const profile=labProfile({...overwrite&&prior,id:overwrite?prior?.id:undefined,name,config:saved.config,date:new Date().toISOString()});
    if(overwrite&&prior) saved.profiles.splice(saved.profiles.indexOf(prior),1,profile);
    else saved.profiles.push(profile);
    saved.active=profile.id;compareB=profile.id;
    persist(name+' を保存');
    render();
  }
  let workingB=null;
  function compare(side) {
    if(side==='a' && !workingB) workingB={config:structuredClone(saved.config),active:saved.active};
    const id=side==='a'?compareA:compareB, profile=getProfile(id);
    saved.active=profile?.id??(side==='b'?workingB?.active??'':'');
    setConfig(profile?.config??(side==='a'?labBlank():workingB?.config??saved.config),side.toUpperCase()+' を表示');
    if(side==='b') workingB=null;
    render();
  }
  function exportSpec(format) {
    const profile=current();
    const before=getProfile(compareA)?.config??labBlank();
    const controls={scenario:labScenarios[hub.getDesignScenario()]??'通常データ（基準日を変更中）',actor:hub.state.actor,date:hub.state.today,
      screen:hub.state.activeTab,calendar:window.MockHub.getDesignCalendar?.(),device:labDevices[device],input:inputs[input]};
    const draft={decision:by('[data-lab-control="decision"]').value, ...Object.fromEntries(['reason','conditions','review'].map(key=>[key,labText(by('[data-lab-note="'+key+'"]').value)]))};
    const spec={version:labVersion,baseline,release:release||null,config:saved.config,previous:before,profile:profile?.name??'作業中',profiles:saved.profiles,
      decision:{decision:profile?.decision??labDecisions[0],reason:profile?.reason??'',conditions:profile?.conditions??'',review:profile?.review??''},
      unrecordedDecision:draft,controls,changes:labChanges(before,saved.config)};
    const lines=['# New Gantt UI の引き渡し','',`- 基準コミット \`${baseline}\``,`- 配信コミット ${release||'開発プレビュー'}`,`- 設定 ${spec.profile} / ${isDirty()?'未保存':'保存済み'}`,`- 条件 ${Object.entries(controls).map(([k,v])=>k==='calendar'?Object.values(v??{}).join(' '):v).filter(Boolean).join(' / ')}`,`- 記録済みの採否 ${spec.decision.decision}`,`- 理由 ${spec.decision.reason || '未記録'}`,`- 確認条件と期待結果 ${spec.decision.conditions || '未記録'}`,`- 未決事項 ${spec.decision.review || '未記録'}`];
    if(JSON.stringify(draft)!==JSON.stringify(spec.decision)) lines.push('', '## 入力中の判断', ...Object.entries(draft).map(([key,value])=>'- '+({decision:'採否',reason:'理由',conditions:'確認条件',review:'未決事項'}[key])+' '+(value||'未入力')));
    for(const [type,title] of [['display','表示仕様'],['operation','操作感'],['business','業務仕様の候補']]) {
      lines.push('','## '+title,'',...spec.changes.filter(x=>x.type===type).map(x=>`- ${x.scope} / ${x.label}（\`${x.key}\`） ${x.before} → ${x.after}${x.inheritance?'（'+x.inheritance+'）':''}`));
    }
    lines.push('','## 本体への適用先','',
      '- 稼働日と活動内の担当者カレンダーで時間軸とドラッグの座標計算を共用する。',
      '- ガントの表とタイムラインで行高を共用し、バー・依存線・固定列を調整する。',
      '- タスク・活動カードと共通UIでは、意味別の色、寸法、文字と情報表示を部品単位で適用する。',
      '- 設定の継承と時刻・行位置の計算を流用し、データ取得、権限、保存を本体の接続に差し替える。',
      '- 時間の表示罫線と操作刻みを独立させる。カードの背景は不透明とし、通常はプレースホルダー上端をそろえる。',
      '- この出力の適用先は機能名で記載。本体のファイルと権限の接続は移植時に照合する。');
    const url=URL.createObjectURL(new Blob([format==='json'?JSON.stringify(spec,null,2):lines.join('\n')+'\n'],{type:format==='json'?'application/json':'text/markdown;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='new-gantt-design.'+(format==='json'?'json':'md');link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    report(link.download+' を出力');
  }

  panel.innerHTML=`<header><h2 id="mock-appearance-title">画面設定</h2><div class="lab-line">${button('move','左に移動')}${button('min','最小化')}${button('close','閉じる')}</div></header>
    <nav role="tablist" aria-label="画面設定">${Object.entries(tabs).map(([id,label])=>`<button type="button" class="hbtn" role="tab" id="lab-tab-${id}" data-lab-tab="${id}">${label}</button>`).join('')}</nav>
    <div data-lab-body>
      <section data-lab-section="settings" aria-label="調整項目">
        <div class="lab-line">${select('scope','適用範囲',labScopes,scope)}${button('scope-reset','範囲を解除')}</div>
        <div class="lab-line" data-lab-theme>${select('theme','配色',themes,'current')}${select('filter','評価条件',labFilters,'none')}</div>
        <label>項目検索 <input type="search" data-lab-search></label>
        <div data-appearance-fields></div>
      </section>
      <section data-lab-section="scenario" aria-labelledby="lab-tab-scenario" hidden></section>
      <section data-lab-section="compare" aria-labelledby="lab-tab-compare" hidden></section>
    </div>
    <footer><span class="lab-status" role="status" data-lab-status></span>${button('reset','全体を初期値に戻す')}</footer>`;
  const fields = by('[data-appearance-fields]');
  function open(show) { panel.hidden=!show;opener.setAttribute('aria-expanded',String(show));if(!show)opener.focus(); }
  opener.addEventListener('click', () => open(panel.hidden));
  panel.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();open(false);}});
  const title=by('h2');
  let grab;
  function place(left,top) {
    panel.style.left=Math.max(6,Math.min(window.innerWidth-panel.offsetWidth-6,left))+'px';
    panel.style.top=Math.max(6,Math.min(window.innerHeight-panel.offsetHeight-6,top))+'px';
    panel.style.right='auto';
  }
  title.addEventListener('pointerdown',event=>{
    const rect=panel.getBoundingClientRect();
    grab={x:event.clientX-rect.left,y:event.clientY-rect.top};
    title.setPointerCapture(event.pointerId);
  });
  title.addEventListener('pointermove',event=>{if(grab)place(event.clientX-grab.x,event.clientY-grab.y);});
  title.addEventListener('lostpointercapture',()=>{grab=null;});
  window.addEventListener('resize',()=>{if(panel.style.left&&!panel.hidden){const rect=panel.getBoundingClientRect();place(rect.left,rect.top);}});
  panel.addEventListener('input',event=>{
    if(event.target.matches('[data-lab-search]')) return renderFields();
    const key=event.target.dataset.appearanceKey;
    if(!key || !event.target.validity.valid) return;
    const value=event.target.type==='number'?event.target.valueAsNumber:event.target.value;
    if(value==='' || Number.isNaN(value)) return;
    patch(key,value);
    showFieldStatus();
    clearTimeout(inputTimer);
    inputTimer=setTimeout(()=>persist(labFields.find(f=>f.key===key).label+' を調整'),500);
  });
  panel.addEventListener('change',async event=>{
    const {target}=event, control=target.dataset.labControl, value=target.value;
    if(control==='scope'){scope=value;return renderFields();}
    if(control==='theme'||control==='filter'){setConfig({...saved.config,[control]:value},'表示条件を切替');return renderFields();}
    if(control==='device'||control==='input'){if(control==='device')device=value;else input=value;return apply();}
    if(control==='scenario'||control==='actor'||control==='date'){
      if(control==='actor' && hub.getDesignScenario()==='normal') {
        const actor=document.getElementById('actor');actor.value=value;actor.dispatchEvent(new Event('change',{bubbles:true}));
      } else {
        hub.setDesignScenario(control==='scenario'?value:hub.getDesignScenario()==='date'?'normal':hub.getDesignScenario(),control==='date'?value:undefined,control==='actor'?value:undefined);
      }
      return render();
    }
    if(control==='profile'){saved.active=value;persist();return render();}
    if(control==='a'||control==='b'){if(control==='a')compareA=value;else compareB=value;return render();}
    if(!target.matches('[data-lab-import]')||!target.files[0]) return;
    try {
      const file=target.files[0];
      if(file.size>1000000) throw Error();
      const payload=JSON.parse(await file.text());
      if(payload.version!==labVersion || !payload.config || !payload.config.scopes || typeof payload.config.scopes!=='object') throw Error();
      const existing=new Set(saved.profiles.map(p=>p.id));
      const incoming=Array.isArray(payload.profiles)?payload.profiles.map(labProfile).filter(Boolean):[];
      for (const p of incoming) if(!existing.has(p.id)&&saved.profiles.length<60) {saved.profiles.push(p);existing.add(p.id);}
      saved.active='';
      setConfig(payload.config,'JSONを読み込み');render();
    } catch { report('読み込めませんでした。対応する形式のJSONを指定してください。'); }
    finally {target.value='';}
  });
  panel.addEventListener('click',event=>{
    const tab=event.target.closest('[data-lab-tab]')?.dataset.labTab;
    if(tab){activeTab=tab;return render();}
    const control=event.target.closest('[data-lab-action]'), action=control?.dataset.labAction;
    if(!action)return;
    if(action==='close')return open(false);
    if(action==='min'){
      const body=by('[data-lab-body]');body.hidden=!body.hidden;by('nav').hidden=body.hidden;by('footer').hidden=body.hidden;
      control.textContent=body.hidden?'復元':'最小化';return;
    }
    if(action==='move'){
      const left=panel.classList.toggle('is-left');panel.style.left='';panel.style.right='';
      control.textContent=left?'右に移動':'左に移動';return;
    }
    if(action==='unset'){patch(control.closest('[data-lab-field]').dataset.labField);return renderFields();}
    if(action==='scope-reset'){const next=structuredClone(saved.config);delete next.scopes[scope];setConfig(next,'範囲の上書きを解除');return renderFields();}
    if(action==='reset'){saved.active='';setConfig(labDefault(),'画面設定を初期値に復元');return render();}
    if(action==='save'||action==='update'||action==='duplicate')return saveProfile(action==='update',action==='duplicate');
    if(action==='restore'&&current()){setConfig(current().config,'プリセットを復元');return render();}
    if(action==='show-a'||action==='show-b')return compare(action.slice(-1));
    if(action==='decision'&&current()){
      const profile=current();
      profile.decision=by('[data-lab-control="decision"]').value;
      for(const key of ['reason','conditions','review'])profile[key]=labText(by('[data-lab-note="'+key+'"]').value);
      persist(profile.name+' の採用判断を記録');return render();
    }
    if(action==='json'||action==='markdown')return exportSpec(action);
    if(action==='import')by('[data-lab-import]').click();
  });
  apply();render();
  if (location.protocol === 'file:') return;
  fetch('release.json').then(response=>response.ok?response.json():null).then(info=>{
    if(!/^[a-f0-9]{40}$/.test(info?.commit)) return;
    release=info.commit;
    const label=by('[data-lab-release]');
    if(label) label.textContent=release.slice(0,7);
  }).catch(()=>{});
}
