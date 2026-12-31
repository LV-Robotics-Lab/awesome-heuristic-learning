import {runtime} from '../jepa2265/source.js';
import {verified,original} from '../upstream.js';
import {entered} from '../calls.js';
import {spec} from './model.js';
import {compile,contacts,fingers,apply,reset,friction,Judge} from './physics.js';

const repo='abenoharukas/heuristic-dexhand';
export const source='https://github.com/'+repo+'/blob/'+spec.sha+'/';
const files={'bridge.py':'59c71229bb7be358c60a60e9e69eadb5de6d609f6946dd8e5bdaed7bc41c07d7','wasm.json':'aeb6cad7937b18786a1e9a0d5dd54e26fa36971981c44deca1d75ac47ec5fb60'};
const scene='scene/dex5s_baoding.xml',submitted='assets/baoding/40x50.json';
const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);

async function file(name,signal){
  const r=await fetch(new URL(name,import.meta.url),{signal});
  if(!r.ok)throw Error(name+' HTTP '+r.status);
  if(name==='hand.bin'){
    const inflated=r.body.pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(inflated).arrayBuffer());
  }
  return decode(await verified(new Uint8Array(await r.arrayBuffer()),files[name]));
}
async function preload(mj,signal){
  const keys=[...Object.keys(spec.source),...Object.keys(files),'hand.bin'];
  const [py,...loaded]=await Promise.all([runtime(),...keys.map(path=>
    spec.source[path]?original({repo,sha:spec.sha,path,file:'baoding/'+path.split('/').at(-1),
      digest:spec.source[path],signal,timeout:15000}).then(decode):file(path,signal))]);
  const data=Object.fromEntries(keys.map((path,i)=>[path,loaded[i]]));
  py.FS.mkdirTree('/baoding');
  for(const [k,v] of Object.entries(data))if(k.startsWith('src/'))py.FS.writeFile('/baoding/'+k.slice(4),v);
  globalThis.orbit_enter=entered;
  py.runPython(data['bridge.py']);
  const m=await compile(mj,data[scene],data['hand.bin']);
  const api=Object.fromEntries(['capture','prepare','advance','begin'].map(k=>[k,py.globals.get(k)]));
  return {m,api,raw:py.globals.get('raw_code'),plans:{published:data[submitted],wasm:data['wasm.json']}};
}

function localSupport(mj,m,d,p){
  const rows=[];
  contacts(d,c=>{
    const [g,h]=c.geom;
    const sphere=Math.max(g,h),other=Math.min(g,h);
    if(sphere<71||other>=71)return;
    const finger=spec.regions[other];
    if(!finger||finger==='palm')return;
    const body=m.geom_bodyid[other],pos=new Float64Array(c.pos);
    mj.mj_jac(m,d,p,null,pos,body);
    rows.push([sphere,other,finger,body,Array.from(pos),Array.from(d.geom_xpos.subarray(sphere*3,sphere*3+3)),
      Array.from(p.GetView())]);
  });
  return rows;
}

export function sense(m,d,judge){
  return {time:d.time,...fingers(m,d),regions:judge.regions,touching:judge.touching};
}

function rehearsal(mj,m,d,api,targets,n,signal){
  const check=new Judge();
  const jac=new mj.DoubleBuffer(3*m.nv);
  let supports=0;
  reset(mj,m,d);
  try{
    for(let i=0;i<n;i++){
      signal.throwIfAborted();
      const obs=sense(m,d,check);
      obs.supports=localSupport(mj,m,d,jac);
      supports+=api.capture(JSON.stringify(obs));
      apply(m,d,i<10?spec.hold:targets[Math.min(targets.length-1,i-10)]);
      for(let j=0;j<10;j++){
        friction(m,d);mj.mj_step(m,d);check.update(m,d);
      }
      if(check.drop)break;
    }
    return {...check.summary(),supports,time:d.time};
  }finally{jac.delete()}
}

export async function create(mj,signal,choice){
  const {m,api,raw,plans}=await preload(mj,signal);
  const d=new mj.MjData(m);
  try{
    const plan=plans[choice],poses=JSON.parse(plan).poses;
    const ids=Array.from({length:22},(_,i)=>m.actuator_trnid[2*i]);
    const [duration,targets]=JSON.parse(api.prepare(plan,JSON.stringify(ids)));
    const total=Math.round(duration*50);
    if(total!==60+poses.length*5)throw Error('Unexpected finger plan duration');
    const preflight=rehearsal(mj,m,d,api,targets,total,signal);
    return {m,d,api,total,preflight,poses,
      raw:raw+'\n# '+(choice==='wasm'?'Wasm search result (this gallery)':'assets/baoding/40x50.json')+'\n'+
          JSON.stringify(JSON.parse(plan),null,1),
      dispose(){for(const v of Object.values(api))v.destroy();d.delete();m.delete()}};
  }catch(e){d.delete();m.delete();throw e}
}
