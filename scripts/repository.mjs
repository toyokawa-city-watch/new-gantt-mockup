import { execFileSync } from 'node:child_process';

export const isSha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);

export function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

export function run(command, args, options = {}) {
  try {
    return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options })?.trimEnd() ?? '';
  } catch (error) {
    const detail = error.stderr?.toString().trim() || error.message;
    throw new Error(`${command} ${args[0]}: ${detail}`, { cause: error });
  }
}

export const git = (...args) => run('git', ['-c', 'core.fsmonitor=false', ...args]);

export function ancestor(base, head) {
  try {
    git('merge-base', '--is-ancestor', base, head);
    return true;
  } catch (error) {
    if (error.cause?.status === 1) return false;
    throw error;
  }
}

export function remoteCommit(branch) {
  return git('rev-parse', '--verify', `refs/remotes/origin/${branch}^{commit}`);
}
