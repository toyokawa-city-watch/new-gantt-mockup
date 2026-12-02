import { adjustableStyles, compileScreen } from './screens.mjs';
import { fluentAssets } from '../src/ui/tokens/fluent.mjs';
import {readFileSync,writeFileSync,mkdirSync,renameSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
export function render(path='src/shell/page.html',stack=[]){
  if(!/^src\/[\w./-]+$/.test(path)||path.split('/').includes('..')||stack.includes(path)) throw Error('Invalid/cyclic include: '+path);
  const source=readFileSync(resolve(root,path),'utf8');
  return source.replace(/@@DESIGN:PRINCIPLES@@/g, () =>
    readFileSync(resolve(root, '.agents/project/design/principles.md'), 'utf8').trim().replaceAll('--', '—')
  ).replace(/@@(FILE|VIEW|ADJUSTABLE_CSS|FLUENT):([^@]+)@@/g, (_, kind, include) =>
    kind === 'FLUENT' ? fluentAssets(include) : kind === 'FILE'
      ? readFileSync(resolve(root, validate(include)), 'utf8')
      : kind === 'ADJUSTABLE_CSS'
        ? adjustableStyles(readFileSync(resolve(root, validate(include)), 'utf8'))
        : compileScreen(render(include, [...stack, path]), include.split('/')[1])
  );
}
function validate(p){if(!/^src\/[\w./-]+$/.test(p)||p.split('/').includes('..'))throw Error('Invalid include: '+p);return p;}
export function build(){const html=render().replaceAll('\r\n','\n');if(/@@(?:FILE|JSON|VIEW|ADJUSTABLE_CSS|FLUENT|DESIGN):/.test(html))throw Error('Unresolved include');return html;}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const html=build(), output=resolve(root,'index.html');
 if(process.argv.includes('--check')){if(readFileSync(output,'utf8')!==html)throw Error('Generated index.html is stale; run npm run build');}
 else {const tmp=output+'.tmp';writeFileSync(tmp,html);renameSync(tmp,output);mkdirSync(resolve(root,'dist'),{recursive:true});writeFileSync(resolve(root,'dist/index.html'),html);writeFileSync(resolve(root,'dist/.nojekyll'),'');writeFileSync(resolve(root,'dist/release.json'),'{}\n');writeFileSync(resolve(root,'dist/robots.txt'),readFileSync(resolve(root,'robots.txt')));}
 console.log('Build OK');
}
