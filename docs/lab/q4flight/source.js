import {acroHooks} from './acro-hooks.js';
import {acceptance} from './acceptance.js';
import {repo,sha,files} from './pins.js?v=acro1';
import {verified} from '../upstream.js';
import {instrumentAudit} from './audit.js';
import {attach} from './observe.js?v=acro1';

const github='https://raw.githubusercontent.com/'+repo+'/'+sha+'/';
const mirror='https://cdn.jsdelivr.net/gh/'+repo+'@'+sha+'/';
const tests=['scripts/tune-circuit.mjs','tests/verify-circuit.mjs'];
const jsURL=s=>URL.createObjectURL(new Blob([s],{type:'text/javascript'}));

async function get(path){
  for(const base of [github,mirror]){
    try{
      const r=await fetch(base+path,{signal:AbortSignal.timeout(14000),credentials:'omit',referrerPolicy:'no-referrer'});
      if(!r.ok)throw Error('HTTP '+r.status);
      const bytes=await verified(await r.arrayBuffer(),files[path].digest);
      return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    }catch(e){
      if(base===mirror)throw Error(path+' · '+e.message);
    }
  }
}

function untype(path,source){
  const ranges=files[path].erase||[];
  const out=source.split('');
  for(let i=0;i<ranges.length;i+=2)out.fill(' ',ranges[i],ranges[i+1]);
  return out.join('');
}

// Build a closed dependency graph in a dedicated worker. Every input is fixed
// by path and hash. Type erasure leaves line numbers and all expressions intact.
export async function load(progress,withAudit=false,fast=false){
  const sources={},urls={},generated=[];
  const paths=Object.keys(files).filter(p=>withAudit||!tests.includes(p));
  const queue=paths.slice();
  const fetchOne=async()=>{
    while(queue.length){
      const path=queue.shift(); sources[path]=await get(path);
      progress?.(Object.keys(sources).length,paths.length);
    }
  };
  await Promise.all([fetchOne(),fetchOne(),fetchOne()]);
  function resolve(path,spec){
    if(spec==='three')return new URL('./math188.js',import.meta.url).href;
    if(spec==='@mujoco/mujoco')return new URL('./mj.js',import.meta.url).href;
    const file=new URL(spec,'https://local.invalid/'+path).pathname.slice(1);
    if(!Object.hasOwn(sources,file))throw Error('Unexpected module '+file);
    return make(file);
  }
  function make(path){
    if(Object.hasOwn(urls,path))return urls[path];
    const clean=untype(path,sources[path]);
    const observed=acceptance(path,acroHooks(path,attach(path,clean)));
    const code=instrumentAudit(path,observed,fast).replace(/\bfrom\s*'([^']+)'/g,
      (_,spec)=>"from '"+resolve(path,spec)+"'");
    const url=jsURL(code+'\n//# sourceURL=q4/'+path+'\n');
    generated.push(url);urls[path]=url;return url;
  }
  const read=path=>import(make(path));
  const sim=key=>read('src/sim/'+key+'.ts');
  const [air,course,policy,physics,frame,errors,flight,check]=await Promise.all([
    sim('airframe'),sim('course'),sim('circuit'),sim('mujoco'),sim('gate'),read('tests/audit.mjs'),sim('flight'),sim('ring-check')
  ]);
  if(physics.version!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  return {sources,air,course,policy,physics,frame,errors,flight,check,
    acro:()=>read('tests/verify-mujoco.mjs'),tune:()=>read(tests[0]),verify:()=>read(tests[1]),
    close(){for(const u of generated)URL.revokeObjectURL(u)}};
}
