function mgSheetCrumbs(projectId, versionId) {
  const project = projects.find(item => item.id === projectId);
  const unit = versions.find(item => item.id === versionId);
  const link = (kind, item) => `<button class="sheet-link" type="button" data-sheet-${kind}="${item.id}">${escHtml(item.name)} ↗</button>`;
  return `<span class="sheet-crumbs">所属 ${project && Hub.canViewProject(project.id) ? link('project',project) : '—'}
    ${unit ? ' › '+link('unit',unit) : ''}</span>`;
}

document.addEventListener('click',event=>{
  const link=event.target.closest('[data-sheet-project],[data-sheet-unit]');
  if(!link || (!link.closest('.im-panel')&&!link.closest('.mg-version-sheet')&&!link.closest('#tbl')))return;
  const fromTask=link.closest('.im-panel');
  const previous=modalId, tab=imLeftTab, parent=imSheetBack;
  const back=fromTask ? ()=>openIssue(previous,tab,undefined,parent) : link.closest('.mg-version-sheet')?mgSheetReturn:undefined;
  const open=link.dataset.sheetUnit!=null
    ? ()=>mgOpenVersionSummary(Number(link.dataset.sheetUnit),{back})
    : ()=>mgOpenProjectSheet(Number(link.dataset.sheetProject),{back});
  if(open()&&fromTask)closeIssue({keepSurface:true});
});
