import {test} from 'node:test';import assert from 'node:assert/strict';import {build} from '../scripts/build.mjs';import {readFileSync} from 'node:fs';import {Script} from 'node:vm';
test('deterministic build and committed artifact',()=>{const h=build();assert.equal(build(),h);assert.equal(h,readFileSync(new URL('../index.html',import.meta.url),'utf8'));assert.match(h,/name="robots" content="noindex/);});
test('embedded pages and classic scripts parse',()=>{const h=build();const blocks=/<script\b([^>]*)>([\s\S]*?)<\/script>/gi;let frames=0;for(const m of h.matchAll(blocks)){if(m[1].includes('application/json')){frames++;const page=JSON.parse(m[2]);for(const script of page.matchAll(blocks))new Script(script[2]);}else new Script(m[2]);}assert.equal(frames,3);});

test('notification controls render in the top-level document', () => {
  const html = build();
  assert.match(html, /<div id="f-inbox" data-mock-view role="region"/);
  assert.match(html, /<button[^>]+id="mock-inbox-tab-notify"/);
  assert.doesNotMatch(html, /<iframe[^>]+id="f-inbox"/);
});
