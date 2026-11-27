import { closeSync, openSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ancestor, git, isSha, remoteCommit, requireCondition } from './repository.mjs';

export const statePath = '.agents/project/context/STATE.md';
export const plansPath = '.agents/project/plans';
const batchPattern = /^(\d{4}-\d{2}-\d{2})(?:_[1-9]\d*)?$/;
const taskPattern = /^(\d{3})_([a-z0-9]+(?:[-_][a-z0-9]+)*)\.md$/;
const dataBlock = /^```json[ \t]*\r?\n([\s\S]*?)^```[ \t]*\r?$/gm;

export function isBatchId(value) {
  const match = typeof value === 'string' && value.match(batchPattern);
  const date = match && match[0] === value && match[1];
  const parsed = date && new Date(`${date}T00:00:00Z`);
  return Boolean(date && !date.startsWith('0000') && Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === date);
}

export function instructionInfo(path) {
  const segments = typeof path === 'string' ? path.split('/') : [];
  const batch = segments[3];
  const match = segments[4]?.match(taskPattern);
  requireCondition(segments.length === 5 && segments.slice(0, 3).join('/') === plansPath && isBatchId(batch) && match && match[0] === segments[4], `Invalid instruction path: ${path}`);
  const [, id, slug] = match;
  return { batch, id, branch: `codex/${batch}/${id}-${slug.replaceAll('_', '-')}` };
}

const isText = value => typeof value === 'string' && Boolean(value.trim());
const nullableSha = value => value === null || isSha(value);
const statuses = ['planned', 'in_progress', 'ready', 'stopped'];

export function parseState(text) {
  const blocks = [...text.matchAll(dataBlock)];
  requireCondition(blocks.length === 1, 'STATE must contain exactly one fenced JSON block');
  const state = JSON.parse(blocks[0][1]);
  requireCondition(state?.version === 1 && Object.hasOwn(state, 'run'), 'Invalid STATE version or run');
  if (state.run === null) return state;
  const { run } = state;
  requireCondition(run && isBatchId(run.batch) && ['normal', 'batch'].includes(run.mode) && isText(run.executor)
    && isSha(run.baseSha) && run.baseBranch === (run.mode === 'normal' ? 'main' : `day/${run.batch}`), 'Invalid STATE identity or base');
  requireCondition(Array.isArray(run.tasks) && run.tasks.length > 0 && (run.mode !== 'normal' || run.tasks.length === 1), 'Invalid STATE task count');
  const ids = new Set();
  let firstPending = null;
  for (const task of run.tasks) {
    const info = instructionInfo(task.instruction);
    requireCondition(info.batch === run.batch && info.id === task.id && info.branch === task.branch && !ids.has(task.id) && isSha(task.revision), 'Invalid or duplicate STATE task identity');
    ids.add(task.id);
    requireCondition(statuses.includes(task.status) && (!firstPending || task.status === 'planned'), 'Invalid STATE task sequence');
    if (task.status !== 'ready') firstPending ??= task;
    requireCondition((task.status === 'ready' ? isText(task.summary) : task.summary === null)
      && Array.isArray(task.unverified) && task.unverified.every(isText) && nullableSha(task.verifiedRevision)
      && (task.review === null || isText(task.review)) && typeof task.highImpact === 'boolean'
      && (task.authorization === null || (isSha(task.authorization?.commit) && isText(task.authorization?.reference))), 'Invalid STATE completion or approval evidence');
  }
  const current = firstPending && firstPending.status !== 'planned' ? firstPending.id : null;
  const stopAllowed = ['stopped', 'in_progress'].includes(firstPending?.status);
  requireCondition(run.currentTask === current && run.nextTask === (firstPending?.id ?? null)
    && (run.stop === null ? firstPending?.status !== 'stopped' : stopAllowed && isText(run.stop?.reason) && isText(run.stop?.next)), 'Invalid STATE current task or resume point');
  return state;
}

function assertRegularPath(path) {
  let actual;
  try {
    actual = realpathSync(path);
  } catch (error) {
    throw new Error(`Cannot resolve instruction/context path: ${path}`, { cause: error });
  }
  const expected = resolve(realpathSync('.'), path);
  requireCondition(actual === expected, `Unexpected link or casing in instruction/context path: ${path}`);
}

function instructionRevision(path, base) {
  instructionInfo(path);
  assertRegularPath(path);
  const revision = git('rev-parse', '--verify', `${base}:${path}`);
  requireCondition(git('cat-file', '-t', revision) === 'blob', `Expected a tracked instruction file: ${path}`);
  requireCondition(git('hash-object', `--path=${path}`, path) === revision, `Working instruction differs from approved revision: ${path}`);
  return revision;
}

export function verifyInstruction(task, base) {
  const approvalCommit = task.authorization?.commit ?? base;
  requireCondition(ancestor(approvalCommit, headCommit()) && instructionRevision(task.instruction, approvalCommit) === task.revision,
    'Approved instruction revision changed');
}

const currentBranch = () => git('branch', '--show-current');
const headCommit = () => git('rev-parse', '--verify', 'HEAD');

function requireBranch(branch) {
  requireCondition(currentBranch() === branch, `Expected task branch ${branch}`);
}

function requireSynchronized(branch, { allowState = false } = {}) {
  const head = headCommit();
  const dirty = git('status', '--porcelain=v1', '--untracked-files=all');
  requireCondition(head === remoteCommit(branch) && (!dirty || (allowState && dirty === ` M ${statePath}`)),
    `Expected a clean task branch at synchronized origin/${branch}`);
  return head;
}

export function readState() {
  assertRegularPath(statePath);
  return parseState(readFileSync(statePath, 'utf8'));
}

export function updateState(change) {
  assertRegularPath(statePath);
  const lock = resolve(git('rev-parse', '--path-format=absolute', '--git-common-dir'), 'mockup-workflow.lock');
  const handle = openSync(lock, 'wx');
  const temp = `${statePath}.${process.pid}.tmp`;
  try {
    const original = readFileSync(statePath, 'utf8');
    const state = parseState(original);
    change(state);
    const eol = original.includes('\r\n') ? '\r\n' : '\n';
    const replaced = original.replace(dataBlock, () => ['```json', JSON.stringify(state, null, 2), '```'].join('\n').replaceAll('\n', eol));
    parseState(replaced);
    writeFileSync(temp, replaced, { flag: 'wx' });
    renameSync(temp, statePath);
    return state;
  } finally {
    rmSync(temp, { force: true });
    closeSync(handle);
    rmSync(lock);
  }
}

export function startRun(state, options, verifyPrevious) {
  const { batch, mode, executor, instruction = [], 'previous-pr': previousPr } = options;
  requireCondition(isBatchId(batch) && ['normal', 'batch'].includes(mode) && isText(executor), 'Valid batch, mode and executor required');
  requireCondition(mode !== 'normal' || instruction.length === 1, 'Normal mode requires exactly one instruction');
  requireCondition(instruction.length > 0, 'At least one approved instruction is required');
  const approved = instruction.map(path => ({ ...instructionInfo(path), instruction: path }));
  requireCondition(approved.every(task => task.batch === batch), 'Approved instruction must be in the selected batch');
  requireCondition(new Set(approved.map(task => task.id)).size === approved.length, 'Duplicate approved task ID');
  requireBranch(approved[0].branch);
  const baseBranch = mode === 'normal' ? 'main' : `day/${batch}`;
  if (state.run) {
    requireCondition(state.run.nextTask === null && previousPr, 'An unfinished run cannot be replaced; a ready run requires its previous integrated PR');
    const main = remoteCommit('main');
    requireCondition(JSON.stringify(parseState(git('show', `${main}:${statePath}`))) === JSON.stringify(state), 'Previous STATE is not integrated into synchronized origin/main');
    verifyPrevious(previousPr, state.run, main);
    requireCondition(approved.every(task => !state.run.tasks.some(previous => task.instruction === previous.instruction)),
      'An integrated instruction requires a new follow-up instruction');
  }
  const baseSha = requireSynchronized(baseBranch);
  requireCondition(baseSha === remoteCommit('main'), 'A new run must start from synchronized origin/main');
  const tasks = approved.map(({ id, branch, instruction: path }) => ({
    id, branch, instruction: path, revision: instructionRevision(path, baseSha),
    authorization: null, status: 'planned', summary: null, unverified: [], verifiedRevision: null, review: null, highImpact: false,
  }));
  state.run = { batch, mode, executor, baseBranch, baseSha, tasks, currentTask: null, nextTask: tasks[0].id, stop: null };
}

export function changeTask(state, command, options) {
  const { run } = state;
  requireCondition(run && run.executor === options.executor && run.batch === options.batch, 'STATE executor or batch does not match');
  const task = run.tasks.find(item => item.id === run.nextTask);
  requireCondition(task && (command === 'stop' || options.task === task.id), 'Task is outside the approved next task or already ready');
  requireBranch(task.branch);
  requireCondition(ancestor(run.baseSha, headCommit()), 'Task branch does not descend from the approved base');
  if (command === 'task-reauthorize') {
    requireCondition(['in_progress', 'stopped'].includes(task.status) && isText(options.approval)
      && isSha(options.revision) && options.revision === headCommit(), 'An active task, current instruction commit and explicit approval reference are required');
    const revision = instructionRevision(task.instruction, options.revision);
    requireCondition(revision !== task.revision, 'Instruction content has not changed');
    task.revision = revision;
    task.authorization = { commit: options.revision, reference: options.approval };
    return;
  }
  verifyInstruction(task, run.baseSha);
  if (command === 'task-start') {
    requireCondition(['planned', 'stopped'].includes(task.status), 'Task must be planned or stopped');
    if (task.status === 'planned') {
      const initialTask = run.tasks[0] === task;
      const synchronized = requireSynchronized(run.baseBranch, { allowState: initialTask });
      const baseState = parseState(git('show', `${synchronized}:${statePath}`));
      if (initialTask) requireCondition(synchronized === run.baseSha, 'The approved base advanced before the task started');
      else requireCondition(JSON.stringify(baseState.run) === JSON.stringify(run), 'Previous task is not integrated into the synchronized day base');
    }
    task.status = 'in_progress';
    run.currentTask = task.id;
    return;
  }
  requireCondition(task.status === 'in_progress', 'Task must be in_progress');
  if (command === 'stop') {
    requireCondition(isText(options.reason) && isText(options.next), 'Stop reason and resume point are required');
    task.status = 'stopped';
    run.stop = { reason: options.reason, next: options.next };
    return;
  }
  requireCondition(isText(options.summary), 'A verification summary is required');
  if (options.verified !== undefined) {
    requireCondition(isSha(options.verified) && options.verified === headCommit(), 'Verified revision must match HEAD');
    requireCondition([` M ${statePath}`, `M  ${statePath}`, ''].includes(git('status', '--porcelain=v1', '--untracked-files=all')),
      'Verified revision requires a clean tree except for STATE');
  }
  task.status = 'ready';
  task.summary = options.summary;
  task.verifiedRevision = options.verified ?? null;
  task.review = options.review ?? null;
  task.highImpact ||= Boolean(options['high-impact']);
  task.unverified = options.unverified ?? [];
  run.currentTask = null;
  run.nextTask = run.tasks.find(item => item.status === 'planned')?.id ?? null;
  run.stop = null;
}

export function reopenTask(state, options, confirmRemoteBase) {
  const { run } = state;
  requireCondition(run && run.executor === options.executor && run.batch === options.batch, 'STATE executor or batch does not match');
  const index = run.tasks.findIndex(task => task.id === options.task);
  const task = run.tasks[index];
  requireCondition(task?.status === 'ready' && run.currentTask === null
    && run.tasks.slice(index + 1).every(item => item.status === 'planned'), 'Only the latest ready task can be reopened');
  requireBranch(task.branch);
  verifyInstruction(task, run.baseSha);
  const base = remoteCommit(run.baseBranch);
  requireCondition(ancestor(run.baseSha, base), 'Synchronized base does not descend from the approved base');
  confirmRemoteBase(run.baseBranch, base);
  const integrationState = parseState(git('show', `${base}:${statePath}`));
  if (index === 0) {
    const startingState = parseState(git('show', `${run.baseSha}:${statePath}`));
    requireCondition(JSON.stringify(integrationState) === JSON.stringify(startingState), 'The remote base already has newer workflow state');
  } else {
    requireCondition(integrationState.run?.batch === run.batch && integrationState.run.baseSha === run.baseSha
      && integrationState.run.executor === run.executor && integrationState.run.nextTask === task.id
      && integrationState.run.tasks[index]?.status === 'planned', 'The remote base does not have this task pending integration');
  }
  requireCondition(isText(options.reason), 'A reopening reason is required');
  Object.assign(task, { status: 'in_progress', summary: null, verifiedRevision: null, review: null, unverified: [] });
  run.currentTask = task.id;
  run.nextTask = task.id;
  run.stop = { reason: options.reason, next: 'Correct and reverify the reopened task before recording ready again' };
}
