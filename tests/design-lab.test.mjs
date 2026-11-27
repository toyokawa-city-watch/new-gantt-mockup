import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import {fluentAssets} from '../src/ui/tokens/fluent.mjs';
import {teamsLightTheme} from '@fluentui/tokens';

const settings = fluentAssets('LAB') + '\n' + readFileSync(new URL('../src/ui/lab-settings.js',import.meta.url),'utf8');
const cards = readFileSync(new URL('../src/calendar/scripts/planning-cards.js',import.meta.url),'utf8');
const run = (source, body) => JSON.parse(runInNewContext(source + '\nJSON.stringify((()=>{' + body + '})())'));

test('Fluent common styles reference defined semantic tokens', () => {
  const styles = fluentAssets('CSS') + ['components/fluent.css','patterns/workspace.css']
    .map(path => readFileSync(new URL('../src/ui/' + path,import.meta.url),'utf8')).join('\n');
  const declared = new Set([...styles.matchAll(/(--ng-[\w-]+)\s*:/g)].map(match => match[1]));
  for (const [, token] of styles.matchAll(/var\((--ng-[\w-]+)/g)) assert.ok(declared.has(token),token);
});

test('legacy settings keep their scope and reject invalid overrides',()=>{
  const result=run(settings,`
    const input={'new-gantt-mockup-appearance-v1':'{"planned":"#eeffdd","font-scale":110,"status":"red"}'};
    return labLoad({getItem:key=>input[key]}).config;
  `);
  assert.deepEqual(result,{theme:'current',filter:'none',scopes:{global:{planned:'#eeffdd','font-scale':110}}});
});

test('Fluent defaults apply only to a fresh installation and survive a JSON round trip', () => {
  const result = run(settings, `
    const fresh = labLoad({getItem:()=>null});
    const current = {version:2,config:{theme:'current',scopes:{global:{accent:'#123456'}}}};
    const existing = labLoad({getItem:key=>key===labStorageKey ? JSON.stringify(current) : null});
    const restored = labLoad({getItem:key=>key===labStorageKey ? JSON.stringify(fresh) : null});
    const accent = labFields.find(field=>field.key==='accent');
    return {
      fresh:fresh.config, existing:existing.config, restored:restored.config,
      decision:restored.profiles[0].decision, existingProfiles:existing.profiles,
      accent:labResolve(fresh.config,accent).value
    };
  `);
  assert.equal(result.fresh.theme, 'fluent-teams');
  assert.deepEqual(result.restored, result.fresh);
  assert.equal(result.decision, '採用候補');
  assert.deepEqual(result.existingProfiles, []);
  assert.deepEqual(result.existing, {theme:'current',filter:'none',scopes:{global:{accent:'#123456'}}});
  assert.equal(result.accent, teamsLightTheme.colorBrandBackground);
});

test('scope resolution survives JSON round trip and distinguishes snap from grid',()=>{
  const result=run(settings,`
    const before=labBlank();
    const after=labNormalize(JSON.parse(JSON.stringify({
      scopes:{global:{planned:'#111111',snap:'5',grid:'60'},'group/cards':{planned:'#222222'},
        'part/timed':{planned:'#333333'},'screen/home':{planned:'#444444'}}
    })));
    const field=labFields.find(entry=>entry.key==='planned');
    return {activity:labResolve(after,field,{group:'cards',part:'timed',screen:'activity'}).value,
      home:labResolve(after,field,{group:'cards',part:'timed',screen:'home'}).value,
      changes:labChanges(before,after).filter(x=>['grid','snap'].includes(x.key)).map(x=>[x.key,x.type,x.before,x.after])};
  `);
  assert.deepEqual(result,{activity:'#333333',home:'#444444',changes:[['grid','operation','30','60'],['snap','business','15','5']]});
});

test('time drops use the operation interval independently of the grid',()=>{
  const result=run(cards,`
    const step=15, pixelsPerMinute=70/60;
    const options={y:100+pixelsPerMinute*557,top:100,minutes:45,start:0,end:1440,step,pixelsPerMinute,
      snap:(m,max)=>Math.min(max,Math.floor(m/step)*step)};
    return planningDropTime(options);
  `);
  assert.deepEqual(result,{start:555,end:600});
});
