// Fixtures use the same state and permissions as the mock. The hub owns their lifetime.
function applyDesignFixture(state, scenario, date, actor) {
  const people=state.people;
  const selectActor={
    manager:()=>people.find(p=>p.manager),
    multiple:()=>people.find(p=>state.projects.filter(project=>project.members?.includes(p.name)).length>=3),
    newcomer:()=>people.find(p=>!p.manager&&p.name!==state.actor)
  }[scenario];
  const originalDate=state.today;
  state.today=date||(scenario==='yearend'?'2027-03-31':originalDate);
  state.actor=actor||selectActor?.()?.name||state.actor;
  const project=state.projects.find(p=>p.members?.includes(state.actor)&&p.parent)??state.projects.find(p=>p.public);
  const issues=state.rows.filter(r=>r.who===state.actor);
  if(scenario==='newcomer') {
    state.preferences[state.actor]={};
    state.entries=state.entries.filter(e=>e.user!==state.actor);
    state.todo[state.actor]={today:[],week:[],fav:[],date:state.today};
  }
  if(scenario==='empty' && project) {
    state.projects.push({...project,id:Math.max(...state.projects.map(p=>+p.id))+1,name:'年度計画（空のプロジェクト）',members:[state.actor],managers:[state.actor]});
    state.activeTab='ガント';
  }
  if (scenario==='approval' && issues.length) {
    issues[0].status='承認待ち';
    issues[0].requester=state.actor;
    if(issues[1]) {issues[1].status='差し戻し';issues[1].d='2026-04-02';}
    state.activeTab='ガント';
  }
  if(scenario==='history') state.activeTab='ガント';
  if(['dense','urgent','yearend'].includes(scenario)&&project) {
    const titles={
      dense:['受付の確認','会議資料の修正','部署間の調整','進捗確認','記録の整理','報告'],
      urgent:['窓口システムの障害対応','来庁者への代替案内'],
      yearend:['年度末の支出確認','引き継ぎ資料の確認','未処理案件の確認']
    }[scenario];
    state.entries.push(...titles.map((t,i)=>({
      uid:'lab-fixture-'+i,kind:'plan',date:state.today,user:state.actor,p:project.id,id:null,
      cat:'調整・連絡',t,granularity:'time',s:540+i*(scenario==='dense'?15:45),e:585+i*(scenario==='dense'?15:45)
    })));
    state.activeTab='稼働日';
  }
  return state;
}
