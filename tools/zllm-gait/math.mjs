// Test-only experiment. No FFI is included in the live module.
// Limit host imports to the platform's scalar mathematical functions.
import {dlopen} from 'node:ffi';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {pin} from '../../docs/lab/zllm-gait/pin.js';

const keys=['sin','cos','exp','log','tanh','fmod','hypot'];
const schema=Object.fromEntries(keys.map((k,i)=>[k,{
  arguments:i<5?['double']:['double','double'],return:'double'
}]));
const tools=fileURLToPath(new URL('.',import.meta.url));
const {WASI,ZLLM}=process.env;

function create(temporary,direct,functions){
  const src=join(tools,'motor-probe.c');
  for(const file of ['drive.c','drive.h']){
    const key='electrical/'+file;
    const data=readFileSync(resolve(ZLLM,'demos/gait',key));
    assert.equal(createHash('sha256').update(data).digest('hex'),pin.sources[key]);
    writeFileSync(join(temporary,file),data);
  }
  const output=join(temporary,'check.wasm');
  const helper=resolve(process.env.COMMON||join(tools,'..'),'mj36/trig.c');
  execFileSync(join(WASI,'bin/clang'),[
    '-std=c17','-O3','-ffp-contract=off','-DNDEBUG','-D_GNU_SOURCE',
    '-mexec-model=reactor','-I',temporary,...(direct?['-DDIRECT']:[]),src,
    helper,'-Wl,--wrap=sin,--wrap=cos','-o',output
  ]);
  const m=new WebAssembly.Module(readFileSync(output));
  const {exports:e}=new WebAssembly.Instance(m,{native:functions});
  e._initialize();
  return e;
}

function exercise(e,meta,data,mask){
  const mem=e.memory.buffer;
  new Float64Array(mem,e.spec(),46).set(meta);
  const x=new Float64Array(mem,e.input(),66),y=new Float64Array(mem,e.out(),22);
  const n=data.length/88;
  const off=new Uint32Array(mem,e.stats(),14);
  let peak=0,changed=0,first=null;
  const samples=new Float64Array(n*22);
  for(let i=0;i<n;i++){
    x.set(data.subarray(i*88,i*88+66));
    if(!i)e.reset(mask);
    e.tick();
    samples.set(y,i*22);
    for(let j=0;j<22;j++){
      const ref=data[i*88+66+j],observed=y[j],gap=Math.abs(ref-observed);
      assert(Number.isFinite(gap));
      if(gap){
        first??={substep:i+1,axis:j,ref,observed,gap};
        changed++;peak=Math.max(peak,gap);
      }
    }
  }
  const ops=keys.flatMap((k,i)=>off[i]?[{name:k,calls:off[i],changed:off[i+7]}]:[]);
  const hash=createHash('sha256').update(samples).digest('hex');
  return {ops,peak,changed,first,hash};
}

export function compareMath(path){
  assert.equal(process.platform,'darwin');
  const dll=join(path,'paired.dylib');
  execFileSync('cc',['-O3','-ffp-contract=off','-dynamiclib',join(tools,'paired.c'),'-o',dll]);
  const {lib,functions}=dlopen('/usr/lib/libSystem.B.dylib',schema);
  const pair=dlopen(dll,{paired_sin:schema.sin,paired_cos:schema.cos});
  try{
    const a=readFileSync(join(path,'launch.bin'));
    const data=new Float64Array(a.buffer,a.byteOffset,a.byteLength/8);
    const direct=create(path,true,functions),wrapped=create(path,false,functions);
    const check=(e,m)=>exercise(e,data.subarray(0,46),data.subarray(46),m);
    const baseline=check(direct,0);
    assert.deepEqual(check(wrapped,0),baseline);
    const outcome={steps:(data.length-46)/88,axes:22,portable:baseline};
    for(const [key,mask] of Object.entries({exp:4,trig:3,tanh:16,all:127}))outcome[key]=check(wrapped,mask);
    const coupled=create(path,false,{...functions,sin:pair.functions.paired_sin,cos:pair.functions.paired_cos});
    for(const [key,mask] of Object.entries({paired:3,pairedExp:7,pairedExpTanh:23,pairedAll:127})){
      outcome[key]=check(coupled,mask);
    }
    return outcome;
  }finally{pair.lib.close();lib.close()}
}
