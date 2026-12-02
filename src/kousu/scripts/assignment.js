(function () {
  const hub=parent.MockHub, host=document.getElementById('activity-assignment');
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let group='', kind='act', unit='month', offset=0, actor=null;
  const folded=new Set();
  const tabs=[...document.querySelectorAll('[data-activity-tab]')];
  const existing=[...host.parentElement.querySelectorAll('.gridcard,.rulespanel')].filter(node=>node.parentElement===host.parentElement);
  const number=new Intl.NumberFormat('ja-JP',{maximumFractionDigits:2});
  const sum=values=>values.reduce((a,b)=>a+b,0);
  const order=(items,saved)=>[...saved.filter(item=>items.includes(item)),...items.filter(item=>!saved.includes(item))];
  const option=(value,label,current)=>`<option value="${esc(value)}" ${value===current?'selected':''}>${esc(label)}</option>`;
  const handle=(type,id,scope,parent,label)=>`<button class="assignment-grip" type="button" data-drag-type="${type}" data-drag-id="${esc(id)}" data-drag-scope="${esc(scope)}" data-drag-parent="${esc(parent)}" aria-label="${esc(label)}を並べ替え" title="ドラッグ、または Alt＋矢印キーで並べ替え">⠿</button>`;
  function render(){
    if(host.hidden)return;
    const state=hub.state, groups=hub.activity.keys();
    if(actor!==state.actor){actor=state.actor;group='';offset=0;}
    if(!groups.length){
      host.innerHTML='<div class="toolbar"><h1>業務分担</h1></div><p class="empty">所属グループがありません。</p>';
      return;
    }
    if(!groups.includes(group))group=groups[0];
    const prefs=hub.activity.preferences(group), members=state.people.filter(person=>group===COMPANY_ACTIVITY||hub.groupsFor(person.name).includes(group)).map(person=>person.name);
    const people=order(members,prefs.personOrder);
    const selected=prefs.people===null?people:people.filter(name=>prefs.people.includes(name));
    const period=activityPeriod(state.today,unit,offset);
    const matrix=activityMatrix(state,{group,people:selected,...period,kind});
    const projectOrder=order(matrix.projects.map(p=>p.key),prefs.projectOrder);
    const old=host.querySelector('.assignment-scroll'), scroll=[old?.scrollLeft||0,old?.scrollTop||0];
    const cells=data=>data.map(value=>`<td>${value?number.format(value):'—'}</td>`).join('');
    const aggregates=data=>{
      const total=sum(data), ratio=matrix.total ? total/matrix.total*100 : 0;
      return `<td class="assignment-total">${number.format(total)}</td><td class="assignment-ratio"><span>${ratio.toFixed(1)}%</span><span class="assignment-bar" aria-hidden="true"><i style="width:${ratio}%"></i></span></td>`;
    };
    function rows(nodes, depth=0){
      return nodes.map(node=>{
        const key=node.key+'|'+node.id;
        const toggle=node.children.length?`<button type="button" data-fold="${esc(key)}" aria-expanded="${!folded.has(key)}" aria-label="${esc(node.label)}を${folded.has(key)?'開く':'畳む'}">${folded.has(key)?'▸':'▾'}</button>`:'';
        const canMove=node.key && hub.activity.editable(...splitKey(node.key));
        const grip=canMove?handle('node',node.id,node.key,node.parent,node.label):'';
        return `<tr class="${node.folder?'assignment-folder':''}"><th scope="row"><span class="assignment-row-label" style="padding-inline-start:${depth*15}px">${toggle}${grip}${esc(node.label)}</span></th>${cells(node.data)}${aggregates(node.data)}</tr>${folded.has(key)?'':rows(node.children,depth+1)}`;
      }).join('');
    }
    function block(item,isProject){
      const key=item.key;
      const grip=isProject?handle('project',key,'','',item.label):'';
      return `<tr class="assignment-block"><th scope="row"><span class="assignment-row-label"><button type="button" data-fold="${esc(key)}" aria-expanded="${!folded.has(key)}" aria-label="${esc(item.label)}を${folded.has(key)?'開く':'畳む'}">${folded.has(key)?'▸':'▾'}</button>${grip}${esc(item.label)}</span></th>${cells(item.data)}${aggregates(item.data)}</tr>${folded.has(key)?'':rows(item.rows,1)}`;
    }
    host.innerHTML=`<div class="toolbar assignment-toolbar">
      <h1>業務分担</h1><label>グループ <select data-assignment-group>${groups.map(name=>option(name,name,group)).join('')}</select></label>
      <label>粒度 <select data-assignment-unit>${[['month','月'],['week','週'],['day','日']].map(([value,label])=>option(value,label,unit)).join('')}</select></label>
      <div class="seg" role="group" aria-label="対象期間"><button type="button" data-assignment-offset="-1" aria-label="前へ">◀</button><button type="button" data-assignment-offset="0">現在</button><button type="button" data-assignment-offset="1" aria-label="次へ">▶</button></div>
      <strong aria-live="polite">${period.start}${period.end===period.start?'':' 〜 '+period.end}</strong>
      <div class="seg" role="group" aria-label="活動の種類">${[['act','実績'],['plan','予定']].map(([value,label])=>`<button type="button" data-assignment-kind="${value}" class="${kind===value?'on':''}" aria-pressed="${kind===value}">${label}</button>`).join('')}</div>
      <button class="btn" type="button" data-assignment-settings>カテゴリ設定</button>
      <button class="btn" type="button" data-assignment-cost>活動原価</button>
    </div>
    <div class="assignment-people"><strong>表示する人</strong><button class="btn" type="button" data-assignment-people="all">全選択</button><button class="btn" type="button" data-assignment-people="none">全解除</button>
      ${people.map(name=>`<label><input type="checkbox" data-assignment-person="${esc(name)}" ${selected.includes(name)?'checked':''}>${esc(name)}</label>`).join('')}
    </div>
    <div class="assignment-scroll"><table class="assignment-table">
      <thead><tr><th scope="col">活動カテゴリ</th>${selected.map(name=>`<th scope="col">${handle('person',name,'','',name)}${esc(name)}</th>`).join('')}<th scope="col">行合計 (h)</th><th scope="col">構成比</th></tr></thead>
      <tbody>
        <tr class="assignment-band"><th colspan="${selected.length+3}" scope="rowgroup">グループ業務</th></tr>
        ${matrix.groups.map(item=>block(item,false)).join('')}
        <tr class="assignment-band"><th colspan="${selected.length+3}" scope="rowgroup">プロジェクト業務</th></tr>
        ${projectOrder.length?projectOrder.map(key=>block(matrix.projects.find(item=>item.key===key),true)).join(''):`<tr><td colspan="${selected.length+3}">期間内のプロジェクト工数はありません。</td></tr>`}
      </tbody><tfoot><tr><th scope="row">合計 (h)</th>${matrix.totals.map(value=>`<td>${number.format(value)}</td>`).join('')}${aggregates(matrix.totals)}</tr></tfoot>
    </table></div>`;
    const viewport=host.querySelector('.assignment-scroll');
    [viewport.scrollLeft,viewport.scrollTop]=scroll;
    host.dataset.projectOrder=JSON.stringify(projectOrder);
    host.dataset.personOrder=JSON.stringify(people);
  }
  function splitKey(key){const i=key.indexOf(':');return [key.slice(0,i),key.slice(i+1)];}
  tabs.forEach(button=>button.addEventListener('click',()=>{
    const show=button.dataset.activityTab==='assignment';
    host.hidden=!show;existing.forEach(node=>node.hidden=show);
    tabs.forEach(tab=>tab.setAttribute('aria-pressed',String(tab===button)));
    render();
  }));
  host.addEventListener('change',event=>{
    const el=event.target, prefs=hub.activity.preferences(group);
    if(el.matches('[data-assignment-group]')){group=el.value;folded.clear();}
    else if(el.matches('[data-assignment-unit]')){unit=el.value;offset=0;}
    else if(el.matches('[data-assignment-person]')){
      prefs.people=[...host.querySelectorAll('[data-assignment-person]:checked')].map(el=>el.dataset.assignmentPerson);
      hub.save();
    }else return;
    render();
  });
  host.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.hasAttribute('data-assignment-settings')){hub.openPanel('settings',{section:'activity'});return;}
    if(button.hasAttribute('data-assignment-cost')){
      const {start:from,end:to}=activityPeriod(hub.state.today,unit,offset);
      const selected=[...host.querySelectorAll('[data-assignment-person]:checked')].map(input=>input.dataset.assignmentPerson);
      hub.openPanel('activity-cost',{scope:{from,to,people:selected,kind}});
      return;
    }
    if(button.dataset.assignmentKind)kind=button.dataset.assignmentKind;
    else if(button.hasAttribute('data-assignment-offset'))offset=+button.dataset.assignmentOffset?offset+Number(button.dataset.assignmentOffset):0;
    else if(button.dataset.assignmentPeople){
      hub.activity.preferences(group).people=button.dataset.assignmentPeople==='all'?null:[];
      hub.save();
    }else if(button.dataset.fold){
      const key=button.dataset.fold;
      if(folded.has(key))folded.delete(key);else folded.add(key);
    }else return;
    render();
  });
  function sameList(source,target){
    return target && source!==target && ['dragType','dragScope','dragParent'].every(key=>source.dataset[key]===target.dataset[key]);
  }
  function move(source,target,after){
    if(!sameList(source,target))return;
    const {dragType:type,dragScope:scope,dragId:id}=source.dataset, destination=target.dataset.dragId, prefs=hub.activity.preferences(group);
    if(type==='node')hub.activity.edit(...splitKey(scope),'reorder',{id,target:destination,after});
    else {
      const key=type==='project'?'projectOrder':'personOrder';
      const visible=JSON.parse(host.dataset[key]);
      const all=[...prefs[key],...visible.filter(id=>!prefs[key].includes(id))];
      prefs[key]=reorderActivityItems(all,id,destination,after);
      hub.save();
    }
    render();
  }
  let drag;
  host.addEventListener('pointerdown',event=>{
    const source=event.target.closest('[data-drag-type]');
    if(!source||event.button!==0)return;
    drag={source,id:event.pointerId,x:event.clientX,y:event.clientY};
    source.setPointerCapture(event.pointerId);
  });
  function targetAt(event){
    return document.elementFromPoint(event.clientX,event.clientY)?.closest('th')?.querySelector('[data-drag-type]');
  }
  host.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.id||Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<5)return;
    drag.moved=true;
    host.querySelector('.assignment-drop')?.classList.remove('assignment-drop');
    const target=targetAt(event);
    if(sameList(drag.source,target))target.closest('th').classList.add('assignment-drop');
  });
  host.addEventListener('pointerup',event=>{
    if(!drag||event.pointerId!==drag.id)return;
    const {source,moved}=drag;
    drag=null;
    host.querySelector('.assignment-drop')?.classList.remove('assignment-drop');
    const target=targetAt(event);
    if(!moved||!sameList(source,target))return;
    const rect=target.closest('th').getBoundingClientRect();
    move(source,target,source.dataset.dragType==='person'?event.clientX>=rect.left+rect.width/2:event.clientY>=rect.top+rect.height/2);
  });
  host.addEventListener('pointercancel',()=>{drag=null;host.querySelector('.assignment-drop')?.classList.remove('assignment-drop');});
  host.addEventListener('keydown',event=>{
    const source=event.target.closest('[data-drag-type]');
    if(!source||!event.altKey||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
    event.preventDefault();
    const after=['ArrowDown','ArrowRight'].includes(event.key);
    const peers=[...host.querySelectorAll('[data-drag-type]')].filter(target=>target===source||sameList(source,target));
    const keys={...source.dataset};
    move(source,peers[peers.indexOf(source)+(after?1:-1)],after);
    [...host.querySelectorAll('[data-drag-type]')].find(el=>Object.keys(keys).every(key=>el.dataset[key]===keys[key]))?.focus();
  });
  hub.subscribe(render);
})();
