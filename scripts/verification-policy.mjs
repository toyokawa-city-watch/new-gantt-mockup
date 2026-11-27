import { git, isSha, requireCondition } from './repository.mjs';
import { instructionInfo, isBatchId, plansPath } from './workflow-state.mjs';

const reviewPaths = [
  /^AGENTS\.md$|^\.agents\/(?:skills\/|project\/(?:context\/(?!STATE\.md$)|notes\/|templates\/|tests\/))/,
  /^(?:\.github\/|scripts\/|tests\/(?:browser\/|workflow\.test\.mjs$)|package(?:-lock)?\.json$|playwright\.config\.mjs$)/,
  /^src\/(?:(?:shell|ui|inbox)\/|kousu\/scripts\/assignment\.js$|gantt\/scripts\/(?:hub-integration|version-form|todo-tasks)\.js$)/,
];

function isInstructionsIndex(path) {
  if (path === `${plansPath}/README.md`) return true;
  const match = path.match(/^\.agents\/project\/plans\/([^/]+)\/README\.md$/);
  return Boolean(match && isBatchId(match[1]));
}

function isInstruction(path) {
  try {
    instructionInfo(path);
    return true;
  } catch {
    return false;
  }
}

export function classifyChanges(changes) {
  const docs = changes.length > 0 && changes.every(([status, ...paths]) => {
    const count = /^[RC][0-9]{1,3}$/.test(status) ? 2 : /^[AMD]$/.test(status) ? 1 : 0;
    return count !== 0 && count === paths.length && paths.every(path => typeof path === 'string'
      && (isInstructionsIndex(path) || isInstruction(path) || path === 'README.md' || /^\.agents\/project\/specs\/[\w-]+\.md$/.test(path)));
  });
  return docs ? 'docs' : 'full';
}

export function instructionOnly(changes) {
  return classifyChanges(changes) === 'docs' && changes.some(([status, path]) => status === 'A' && isInstruction(path))
    && changes.every(([status, path]) => (status === 'A' || status === 'M') && (isInstructionsIndex(path) || (status === 'A' && isInstruction(path))));
}

export function changedFiles(base, head) {
  requireCondition(isSha(base) && isSha(head), 'Comparison requires full Git SHAs');
  // Treat both sides of a rename as separate paths, including deleted build inputs.
  return diffEntries(git('diff', '--name-status', '--no-renames', '-z', `${base}^{commit}`, `${head}^{commit}`, '--'));
}

export function workingChanges() {
  const tracked = diffEntries(git('diff', '--name-status', '--no-renames', '-z', 'HEAD', '--'));
  const untracked = git('ls-files', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean);
  return [...tracked, ...untracked.map(path => ['A', path])];
}

function diffEntries(output) {
  if (!output) return [];
  const fields = output.split('\0');
  requireCondition(fields.pop() === '' && fields.length % 2 === 0, 'Invalid Git diff metadata');
  const changes = [];
  for (let i = 0; i < fields.length; i += 2) changes.push([fields[i], fields[i + 1]]);
  return changes;
}

export function needsIndependentReview(changes) {
  return changes.some(([, ...paths]) => paths.some(path => reviewPaths.some(pattern => pattern.test(path))));
}

export function verifyArtifact(actual, generated) {
  requireCondition(actual.equals(generated), 'Generated index.html is stale; run npm run build');
}
