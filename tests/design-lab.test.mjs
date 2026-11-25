import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const settings = readFileSync(new URL('../src/ui/lab-settings.js',import.meta.url),'utf8');
const cards = readFileSync(new URL('../src/calendar/scripts/planning-cards.js',import.meta.url),'utf8');
const run = (source, body) => JSON.parse(runInNewContext(source + '\nJSON.stringify((()=>{' + body + '})())'));

test('legacy settings keep their scope and reject invalid overrides',()=>{
  const result=run(settings,`
    const input={'new-gantt-mockup-appearance-v1':'{"planned":"#eeffdd","font-scale":110,"status":"red"}'};
    return labLoad({getItem:key=>input[key]}).config;
  `);
  assert.deepEqual(result,{theme:'current',filter:'none',scopes:{global:{planned:'#eeffdd','font-scale':110}}});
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
