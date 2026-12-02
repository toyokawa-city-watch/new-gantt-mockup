function mgSheetCrumbs(projectId, versionId) {
  const project = projects.find(item => item.id === projectId);
  const unit = versions.find(item => item.id === versionId);
  const link = (kind, item) => `<button class="sheet-link" type="button" data-sheet-${kind}="${item.id}">${escHtml(item.name)} ↗</button>`;
  return `<span class="sheet-crumbs">所属 ${project && Hub.canViewProject(project.id) ? link('project',project) : '—'}
    ${unit ? ' › '+link('unit',unit) : ''}</span>`;
}

function mgOpenProjectSheet(projectId,{back}={}) {
  const project=projects.find(item=>item.id===projectId);
  if(!project||!Hub.canViewProject(projectId))return false;
  const reopen=()=>mgOpenProjectSheet(projectId,{back});
  const units=versions.filter(unit=>unit.p===projectId);
  mgDialog(project.name,`<div data-project-sheet>${units.map(unit=>
    `<button class="sheet-link" type="button" data-sheet-unit="${unit.id}">${escHtml(unit.name)} ↘</button>`).join('')}</div>`,
    null,null,{versionSheet:true,kind:'プロジェクト',icon:'▦',back,reopen});
  return true;
}

document.addEventListener('click',event=>{
  const link=event.target.closest('[data-sheet-project],[data-sheet-unit]');
  if(!link || (!link.closest('.im-panel')&&!link.closest('.mg-version-sheet')))return;
  const fromTask=link.closest('.im-panel');
  const previous=modalId, tab=imLeftTab, parent=imSheetBack;
  const back=fromTask ? ()=>openIssue(previous,tab,undefined,parent) : mgSheetReturn;
  const open=link.dataset.sheetUnit!=null
    ? ()=>mgOpenVersionSummary(Number(link.dataset.sheetUnit),{back})
    : ()=>mgOpenProjectSheet(Number(link.dataset.sheetProject),{back});
  if(open()&&fromTask)closeIssue({keepSurface:true});
});
