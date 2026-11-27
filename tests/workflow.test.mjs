import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { changedFiles, classifyChanges, instructionOnly, needsIndependentReview, verifyArtifact, workingChanges } from '../scripts/verification-policy.mjs';
import { assertMergeGate } from '../scripts/github-gate.mjs';
import { reopenTask, updateState } from '../scripts/workflow-state.mjs';

const workflow = fileURLToPath(new URL('../scripts/workflow.mjs', import.meta.url));
const batch = '2026-11-27';
const first = `.agents/project/plans/${batch}/001_example.md`;
const second = `.agents/project/plans/${batch}/002_follow_up.md`;
const statePath = '.agents/project/context/STATE.md';
const firstBranch = `codex/${batch}/001-example`;
const secondBranch = `codex/${batch}/002-follow-up`;
const day = `day/${batch}`;
const actor = ['--executor', 'executor-a', '--batch', batch];

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'mockup-workflow-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const write = (path, content) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  };
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'fixture@example.invalid');
  git('config', 'user.name', 'Workflow fixture');
  write(first, '# First\n');
  write(second, '# Second\n');
  write(statePath, '# STATE\n\n```json\n{"version":1,"run":null}\n```\n');
  git('add', '.');
  git('commit', '-qm', 'Fixture base');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('update-ref', `refs/remotes/origin/${day}`, 'HEAD');
  const cmd = (...args) => spawnSync(process.execPath, [workflow, ...args], { cwd: root, encoding: 'utf8' });
  const okay = (...args) => {
    const result = cmd(...args);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  const reject = (error, ...args) => {
    const before = readFileSync(join(root, statePath), 'utf8');
    const result = cmd(...args);
    assert.notEqual(result.status, 0, result.stdout);
    assert.match(result.stderr, error);
    assert.equal(readFileSync(join(root, statePath), 'utf8'), before);
  };
  return { root, git, write, okay, reject };
}

test('normal workflow pins the instruction and explicitly stops, resumes and records readiness', t => {
  const { git, write, okay, reject } = fixture(t);
  const start = ['start', ...actor, '--mode', 'normal', '--instruction', first];
  reject(/branch/i, ...start);
  git('switch', '-qc', firstBranch);
  reject(/exactly one/i, ...start, '--instruction', second);
  reject(/instruction/i, 'start', ...actor, '--mode', 'normal', '--instruction', `${first}/../elsewhere.md`);
  git('switch', '-qc', firstBranch.replace('example', 'missing'));
  reject(/resolve|exist|tracked/i, 'start', ...actor, '--mode', 'normal', '--instruction', first.replace('example', 'missing'));
  git('switch', '-q', firstBranch);
  const { run } = okay(...start);
  assert.equal(run.baseBranch, 'main');
  assert.equal(run.baseSha, git('rev-parse', 'HEAD'));
  assert.match(run.tasks[0].revision, /^[a-f\d]{40}$/);
  reject(/executor/i, 'task-start', '--executor', 'executor-b', '--batch', batch, '--task', '001');
  reject(/batch/i, 'task-start', '--executor', 'executor-a', '--batch', '2026-11-26', '--task', '001');
  reject(/in_progress/i, 'task-ready', ...actor, '--task', '001', '--summary', 'too early');
  write(first, '# Changed approval\n');
  reject(/instruction/i, 'task-start', ...actor, '--task', '001');
  git('restore', first);
  assert.equal(okay('task-start', ...actor, '--task', '001').run.tasks[0].status, 'in_progress');
  assert.equal(okay('stop', ...actor, '--reason', 'missing service', '--next', 'retry check').run.nextTask, '001');
  assert.equal(okay('task-start', ...actor, '--task', '001').run.stop.next, 'retry check');
  write(first, '# User-approved update\n');
  git('add', first);
  git('commit', '-qm', 'Apply approved instruction amendment');
  reject(/instruction/i, 'task-ready', ...actor, '--task', '001', '--summary', 'passed');
  const current = git('rev-parse', 'HEAD');
  reject(/approval/i, 'task-reauthorize', ...actor, '--task', '001', '--revision', current);
  assert.equal(okay('task-reauthorize', ...actor, '--task', '001', '--revision', current, '--approval', 'fixture message').run.tasks[0].authorization.commit, current);
  const ready = okay('task-ready', ...actor, '--task', '001', '--summary', 'passed');
  assert.equal(ready.run.tasks[0].status, 'ready');
  assert.equal(ready.run.stop, null);
  assert.equal(ready.run.nextTask, null);
  assert.equal(okay('status', '--json').external, 'unknown');
  reject(/previous|integrat/i, ...start);
});

test('a ready task can discard stale verification for a retry before, and only before, integration', t => {
  const { root, git, okay } = fixture(t);
  git('switch', '-qc', firstBranch);
  okay('start', ...actor, '--mode', 'normal', '--instruction', first);
  okay('task-start', ...actor, '--task', '001');
  okay('task-ready', ...actor, '--task', '001', '--summary', 'local verification');
  const options = { executor: 'executor-a', batch, task: '001', reason: 'PR CI failed' };
  const observed = (branch, sha) => {
    assert.equal(branch, 'main');
    assert.equal(sha, git('rev-parse', 'refs/remotes/origin/main'));
  };
  const cwd = process.cwd();
  process.chdir(root);
  try {
    assert.throws(() => updateState(state => reopenTask(state, options, () => { throw Error('unknown'); })), /unknown/);
    const reopened = updateState(state => reopenTask(state, options, observed));
    assert.equal(reopened.run.tasks[0].status, 'in_progress');
    assert.equal(reopened.run.tasks[0].summary, null);
    assert.equal(reopened.run.tasks[0].verifiedRevision, null);
    okay('task-ready', ...actor, '--task', '001', '--summary', 'retry passed');
    git('add', statePath);
    git('commit', '-qm', 'Integrate task');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    assert.throws(() => updateState(state => reopenTask(state, options, observed)), /newer workflow state/);
  } finally {
    process.chdir(cwd);
  }
});

test('batch rejects duplicate tasks and requires prior squash result in the synchronized day base', t => {
  const { git, okay, reject } = fixture(t);
  git('switch', '-qc', firstBranch);
  const start = ['start', ...actor, '--mode', 'batch', '--instruction', first];
  reject(/duplicate/i, ...start, '--instruction', first);
  assert.equal(okay(...start, '--instruction', second).run.baseBranch, day);
  okay('task-start', ...actor, '--task', '001');
  okay('task-ready', ...actor, '--task', '001', '--summary', 'first');
  git('add', statePath);
  git('commit', '-qm', 'Task ready');
  git('switch', '-qc', secondBranch);
  reject(/synchron|integrat/i, 'task-start', ...actor, '--task', '002');
  git('update-ref', `refs/remotes/origin/${day}`, 'HEAD');
  assert.equal(okay('task-start', ...actor, '--task', '002').run.currentTask, '002');
  assert.equal(okay('task-ready', ...actor, '--task', '002', '--summary', 'second').run.nextTask, null);
});

test('classifies both rename endpoints and deleted inputs, and rejects an invalid or stale artifact', () => {
  const doc = ['A', first];
  assert.equal(classifyChanges([doc]), 'docs');
  assert.equal(classifyChanges([['D', first]]), 'docs');
  assert.equal(classifyChanges([['R100', 'src/gantt/page.html', first]]), 'full');
  assert.equal(classifyChanges([['D', 'scripts/verify.mjs']]), 'full');
  assert.equal(classifyChanges([['M', 'unknown.md']]), 'full');
  assert.equal(classifyChanges([['?', first]]), 'full');
  assert.equal(classifyChanges([]), 'full');
  assert.equal(needsIndependentReview([['M', '.agents/project/context/SOURCE_OF_TRUTH.md']]), true);
  assert.equal(needsIndependentReview([['M', 'src/gantt/scripts/hub-integration.js']]), true);
  assert.equal(needsIndependentReview([['M', statePath]]), false);
  assert.equal(instructionOnly([doc, ['M', `.agents/project/plans/${batch}/README.md`]]), true);
  assert.equal(instructionOnly([['M', first]]), false);
  assert.throws(() => verifyArtifact(Buffer.from('stale'), Buffer.from('fresh')), /stale/);
  assert.doesNotThrow(() => verifyArtifact(Buffer.from('same'), Buffer.from('same')));
});

test('Git diff retains the deleted build input when an existing path is renamed to an instruction', t => {
  const { root, git, write } = fixture(t);
  const source = 'src/artifact-input.md';
  write(source, 'Same bytes before and after rename\n');
  git('add', source);
  git('commit', '-qm', 'Add input');
  const base = git('rev-parse', 'HEAD');
  const destination = first.replace('001_example', '003_renamed');
  git('mv', source, destination);
  git('commit', '-qm', 'Rename input');
  const cwd = process.cwd();
  process.chdir(root);
  try {
    const changes = changedFiles(base, git('rev-parse', 'HEAD'));
    assert.deepEqual(changes.toSorted(), [['A', destination], ['D', source]]);
    assert.equal(classifyChanges(changes), 'full');
    write('scripts/new-verification.mjs', '// untracked verification code\n');
    assert.equal(classifyChanges(workingChanges()), 'full');
  } finally {
    process.chdir(cwd);
  }
});

test('merge gate requires current successful PR and matching task head/base; date/bootstraps are manual', () => {
  const sha = 'a'.repeat(40);
  const base = 'b'.repeat(40);
  const snapshot = {
    state: 'OPEN', draft: false, branch: firstBranch, baseBranch: 'main', head: sha, currentHead: sha,
    base, currentBase: base, baseIsAncestor: true, sameRepository: true, mergeStateStatus: 'CLEAN',
    run: { head: sha, base, result: 'success', status: 'completed', job: 'success', url: 'https://example.invalid/run' },
  };
  const expected = { kind: 'task', branch: firstBranch, baseBranch: 'main', head: sha };
  assert.doesNotThrow(() => assertMergeGate(snapshot, expected, { merge: true }));
  assert.throws(() => assertMergeGate(snapshot, { ...expected, kind: 'date' }, { merge: true }), /manual/);
  assert.throws(() => assertMergeGate(snapshot, { ...expected, kind: 'bootstrap' }, { merge: true }), /manual/);
  assert.throws(() => assertMergeGate({ ...snapshot, run: null }, expected), /CI/);
  for (const result of ['cancelled', 'failure', 'skipped']) {
    assert.throws(() => assertMergeGate({ ...snapshot, run: { ...snapshot.run, result } }, expected), /CI/);
  }
  assert.throws(() => assertMergeGate({ ...snapshot, run: { ...snapshot.run, job: 'skipped' } }, expected), /CI/);
  assert.throws(() => assertMergeGate({ ...snapshot, run: { ...snapshot.run, base: sha } }, expected), /CI/);
  assert.throws(() => assertMergeGate({ ...snapshot, currentBase: sha }, expected), /base/);
  assert.throws(() => assertMergeGate({ ...snapshot, currentHead: base }, expected), /head/);
  assert.throws(() => assertMergeGate(null, expected), /unknown/);
});
