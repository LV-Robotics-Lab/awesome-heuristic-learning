import {original,verified} from '../../upstream.js';
import {runtime} from '../../jepa2265/source.js';
import {sceneBytes} from '../index.js?v=paired1';

const repo='penglingwei/pen-spin';
const manifest='e7dd9c2ecf0818310d5d92a58735067475e7a545754331f58f997f2ad610dffb';
const bridge='f12bb386e259f99cef989fbc3cc97bf199f5b7798ec9b013704bb4841c7eeee3';
const decoder=new TextDecoder('utf-8',{fatal:true});

async function local(path,hash,signal,gzip=false){
  const r=await fetch(new URL(path+'?v='+hash.slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error('Finger lengths · HTTP '+r.status);
  const response=gzip?new Response(r.body.pipeThrough(new DecompressionStream('gzip'))):r;
  return verified(await response.arrayBuffer(),hash);
}

export async function inputs(signal){
  const plan=JSON.parse(decoder.decode(await local('plan.json',manifest,signal)));
  const buf=new DataView(await local('drops.bin',plan.releaseHash,signal,true));
  const n=plan.size*plan.splits.length;
  if(buf.byteLength!==n*13*8)throw Error('Unexpected release array');
  function lookup(seed){
    const ix=seed-plan.first;
    if(!Number.isInteger(ix)||ix<0||ix>=n)throw Error('Invalid release');
    const row=Array.from({length:13},(_,i)=>buf.getFloat64(8*(ix*13+i),true));
    return {q:row.slice(0,7),eye:row.slice(7)};
  }
  return {plan,lookup};
}

export function group(plan,key){
  if(!Object.hasOwn(plan.groups,key))throw Error('No such hand / policy pair');
  const o=plan.groups[key],file=o.script,sha=plan.commit;
  const path='runtime/policies/'+file;
  return {...o,key,path,file,sha,source:'https://github.com/'+repo+'/blob/'+sha+'/'+path,
    wide:o.pen>0,...plan.scripts[file],factors:plan.factors[o.hand],names:plan.names,
    modelHash:plan.models[Number(o.pen>0)][o.hand]};
}

// The two tagged MJBs have exactly one copy of body_pos[2:24]. The
// native exporter locates it and verifies a reload of every patched model.
// A digest over the entire model guards both the data and the byte offset.
export async function hand(cfg,base){
  const bin=base.slice();
  const view=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);
  const lengths=[];
  for(let i=0;i<22;i++){
    const offset=3452+24*i;
    const vec=[0,8,16].map(j=>view.getFloat64(offset+j,true));
    lengths.push(1000*Math.hypot(...vec));
    vec.forEach((v,j)=>view.setFloat64(offset+j*8,v*cfg.factors[i],true));
  }
  await verified(bin,cfg.modelHash);
  return {bin,lengths};
}

export async function model(cfg,signal){
  return hand(cfg,await sceneBytes(signal,cfg.wide));
}

export async function controller(signal){
  const [py,code]=await Promise.all([runtime([]),local('observe.py.txt',bridge,signal)]);
  signal.throwIfAborted();
  py.runPython(decoder.decode(code));
  const install=py.globals.get('install'),run=py.globals.get('run');
  return {
    version:py.runPython('sys.version.split()[0]'),
    async open(cfg){
      const src=await original({repo,sha:cfg.sha,path:cfg.path,digest:cfg.hash,signal,
        file:'finger-lengths/'+cfg.file+'.txt',timeout:14000});
      signal.throwIfAborted();
      if(src.byteLength!==cfg.bytes)throw Error('Unexpected policy length');
      const raw=decoder.decode(src);
      return {raw,init:()=>JSON.parse(install(cfg.file,raw)),
        clear:()=>py.runPython('disable_fine()'),
        play:eye=>JSON.parse(run(JSON.stringify(eye)))};
    },
    destroy(){install.destroy();run.destroy()}
  };
}
