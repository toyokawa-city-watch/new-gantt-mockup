function ganttProjectCatalog(projects, canViewProject) {
  const permitted = new Map(projects.filter(project => canViewProject(project.id))
    .map(project => [Number(project.id), {...project, id: Number(project.id)}]));
  return [...permitted.values()].map(project => {
    const ancestors = [];
    const visited = new Set([project.id]);
    for (let parent = permitted.get(Number(project.parent)); parent && !visited.has(parent.id); parent = permitted.get(Number(parent.parent))) {
      visited.add(parent.id);
      ancestors.unshift(parent);
    }
    const folders = ancestors.filter(parent => parent.organizingFolder);
    const workParents = ancestors.filter(parent => !parent.organizingFolder);
    return {
      ...project,
      parent: workParents.at(-1)?.id ?? null,
      treeDepth: workParents.length,
      folderIds: folders.map(folder => folder.id),
      path: [...folders.map(folder => folder.name), project.name].join(' › '),
    };
  });
}

function ganttProjectSelection(catalog, actor, scope, customIds = []) {
  const projects = catalog.filter(project => !project.organizingFolder);
  const member = project => project.members?.includes(actor?.name);
  if (scope === 'mine') {
    const ownDepartment = projects.filter(project => actor?.dept && project.dept === actor.dept);
    if (ownDepartment.length) return {scope, ids: ownDepartment.map(project => project.id)};
    scope = 'member';
  }
  const custom = new Set(customIds.map(Number));
  const predicates = {
    all: () => true,
    member,
    managed: project => project.managers?.includes(actor?.name),
    custom: project => custom.has(project.id),
  };
  const predicate = Object.hasOwn(predicates, scope) ? predicates[scope] : predicates.custom;
  return {scope, ids: projects.filter(predicate).map(project => project.id)};
}
