import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { checkContext } from './check_context_contract.mjs';
import { git, isSha, requireCondition, run } from './repository.mjs';
import { changedFiles, classifyChanges, instructionOnly, verifyArtifact, workingChanges } from './verification-policy.mjs';

const string = { type: 'string' };
const { values } = parseArgs({ options: {
  mode: string, base: string, head: string, 'instruction-only': { type: 'boolean' },
} });
const mode = values.mode ?? 'full';

function compare() {
  requireCondition(isSha(values.base) && isSha(values.head), 'Both --base and --head must be full Git SHAs');
  return changedFiles(values.base, values.head);
}

function npm(...args) {
  requireCondition(process.env.npm_execpath, 'Run this entry point via npm run verify');
  run(process.execPath, [process.env.npm_execpath, ...args], { stdio: 'inherit' });
}

try {
  requireCondition(['classify', 'docs', 'full'].includes(mode), `Unknown verification mode: ${mode}`);
  if (mode === 'classify') {
    let result = 'full';
    try {
      result = classifyChanges(compare());
    } catch (error) {
      console.error(`Full verification selected: ${error.message}`);
    }
    console.log(result);
  } else {
    const comparison = values.base !== undefined || values.head !== undefined;
    let comparisonError;
    if (comparison) {
      try {
        const changes = compare();
        requireCondition(mode !== 'docs' || classifyChanges(changes) === 'docs', 'Change requires full verification');
        if (values['instruction-only']) requireCondition(instructionOnly(changes), 'Expected new instructions and index updates only');
        git('diff', '--check', values.base, values.head, '--');
      } catch (error) {
        if (mode !== 'full' || values['instruction-only']) throw error;
        comparisonError = error;
      }
    } else {
      requireCondition(!values['instruction-only'], '--instruction-only requires a base and head');
      if (mode === 'docs') {
        const changes = workingChanges();
        requireCondition(changes.length === 0 || classifyChanges(changes) === 'docs', 'Working tree requires full verification');
      }
    }
    checkContext();
    git('diff', '--check', 'HEAD', '--');
    console.log(comparisonError ? 'Context contract OK (commit comparison failed)' : 'Context contract and whitespace OK');
    if (mode === 'full') {
      // Check before rebuilding, so stale tracked output cannot be repaired by CI.
      npm('run', 'check');
      npm('test');
      const artifact = readFileSync('index.html');
      npm('run', 'build');
      verifyArtifact(artifact, readFileSync('index.html'));
      npm('run', 'test:browser:smoke');
      if (comparisonError) throw new Error(`Commit comparison failed: ${comparisonError.message}`, { cause: comparisonError });
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
