function mountActivitySettings(host, activity, getState, esc, canViewProject) {
  let type='global', scope='', query='';
  const option=(value,label,selected)=>`<option value="${esc(value)}" ${String(value)===String(selected)?'selected':''}>${esc(label)}</option>`;
  function render() {
    const model=activity.data();
    const scopes=type==='group' ? [...activity.departments(),COMPANY_ACTIVITY].map(id=>[id,id])
      : type==='project' ? getState().projects.filter(p=>canViewProject(p.id)).map(p=>[p.id,p.name]) : [];
    if(!scopes.some(([id])=>String(id)===scope))scope=String(scopes[0]?.[0] ?? '');
    const canEdit=activity.editable(type,scope), nodes=activity.tree(type,scope);
    const disabled=canEdit?'':'disabled';
    const parentOptions=(value)=>option('','最上位',value)+nodes.filter(n=>!n.category).map(n=>option(n.id,n.name,value)).join('');
    function rows(parent){
      const siblings=nodes.filter(n=>n.parent===parent);
      return siblings.map((node,i)=>`<li>
        <div class="activity-setting-row" data-node="${esc(node.id)}">
          ${node.category?`<span>${esc(activity.name(node.category))}</span>`:`<label>分類 <input data-activity-rename value="${esc(node.name)}" aria-label="分類名" ${disabled}></label>`}
          <label>移動先 <select data-activity-parent ${disabled}>${parentOptions(node.parent||'')}</select></label>
          <button class="hbtn" data-activity-reorder="${esc(siblings[i-1]?.id||'')}" ${i&&canEdit?'':'disabled'} aria-label="上へ">↑</button>
          <button class="hbtn" data-activity-reorder="${esc(siblings[i+1]?.id||'')}" data-after ${i<siblings.length-1&&canEdit?'':'disabled'} aria-label="下へ">↓</button>
          <button class="hbtn" data-activity-remove ${disabled}>${node.category?'除外':'分類を外す'}</button>
        </div>
        ${node.category?'':`<ul>${rows(node.id)}</ul>`}
      </li>`).join('');
    }
    const matches=category=>category.name.toLowerCase().includes(query.toLowerCase());
    const available=model.catalog.filter(category=>matches(category)&&!nodes.some(n=>n.category===category.id));
    host.innerHTML=`<h3>活動カテゴリ</h3>
      <div class="activity-setting-controls">
        <label>設定対象 <select data-activity-type>${[['global','共通マスタ'],['group','グループ'],['project','プロジェクト']].map(([key,label])=>option(key,label,type)).join('')}</select></label>
        ${type==='global'?'':`<label>所属先 <select data-activity-scope>${scopes.map(([key,label])=>option(key,label,scope)).join('')}</select></label>`}
        <label>カテゴリ検索 <input type="search" data-activity-search value="${esc(query)}"></label>
      </div>
      ${type==='global'?`<form data-activity-form="add"><label>カテゴリ名 <input name="name" required ${disabled}></label> <button class="hbtn primary" ${disabled}>カテゴリを追加</button></form>
        <ul class="activity-setting-tree">${model.catalog.filter(matches).map(category=>`<li data-node="${esc(category.id)}"><label>カテゴリ名 <input data-activity-rename value="${esc(category.name)}" ${disabled}></label></li>`).join('')}</ul>`
      :`<form data-activity-form="folder"><label>分類名 <input name="name" required ${disabled}></label> <label>親分類 <select name="parent" ${disabled}>${parentOptions('')}</select></label> <button class="hbtn" ${disabled}>分類を追加</button></form>
        <form data-activity-form="category"><label>共通カテゴリ <select name="category" required ${disabled}>${available.map(c=>option(c.id,c.name,'')).join('')}</select></label> <label>親分類 <select name="parent" ${disabled}>${parentOptions('')}</select></label> <button class="hbtn primary" ${canEdit&&available.length?'':'disabled'}>使用カテゴリに追加</button></form>
        <ul class="activity-setting-tree">${rows(null)}</ul>`}`;
  }
  host.onchange=event=>{
    const el=event.target, id=el.closest('[data-node]')?.dataset.node;
    if(el.matches('[data-activity-type]')){type=el.value;scope='';query='';}
    else if(el.matches('[data-activity-scope]')){scope=el.value;query='';}
    else if(el.matches('[data-activity-rename]'))activity.edit(type,scope,'rename',{id,name:el.value});
    else if(el.matches('[data-activity-parent]'))activity.edit(type,scope,'move',{id,parent:el.value});
    else return;
    render();
  };
  host.oninput=event=>{
    if(!event.target.matches('[data-activity-search]'))return;
    query=event.target.value;
    render();
    host.querySelector('[data-activity-search]').focus();
  };
  host.onsubmit=event=>{
    const operation=event.target.dataset.activityForm;
    if(!operation)return;
    event.preventDefault();
    if(activity.edit(type,scope,operation,Object.fromEntries(new FormData(event.target))))render();
  };
  host.onclick=event=>{
    const el=event.target.closest('button[data-activity-remove],button[data-activity-reorder]');
    if(!el)return;
    const id=el.closest('[data-node]').dataset.node;
    if(activity.edit(type,scope,el.hasAttribute('data-activity-remove')?'remove':'reorder',
      {id,target:el.dataset.activityReorder,after:el.hasAttribute('data-after')}))render();
  };
  render();
}
