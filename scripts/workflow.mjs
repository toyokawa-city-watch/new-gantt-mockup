import { parseArgs } from 'node:util';
import { assertMergeGate, observePullRequest, squash, verifyPreviousMerge, verifyRemoteBase } from './github-gate.mjs';
import { ancestor, git, requireCondition } from './repository.mjs';
import { changedFiles, instructionOnly, needsIndependentReview } from './verification-policy.mjs';
import { changeTask, readState, reopenTask, startRun, statePath, updateState, verifyInstruction } from './workflow-state.mjs';

const string = { type: 'string' };
const multiple = { type: 'string', multiple: true };
const identity = { executor: string, batch: string };
const prOptions = { pr: string, kind: string };
const optionsFor = {
  status: { json: { type: 'boolean' } },
  start: { ...identity, mode: string, instruction: multiple, 'previous-pr': string },
  'task-start': { ...identity, task: string },
  'task-reopen': { ...identity, task: string, reason: string },
  'task-reauthorize': { ...identity, task: string, revision: string, approval: string },
  'task-ready': { ...identity, task: string, summary: string, verified: string, review: string, 'high-impact': { type: 'boolean' }, unverified: multiple },
  stop: { ...identity, reason: string, next: string },
  gate: prOptions,
  merge: prOptions,
};

function verifyTaskEvidence(task, head, changes) {
  requireCondition(task.unverified.length === 0, 'Mandatory acceptance checks are unresolved');
  const verifiedRevision = task.verifiedRevision;
  requireCondition(verifiedRevision && ancestor(verifiedRevision, head)
    && changedFiles(verifiedRevision, head).every(([, path]) => path === statePath), 'Task requires verification of the current change revision');
  requireCondition(!(task.highImpact || needsIndependentReview(changes)) || task.review, 'Independent review evidence is required');
}

function evaluatePullRequest(command, { kind = 'task', pr }) {
  requireCondition(['task', 'date', 'instruction', 'bootstrap'].includes(kind), 'Invalid PR kind');
  requireCondition(command !== 'merge' || ['task', 'instruction'].includes(kind), 'This PR requires manual integration');
  const head = git('rev-parse', 'HEAD');
  const branch = git('branch', '--show-current');
  requireCondition(!git('status', '--porcelain=v1', '--untracked-files=all'), 'PR gate requires a clean working tree');
  let baseBranch = 'main';
  let task;
  let approvedBase;
  if (kind === 'task' || kind === 'date') {
    const { run } = readState();
    requireCondition(run, 'No approved run');
    if (kind === 'date') {
      requireCondition(run.mode === 'batch' && run.baseBranch === branch && run.nextTask === null
        && run.tasks.every(item => item.unverified.length === 0), 'Date PR requires a completed batch on its day branch');
    } else {
      task = run.tasks.find(item => branch === item.branch);
      requireCondition(task?.status === 'ready', 'PR must belong to a ready task on its task branch');
      baseBranch = run.baseBranch;
      approvedBase = run.baseSha;
    }
  } else {
    const validBranch = kind === 'instruction' ? branch.startsWith('plan/') : branch.startsWith('codex/');
    requireCondition(validBranch, 'PR does not match its workflow branch');
  }
  let snapshot;
  try {
    snapshot = observePullRequest(pr);
  } catch (error) {
    throw new Error(`GitHub state unknown: ${error.message}`, { cause: error });
  }
  assertMergeGate(snapshot, { kind, branch, baseBranch, head }, { merge: command === 'merge' });
  const changes = changedFiles(snapshot.base, head);
  if (kind === 'instruction') requireCondition(instructionOnly(changes), 'Instruction PR may only add new instructions and update indexes');
  if (task) {
    verifyInstruction(task, approvedBase);
    verifyTaskEvidence(task, head, changes);
  }
  return command === 'merge' ? squash(pr, snapshot) : { kind, head, base: snapshot.base, pr: snapshot.url, ci: snapshot.run.url };
}

try {
  const [command, ...args] = process.argv.slice(2);
  requireCondition(Object.hasOwn(optionsFor, command), `Expected ${Object.keys(optionsFor).join(', ')}`);
  const { values } = parseArgs({ args, options: optionsFor[command] });
  process.chdir(git('rev-parse', '--show-toplevel'));
  let result;
  switch (command) {
    case 'status': {
      const state = readState();
      result = { ...state, branch: git('branch', '--show-current'), head: git('rev-parse', 'HEAD'), dirty: Boolean(git('status', '--porcelain')), external: 'unknown' };
      if (!values.json) {
        console.log(`${result.branch} ${result.head}${result.dirty ? ' (dirty)' : ''}`);
        console.log(state.run ? `${state.run.mode} ${state.run.batch} / ${state.run.executor} / next: ${state.run.nextTask ?? 'none'}` : 'No recorded run');
        if (state.run?.stop) console.log(`Resume: ${state.run.stop.next}`);
        console.log('GitHub and Sites: unknown (not queried)');
      }
      break;
    }
    case 'start':
      result = updateState(state => startRun(state, values, verifyPreviousMerge));
      break;
    case 'task-reopen':
      result = updateState(state => reopenTask(state, values, verifyRemoteBase));
      break;
    case 'gate':
    case 'merge':
      result = evaluatePullRequest(command, values);
      break;
    default:
      result = updateState(state => changeTask(state, command, values));
  }
  if (command !== 'status' || values.json) console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
