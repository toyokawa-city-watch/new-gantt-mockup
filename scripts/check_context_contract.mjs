import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { requireCondition } from './repository.mjs';
import { instructionInfo, isBatchId, parseState, plansPath, statePath } from './workflow-state.mjs';

const required = [
  'AGENTS.md', '.agents/project/context/CURRENT.md', statePath, '.agents/project/context/SOURCE_OF_TRUTH.md',
  `${plansPath}/README.md`, `${plansPath}/templates/instruction.md`, `${plansPath}/templates/batch_README.md`,
  '.agents/project/notes/pr-driven-development.md', '.agents/project/notes/workflow-provenance.md', '.agents/project/specs/README.md',
  '.agents/project/tests/browser-test-checklist.md', '.agents/project/templates/subagent-review-packet.md',
  ...['brainstorming', 'writing-plans', 'executing-task-instruction', 'test-driven-development', 'systematic-debugging',
    'verification-before-completion', 'requesting-code-review', 'using-git-worktrees', 'dispatching-parallel-agents']
    .map(skill => `.agents/skills/${skill}/SKILL.md`),
];
const migrated = new Set([
  '2026-11-26/001_iframe-free-ui.md', '2026-11-26/002_design-lab.md',
  '2026-11-27/001_todo-tasks.md', '2026-11-27/002_activity-assignment.md',
  '2026-11-27/003_mockup-ai-development-workflow.md',
]);
const sections = ['状態', '目的・背景', '変更仕様', '維持する仕様・対象外', '仮仕様／未決事項', '関連仕様', '受入条件'];

function markdownLinks(text) {
  const visible = text.replace(/^(`{3,}|~{3,})[^\r\n]*\r?\n[\s\S]*?^\1[ \t]*\r?$/gm, '');
  return [...visible.matchAll(/\[[^\]\r\n]+\]\(([^()\s]+)\)/g)].map(match => match[1]);
}

function checkLinks(root, path, content) {
  for (const link of markdownLinks(content)) {
    if (/^(?:[a-z][\w+.-]*:|#)/i.test(link)) continue;
    const target = resolve(root, dirname(path), decodeURIComponent(link.split('#')[0]));
    requireCondition(existsSync(target) && (target === root || realpathSync(target).startsWith(root + sep)), `Broken or external relative link in ${path}: ${link}`);
  }
}

function checkInstruction(path, heading, content) {
  requireCondition(/^# \S/m.test(content), `Missing instruction title: ${path}`);
  if (migrated.has(heading)) return;
  const lines = content.split(/\r?\n/);
  for (const section of sections) {
    const found = lines.some(line => line.startsWith(`- ${section}`) || /^#{2,3} /.test(line) && line.slice(line.indexOf(' ') + 1).startsWith(section));
    requireCondition(found, `Missing instruction section (${section}): ${path}`);
  }
}

export function checkContext(root = '.') {
  root = realpathSync(root);
  const read = path => {
    const file = realpathSync(resolve(root, path));
    requireCondition(file.startsWith(root + sep), `Document leaves the repository: ${path}`);
    return readFileSync(file, 'utf8');
  };
  for (const path of required) {
    const content = read(path);
    requireCondition(content.trim(), `Empty workflow document: ${path}`);
    checkLinks(root, path, content);
  }
  if (existsSync(resolve(root, 'README.md'))) checkLinks(root, 'README.md', read('README.md'));
  const specs = '.agents/project/specs';
  for (const name of readdirSync(resolve(root, specs))) {
    if (name !== 'README.md' && name.endsWith('.md')) checkLinks(root, `${specs}/${name}`, read(`${specs}/${name}`));
  }
  const design = '.agents/project/design';
  for (const folder of [design, `${design}/patterns`]) {
    for (const name of readdirSync(resolve(root, folder)).filter(name => name.endsWith('.md'))) {
      const path = `${folder}/${name}`;
      checkLinks(root, path, read(path));
    }
  }
  const state = parseState(read(statePath));
  for (const task of state.run?.tasks ?? []) read(task.instruction);
  const plansIndex = read(`${plansPath}/README.md`);
  const batches = readdirSync(resolve(root, plansPath), { withFileTypes: true });
  for (const entry of batches) {
    if (['templates', 'README.md'].includes(entry.name)) continue;
    requireCondition(entry.isDirectory() && isBatchId(entry.name), `Invalid batch directory: ${entry.name}`);
    requireCondition(markdownLinks(plansIndex).includes(`${entry.name}/README.md`), `Missing batch in plans index: ${entry.name}`);
    const folder = `${plansPath}/${entry.name}`;
    const batchIndex = read(`${folder}/README.md`);
    checkLinks(root, `${folder}/README.md`, batchIndex);
    const indexLinks = markdownLinks(batchIndex);
    const ids = new Set();
    for (const file of readdirSync(resolve(root, folder), { withFileTypes: true })) {
      if (file.name === 'README.md') continue;
      const path = `${folder}/${file.name}`;
      requireCondition(file.isFile(), `Invalid instruction file: ${path}`);
      const { id } = instructionInfo(path);
      requireCondition(!ids.has(id), `Duplicate instruction ID in ${entry.name}: ${id}`);
      ids.add(id);
      requireCondition(indexLinks.includes(file.name) || indexLinks.includes(`./${file.name}`), `Missing instruction in ${folder}/README.md: ${file.name}`);
      const content = read(path);
      checkInstruction(path, `${entry.name}/${file.name}`, content);
      checkLinks(root, path, content);
    }
    requireCondition(ids.size > 0, `Empty batch directory: ${entry.name}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  checkContext();
  console.log('Context contract OK');
}
