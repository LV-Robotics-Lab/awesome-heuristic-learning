// Regenerate using Node v26.15.0 and the pinned make-it-miss release.
import {stripTypeScriptTypes as strip} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {join,basename} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=process.argv[2],dst=new URL('../../docs/lab/missfive/',import.meta.url);
const direct=process.argv[3]==='--direct';
const write=(name,code)=>writeFileSync(new URL(name,dst),code);
const sources=JSON.parse(readFileSync(new URL('sources.json',import.meta.url)));
const files={},revision='9b6485bdd100982ba7b9d05c27e6cce05d2014c9';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const scripts={};
for(const [name,sha] of Object.entries(sources)){
  const bytes=readFileSync(join(root,name));
  assert.equal(digest(bytes),sha,name);
  if(name.endsWith('.ts'))scripts[basename(name,'.ts')]=bytes.toString();
  if(direct)continue;
  if(!name.includes('/'))write(name+'.txt',bytes);
  if(name.endsWith('.py')&&!['five/isolated.py','five/bench.py'].includes(name)){
    files[basename(name)]={sha,path:name,size:bytes.byteLength};
    write(basename(name),bytes);
  }
}
function transform(code,kind){
  const header='// Make It Miss © 2026 Misakago and contributors, Apache-2.0 (see LICENSE.txt, NOTICE.txt).\n'+
    '// Modified for this gallery. '+kind+'\n';
  // Node's type eraser skips parameter properties. Make their assignments explicit.
  code=code.replace(/constructor\(([^\n()]+)\)\{/g,(_,args)=>{
    const assignments=[...args.matchAll(/(?:readonly|private) (\w+):/g)].map(([,k])=>'this.'+k+'='+k);
    return 'constructor('+args.replace(/(?:readonly|private) /g,'')+'){\n    '+assignments.join(';');
  });
  return header+strip(code)
    .replaceAll("from 'three'","from '../vendor/three.module.min.js'")
    .replaceAll("from './sensor'","from './sensor.js'")
    .replaceAll("from './cpu'","from './cpu.js'")
    .replace(/[ \t]+$/gm,'')
    .replace(/(class (?:Live|Sensor|CpuSensor)\{)([\s\S]*?)(\n  constructor)/g,
      (_,head,fields,tail)=>head+fields.replace(/^ {10,11}(\w)/gm,'  $1')+tail)
    .replace(/(\S) {2,}(?=[,;(){}=><[])/g,'$1')
    .replace(/,}/g,'}').replaceAll('}       =>','}=>')
    .replace(/\n{3,}/g,'\n\n').replace(/\n+  ;\*move\(/,';\n\n  *move(').trim()+'\n';
}
if(!direct){
  for(const name of ['sensor','cpu','measure'])
    write(name+'.js',transform(scripts[name],'Transpiled from '+name+'.ts with local imports.'));
  const later=JSON.parse(readFileSync(new URL('revisions.json',import.meta.url)));
  for(const key of ['next','frontier']){
    const name=key+'.py',bytes=readFileSync(new URL(name,dst)),sha=later[key+'/policy.py'];
    assert.equal(digest(bytes),sha,name);
    files[name]={sha,path:'five/'+key+'/policy.py',size:bytes.byteLength,commit:'3847407f3a8199e8aa05716479c5d1f77369afb2'};
  }
  const bridge=digest(readFileSync(new URL('bridge.py',dst)));
  write('sources.js','// Original Python files from Misakago/make-it-miss, Apache-2.0.\n'+
    'export const revision='+JSON.stringify(revision)+';\nexport const bridge='+JSON.stringify(bridge)+';\nexport const files='+JSON.stringify(files,null,2)+';\n');
}
const describe=scripts.trace.slice(scripts.trace.indexOf('const xyz='),scripts.trace.indexOf('export class Track'));
let code=scripts.index
  .replace(/^import loadMujoco.*$/m,'')
  .replace(/^import \{describe,Track\}.*$/m,describe)
  .replace(/let library:[\s\S]*?\/\/ Python/,'// Python')
  .replace('export async function createLive(xml:', 'export function createLive(mj:MainModule,xml:')
  .replace('  const mj=await (library??=wasm())','')
  .replace('private track:Track','readonly header:Header')
  .replace('this.track=new Track(describe(mj,m,this.dt))','this.header=describe(mj,m,this.dt)')
  .replace(/^    this\.track\.append.*$/gm,'')
  .replace(/^  (?:trace|archive)\(meta.*$/gm,'')
  .replace('track:{header}','header')
  .replace('if(canvas||typeof OffscreenCanvas!==\'undefined\'){',
    "if(!this.options.software&&(canvas||typeof OffscreenCanvas!=='undefined')){");
assert(!code.includes('track')&&!code.includes('loadMujoco')&&code.includes('options.software'));
if(direct){
  // Test-only. Same host, without any generator conversion or trace hooks.
  process.stdout.write(transform(code,'Synchronous reference. Removed recording, inject local physics and camera preference.'));
}else{
  code="import {invoke} from '../calls.js'\n"+code
    .replace(/move=\((arm:.*)\)=>\{/,';*move($1){')
    .replace('  settle(seconds=.6){','  *settle(seconds=.6){')
    .replace(/^      (  )?mj\.mj_step\(m,d\)$/gm,"      $1invoke('mj_step',()=>mj.mj_step(m,d))")
    .replace('if(i%this.stride===0)this.notify()','if(i%this.stride===0){this.notify();yield [i,n]}')
    .replace('this.notify()\n    this.targets[arm]=end','this.notify()\n    this.targets[arm]=end\n    if(n%this.stride)yield [n,n]')
    .replace('      this.notify()\n    }\n  }','      this.notify()\n      yield [i+1,n]\n    }\n  }')
    .replace('return this.sensor.read()', "return invoke(this.cameraBackend==='software'?'CpuSensor.read':'Sensor.read',()=>this.sensor.read())");
  assert.equal(code.match(/yield \[/g)?.length,3);
  assert.equal(code.match(/invoke\('mj_step'/g)?.length,2);
  write('live.js',transform(code,'Local imports, optional software camera and live generator stops replace archive capture.'));
}
