// Policy modules and their settings stay upstream. Fetch only immutable
// inputs listed in pins.js, then verify every byte before importing Python.
import {verified,original} from '../../upstream.js';
import {runtime} from '../../jepa2265/source.js';
import init from '../../vendor/mj42/init.js';
import {assets,external,sha} from './pins.js';
import {modes,valid} from './modes.js';

const repo='travisergodic/mojoco-heuristic-learning';
export const tree='https://github.com/'+repo+'/blob/'+sha+'/hl_walker/';
const decoder=new TextDecoder('utf-8',{fatal:true});
async function asset(path,signal) {
  const digest=assets[path];
  const r=await fetch(new URL(path+'?v='+digest.slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error('Walker2d asset HTTP '+r.status);
  return decoder.decode(await verified(await r.arrayBuffer(),digest));
}
async function remote(key,signal) {
  const path='hl_walker/'+key,digest=external[key];
  let bytes;
  try{
    bytes=await original({repo,sha,path,file:'walker2d-cpg/'+path,digest,signal});
  }catch(error){
    signal.throwIfAborted();
    const r=await fetch('https://api.github.com/repos/'+repo+'/contents/'+path+'?ref='+sha,
      {signal,credentials:'omit',referrerPolicy:'no-referrer',headers:{Accept:'application/vnd.github.raw+json'}});
    if(!r.ok)throw error;
    bytes=await verified(await r.arrayBuffer(),digest);
  }
  return [key,decoder.decode(bytes)];
}
export function config(method){
  return 'policies/configs/'+(method==='cpg-mpc'?modes['cpg-run']:modes[method])+'.json';
}
async function files(methods,signal){
  const configs=methods.map(config);
  const keys=Object.keys(external).filter(k=>!k.includes('/configs/')||configs.includes(k));
  return Object.fromEntries(await Promise.all(keys.map(k=>remote(k,signal))));
}
async function physics(signal){
  const r=await fetch(new URL('../../vendor/mj42/mujoco.bin',import.meta.url),{signal});
  if(!r.ok)throw Error('MuJoCo HTTP '+r.status);
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='4.2.0')throw Error('MuJoCo version mismatch');
  return mj;
}
export function world(mj,xml) {
  const model=mj.MjModel.from_xml_string(xml), data=new mj.MjData(model);
  let {qpos,qvel,ctrl}=data;
  if(model.nq!==9||model.nv!==9||model.nu!==6||model.opt.timestep!==.002)
    throw Error('Unexpected Walker2d-v5 model');
  let first=true;
  function reset(){
    mj.mj_resetData(model,data);
    ({qpos,qvel,ctrl}=data);
    first=true;
  }
  function start(input){
    reset();
    qpos.set(input.subarray(0,9));
    qvel.set(input.subarray(9,18));
    mj.mj_forward(model,data);
    first=false;
  }
  function advance(input,live){
    if(!qpos.byteLength)({qpos,qvel,ctrl}=data);
    if(first){
      qpos.set(input.subarray(0,9));
      qvel.set(input.subarray(9,18));
      first=false;
    }
    ctrl.set(input.subarray(18,24));
    for(let frame=0;frame<4;frame++)mj.mj_step(model,data);
    if(live)mj.mj_rnePostConstraint(model,data);
    input.set(qpos);
    input.set(qvel,9);
  }
  return {mj,model,data,start,reset,advance};
}
function using(proxy,callback){
  const view=proxy.getBuffer('f64');
  try{callback(view.data)}finally{view.release()}
}
export async function open(signal,methods=Object.keys(modes)){
  const [py,mj,code,bridge,walker,xml]=await Promise.all([
    runtime(),physics(signal),files(methods,signal),asset('bridge.py',signal),
    asset('walker2d_v5.py.txt',signal),asset('walker2d_v5.xml',signal)
  ]);
  signal.throwIfAborted();
  const live=world(mj,xml),plan=world(mj,xml);
  const stats={moves:0,privateSteps:0,candidates:0};
  let inspect=null;
  globalThis.cpg_model=Array.from(live.model.qpos0);
  globalThis.cpg_start=buf=>using(buf,v=>{
    live.start(v);
    stats.moves=stats.candidates=stats.privateSteps=0;
    inspect?.('reset',v,stats);
  });
  globalThis.cpg_move=buf=>using(buf,v=>{
    live.advance(v,true);
    stats.moves++;
    inspect?.('step',v,stats);
  });
  // Keep the current decision in memory. Each private record holds the
  // starting state, clipped command, base gait, and candidate adjustment.
  const attempt=new Float64Array(108*36);
  let horizon=0;
  globalThis.cpg_plan=buf=>{
    if(buf==null){horizon=0;plan.reset();stats.candidates++;return}
    using(buf,v=>{
      attempt.set(v,36*horizon++);
      plan.advance(v,false);
    });
    stats.privateSteps++;
  };
  py.FS.mkdirTree('/hl_walker/policies/configs');
  for(const [path,text] of Object.entries(code))py.FS.writeFile('/hl_walker/'+path,text);
  py.FS.writeFile('/walker2d_v5.py',walker);
  py.runPython("import sys\nsys.path.insert(0, '/')");
  py.runPython(bridge,{filename:'/cpg_bridge.py'});
  const [begin,resume,reference,metadata,teacher]=['begin','resume','reference','metadata','teacher'].map(name=>py.globals.get(name));
  function checked(method,seed,fn){
    if(!methods.includes(method))throw Error('Unknown Walker2d controller');
    return JSON.parse(fn(modes[method],valid(seed)));
  }
  return {live,code,walker,xml,metadata:JSON.parse(metadata()),stats,
    watch(fn){inspect=fn},
    projection(){return {q:Array.from(plan.data.qpos),speed:plan.data.qvel[0],samples:attempt.slice(0,horizon*36)}},
    controls(method,states){
      const proxy=teacher(modes[method],new Uint8Array(states.buffer));
      const view=proxy.getBuffer('f32');
      try{return view.data.slice()}finally{view.release();proxy.destroy()}
    },
    begin:(method,seed)=>checked(method,seed,begin),
    next:()=>JSON.parse(resume()),
    reference:(method,seed)=>checked(method,seed,reference)};
}
