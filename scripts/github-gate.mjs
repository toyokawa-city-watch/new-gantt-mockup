import { ancestor, git, isSha, requireCondition, run } from './repository.mjs';

const prFields = 'state,isDraft,headRefName,headRefOid,baseRefName,baseRefOid,isCrossRepository,mergeStateStatus,mergeCommit,url';

function githubRepository() {
  const remote = git('remote', 'get-url', 'origin');
  const match = /^(?:git@github\.com:|(?:https|ssh):\/\/(?:git@)?github\.com\/)([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(remote);
  requireCondition(match, 'Cannot determine GitHub repository from origin');
  return match[1];
}

const gh = (...args) => run('gh', args);

function pullRequest(number, repo) {
  requireCondition(typeof number === 'string' && /^[1-9]\d*$/.test(number), 'PR number must be a positive integer');
  return JSON.parse(gh('pr', 'view', number, '--repo', repo, '--json', prFields));
}

function refCommit(repo, branch) {
  return gh('api', `repos/${repo}/git/ref/heads/${encodeURIComponent(branch)}`, '--jq', '.object.sha');
}

function newestVerification(number, repo, sha, base) {
  const query = `event=pull_request&head_sha=${sha}&per_page=30`;
  const { workflow_runs: runs } = JSON.parse(gh('api', `repos/${repo}/actions/workflows/check.yml/runs?${query}`));
  const forPr = runs.filter(entry => entry.pull_requests.some(pr => String(pr.number) === number));
  if (!forPr.length) return null;
  const latest = forPr.toSorted((a, b) => b.id - a.id)[0];
  const { jobs } = JSON.parse(gh('api', `repos/${repo}/actions/runs/${latest.id}/attempts/${latest.run_attempt}/jobs`));
  const checks = jobs.filter(job => job.name === 'verify');
  const check = checks.length === 1 ? checks[0] : null;
  const verified = check?.steps?.some(step => step.name === `Checked PR revisions ${base}...${sha}` && step.conclusion === 'success');
  return {
    head: latest.head_sha,
    base: verified ? base : null,
    result: latest.conclusion,
    status: latest.status,
    job: verified && check.status === 'completed' ? check.conclusion : null,
    url: latest.html_url,
  };
}

export function observePullRequest(number) {
  const repo = githubRepository();
  const pr = pullRequest(number, repo);
  const { headRefOid: head, baseRefOid: base } = pr;
  const currentBase = refCommit(repo, pr.baseRefName);
  const currentHead = refCommit(repo, pr.headRefName);
  requireCondition([head, base, currentBase, currentHead].every(isSha), 'Invalid remote head or base SHA');
  return {
    repo, url: pr.url, state: pr.state, draft: pr.isDraft, branch: pr.headRefName, baseBranch: pr.baseRefName,
    head, base, currentHead, currentBase, sameRepository: pr.isCrossRepository === false,
    baseIsAncestor: currentBase === base && ancestor(base, head), mergeStateStatus: pr.mergeStateStatus,
    run: newestVerification(number, repo, head, base),
  };
}

export function assertMergeGate(snapshot, expected, { merge = false } = {}) {
  requireCondition(snapshot, 'GitHub state unknown');
  requireCondition(!merge || ['task', 'instruction'].includes(expected.kind), 'This PR requires manual integration');
  requireCondition(snapshot.state === 'OPEN' && snapshot.draft === false && snapshot.sameRepository, 'PR must be open, Ready and from this repository');
  requireCondition(isSha(expected.head) && snapshot.head === expected.head && snapshot.currentHead === expected.head && snapshot.branch === expected.branch,
    'PR head differs from the checked-out task head');
  requireCondition(snapshot.baseBranch === expected.baseBranch && isSha(snapshot.base) && snapshot.base === snapshot.currentBase && snapshot.baseIsAncestor,
    'PR base changed or is not included in the checked-out head');
  const { run: verification } = snapshot;
  requireCondition(verification?.head === snapshot.head && verification.base === snapshot.base
    && verification.status === 'completed' && verification.result === 'success' && verification.job === 'success',
    'Current PR CI (verify) is missing, pending or unsuccessful');
  if (merge) requireCondition(snapshot.mergeStateStatus === 'CLEAN', `GitHub merge state is ${snapshot.mergeStateStatus}`);
}

export function verifyRemoteBase(branch, sha) {
  requireCondition(refCommit(githubRepository(), branch) === sha, 'Remote base changed. Synchronize it before reopening the task');
}

export function verifyPreviousMerge(number, previous, main) {
  const repo = githubRepository();
  const pr = pullRequest(number, repo);
  const expectedHead = previous.mode === 'batch' ? previous.baseBranch : previous.tasks[0].branch;
  const merge = pr.mergeCommit?.oid;
  requireCondition(pr.isCrossRepository === false && pr.state === 'MERGED' && pr.headRefName === expectedHead && pr.baseRefName === 'main'
    && isSha(merge) && ancestor(merge, main), 'Previous PR is not observed as merged into synchronized main');
}

export function squash(number, snapshot) {
  // The GitHub squash endpoint enforces the expected head on the write itself.
  const before = pullRequest(number, snapshot.repo);
  requireCondition(before.state === 'OPEN' && !before.isDraft && before.isCrossRepository === false && before.mergeStateStatus === 'CLEAN'
    && before.baseRefName === snapshot.baseBranch && before.baseRefOid === snapshot.base
    && before.headRefName === snapshot.branch && before.headRefOid === snapshot.head, 'PR changed before squash merge');
  requireCondition(refCommit(snapshot.repo, snapshot.baseBranch) === snapshot.base, 'Remote base advanced before merge');
  const result = JSON.parse(gh('api', '--method', 'PUT', `repos/${snapshot.repo}/pulls/${number}/merge`,
    '-f', 'merge_method=squash', '-f', `sha=${snapshot.head}`));
  requireCondition(result.merged === true && isSha(result.sha), 'GitHub did not complete the squash merge');
  const pr = pullRequest(number, snapshot.repo);
  const parents = JSON.parse(gh('api', `repos/${snapshot.repo}/git/commits/${result.sha}`, '--jq', '[.parents[].sha]'));
  requireCondition(pr.state === 'MERGED' && pr.baseRefName === snapshot.baseBranch && pr.headRefOid === snapshot.head
    && pr.mergeCommit?.oid === result.sha && parents.length === 1 && parents[0] === snapshot.base,
  'Merge succeeded but its base or revision could not be verified; stop and reconcile before delivery');
  return { pr: pr.url, merge: pr.mergeCommit.oid, ci: snapshot.run.url };
}
