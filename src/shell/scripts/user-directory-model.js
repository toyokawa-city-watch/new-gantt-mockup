function userGroupNames(person) {
  return [...new Set([person?.dept, ...(person?.groups ?? []), ...(person?.managedDepts ?? [])].filter(Boolean))];
}

function directoryGroupNames(state) {
  return [...new Set([...(state.directoryGroups ?? []), ...state.people.flatMap(userGroupNames)])];
}

function isOrganizationManager(person) {
  return person?.organizationManager ?? Boolean(person?.manager);
}

function createUserDirectory(getState, transact) {
  const people = () => getState().people;
  const find = name => people().find(person => person.name === name);
  const actor = () => find(getState().actor);
  const canEdit = () => Boolean(actor()?.manager) || isOrganizationManager(actor());
  const canCreateGroup = () => isOrganizationManager(actor());
  const canOpen = () => canEdit() || actor()?.directoryRead === true;
  const canEditGroup = group => canEdit() && actor().managedDepts?.includes(group);
  const canViewGroup = group => canOpen() && userGroupNames(actor()).includes(group);
  const groups = () => directoryGroupNames(getState()).filter(canViewGroup);
  const canViewPerson = name => canOpen() && (name === actor()?.name ||
    userGroupNames(find(name)).some(canEditGroup));
  const cleanName = value => String(value ?? '').trim().normalize('NFC');
  const reserved = new Set(['未割当', '全社', '全員', 'me']);
  const validName = name => name.length > 0 && name.length <= 80 && !/[\u0000-\u001f\u007f<>"&:|]/.test(name) &&
    !reserved.has(name) && !Object.hasOwn(Object.prototype, name);

  function updateMembership(person, group, member, manager) {
    person.organizationManager ??= Boolean(person.manager);
    const previous = userGroupNames(person);
    const memberships = previous.filter(name => name !== group);
    if (member) memberships.push(group);
    if (!memberships.includes(person.dept)) person.dept = memberships[0] ?? '';
    person.groups = memberships.filter(name => name !== person.dept);
    const managed = (person.managedDepts ?? []).filter(name => name !== group);
    if (member && manager) managed.push(group);
    person.managedDepts = managed;
    person.manager = managed.length > 0;
  }

  function createGroup({ name, manager }) {
    if (!canCreateGroup()) return 'グループを登録する権限がありません。';
    const group = cleanName(name);
    const person = find(manager);
    if (!validName(group) || directoryGroupNames(getState()).includes(group)) return '重複しないグループ名を入力してください。';
    if (!person) return '管理者を選択してください。';
    return transact('グループを登録', () => {
      getState().directoryGroups = [...directoryGroupNames(getState()), group];
      updateMembership(person, group, true, true);
      return true;
    }) || 'グループを保存できませんでした。';
  }

  function saveMembership({ group, person, newName, member, manager }) {
    if (!canEditGroup(group)) return 'このグループの所属を編集する権限がありません。';
    const existing = find(person);
    const name = cleanName(newName);
    if (person && !existing) return 'ユーザーを選択してください。';
    if (!existing && (!member || !validName(name) || find(name))) return '重複しない氏名と所属グループを入力してください。';
    if (existing && !member && !userGroupNames(existing).includes(group)) return '解除する所属がありません。';
    return transact(existing ? 'ユーザーの所属を更新' : 'ユーザーを登録', () => {
      const target = existing ?? { name, dept: '', color: '#64748b', manager: false, managedDepts: [] };
      updateMembership(target, group, member, manager);
      if (!existing) people().push(target);
      return true;
    }) || 'ユーザーを保存できませんでした。';
  }

  return {
    canOpen, canEdit, canCreateGroup, canEditGroup, canViewGroup, canViewPerson, groups, createGroup, saveMembership,
    members: group => canViewGroup(group) ? people().filter(person => userGroupNames(person).includes(group)) : [],
    editableNames: () => canEdit() ? people().map(person => person.name) : [],
    person: name => canViewPerson(name) ? find(name) : null,
  };
}
