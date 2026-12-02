import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/shell/scripts/user-directory-model.js', import.meta.url), 'utf8');
const { createUserDirectory, isOrganizationManager, userGroupNames } = runInNewContext(source + '\n;({ createUserDirectory, isOrganizationManager, userGroupNames })');
const fixture = () => ({
  actor: '管理者',
  people: [
    { name: '管理者', dept: '管財課', manager: true, managedDepts: ['管財課'] },
    { name: '担当者', dept: '管財課', manager: false, managedDepts: [] },
    { name: '別部署', dept: '財政課', manager: true, managedDepts: ['財政課'] },
  ],
});
function directory(state) {
  return createUserDirectory(() => state, (_label, apply) => apply());
}

test('directory retains old primary membership and persists multiple memberships and roles', () => {
  const state = fixture();
  const users = directory(state);
  assert.equal(users.createGroup({ name: '設計班', manager: '管理者' }), true);
  assert.equal(users.saveMembership({ group: '設計班', person: '担当者', member: true, manager: true }), true);
  assert.equal(users.saveMembership({ group: '設計班', newName: '新規担当', member: true, manager: false }), true);
  const reloaded = JSON.parse(JSON.stringify(state));
  const again = directory(reloaded);
  const person = reloaded.people.find(item => item.name === '担当者');
  assert.deepEqual(Array.from(userGroupNames(person)), ['管財課', '設計班']);
  assert.ok(again.groups().includes('設計班'));
  assert.ok(again.members('設計班').some(item => item.name === '新規担当'));
  assert.equal(person.manager, true);
  assert.equal(isOrganizationManager(person), false);
  reloaded.actor = '担当者';
  assert.equal(again.canEditGroup('設計班'), true);
  assert.equal(again.canCreateGroup(), false);
  reloaded.actor = '管理者';
  assert.equal(again.saveMembership({ group: '設計班', person: '担当者', member: false }), true);
  assert.deepEqual(Array.from(userGroupNames(person)), ['管財課']);
  assert.equal(person.manager, false);
});

test('only authorized managers can edit groups and private directory targets are gated', () => {
  const state = fixture();
  const users = directory(state);
  assert.equal(users.canViewPerson('別部署'), false);
  assert.notEqual(users.saveMembership({ group: '財政課', person: '担当者', member: true, manager: true }), true);
  state.actor = '担当者';
  assert.equal(users.canOpen(), false);
  assert.notEqual(users.createGroup({ name: '不許可', manager: '担当者' }), true);
  assert.notEqual(users.saveMembership({ group: '管財課', person: '担当者', member: true, manager: true }), true);
  state.people[1].directoryRead = true;
  assert.equal(users.canOpen(), true);
  assert.equal(users.canViewGroup('管財課'), true);
  assert.equal(users.canViewGroup('財政課'), false);
  assert.equal(users.canViewPerson('管理者'), false);
});
