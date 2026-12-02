const PROJECT_MEMBER_ROLES = {manager:'管理者', contributor:'担当者', viewer:'閲覧'};
function projectMemberRecords(project) {
  if (Array.isArray(project?.memberRecords)) return project.memberRecords;
  const managers = project?.managers ?? [];
  return [...new Set([...(project?.members ?? []), ...managers])].map(name=>({
    name, type:'employee', role:managers.includes(name)?'manager':'contributor', memo:'',
  }));
}

function projectMemberRole(project,name) {
  return projectMemberRecords(project).find(member=>member.type==='employee'&&member.name===name)?.role ?? null;
}

function createProjectMemberStore({state,canView,canManage,groupsFor,transact,isCurrent=()=>true}) {
  const find = id => state().projects.find(project=>Number(project.id)===Number(id));
  const read = id => canView(id) ? projectMemberRecords(find(id)).map(member=>({...member})) : [];
  const people = () => state().people.map(person=>person.name);
  const choices = id => canManage(id) ? {
    people: people(),
    groups: [...new Set(people().flatMap(groupsFor))].filter(Boolean).sort((a,b)=>a.localeCompare(b,'ja')),
  } : {people:[],groups:[]};

  function change(id, mutation, expected) {
    const project=find(id);
    if(!project||!canManage(id))return 'メンバーを管理する権限がありません';
    if(!isCurrent())return '別のタブでメンバーが更新されました。再読込してください';
    const members=read(id);
    if(JSON.stringify(members)!==JSON.stringify(expected))return 'メンバーが更新されました。画面を開き直してください';
    const {type,name,group,role}=mutation;
    const employee = member=>member.type==='employee'&&member.name===name;
    let next=members;
    if(type==='user'||type==='group'){
      const names=type==='user'?people().filter(person=>person===name):people().filter(person=>groupsFor(person).includes(group));
      if(!names.length)return type==='user'?'ユーザーを選択してください':'所属グループを選択してください';
      const current=new Set(members.filter(member=>member.type==='employee').map(member=>member.name));
      next=[...members,...names.filter(person=>!current.has(person)).map(person=>({name:person,type:'employee',role:'contributor',memo:''}))];
    }else{
      if(!members.some(employee))return '参加メンバーを選択してください';
      if(type==='remove')next=members.filter(member=>!employee(member));
      else if(type==='update'){
        const memo=String(mutation.memo??'').trim();
        if(!Object.hasOwn(PROJECT_MEMBER_ROLES,role)||memo.length>300)return 'ロールまたは役割メモを確認してください';
        next=members.map(member=>employee(member)?{...member,role,memo}:member);
      }else return '操作を確認してください';
    }
    const employees=next.filter(member=>member.type==='employee');
    const managers=employees.filter(member=>member.role==='manager').map(member=>member.name);
    if(!managers.length)return 'プロジェクトには管理者を1人以上残してください';
    if(JSON.stringify(next)===JSON.stringify(members))return true;
    return transact('プロジェクトのメンバーを更新',()=>{
      project.memberRecords=next;
      project.members=employees.map(member=>member.name);
      project.managers=managers;
      return true;
    }) || 'このブラウザにメンバー変更を保存できませんでした';
  }

  return {read,choices,change};
}
