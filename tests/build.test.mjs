import {test} from 'node:test';import assert from 'node:assert/strict';import {build} from '../scripts/build.mjs';import {readFileSync} from 'node:fs';import {Script} from 'node:vm';
test('deterministic build and committed artifact',()=>{const h=build();assert.equal(build(),h);assert.equal(h,readFileSync(new URL('../index.html',import.meta.url),'utf8'));assert.match(h,/name="robots" content="noindex/);});
test('all screens render without frames and scripts parse', () => {
  const html = build();
  assert.doesNotMatch(html, /<iframe(?=[\s>])/i);
  const blocks = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  for (const [, script] of html.matchAll(blocks)) new Script(script);
  for (const name of ['calendar', 'gantt', 'kousu']) {
    assert.ok(html.includes('registerMockView("' + name + '"'));
  }
});

test('notification controls render in the top-level document', () => {
  const html = build();
  assert.match(html, /<div id="f-inbox" data-mock-view role="region"/);
  assert.match(html, /<button[^>]+id="mock-inbox-tab-notify"/);
  assert.doesNotMatch(html, /<iframe[^>]+id="f-inbox"/);
});
