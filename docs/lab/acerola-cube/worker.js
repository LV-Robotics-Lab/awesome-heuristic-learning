import {sources} from './guide.js';
import {create} from './world.js';
import {verified} from '../upstream.js';
import {exact} from '../jepa2265/simulation.js';

async function stream(name){
  const r=await fetch(new URL(name,import.meta.url));
  if(!r.ok)throw Error(name+' '+r.status);
  return r;
}
async function read(name,hash){
  return JSON.parse(new TextDecoder().decode(await verified(await (await stream(name)).arrayBuffer(),hash)));
}
async function inflate(name){
  return new Response((await stream(name)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
function geometry(m,w){
  const parts=[];
  for(let i=0;i<m.ngeom;i++){
    if(m.geom_group[i]!==1||m.geom_type[i]!==7)continue;
    const a=m.geom_dataid[i],v=m.mesh_vertadr[a]*3,f=m.mesh_faceadr[a]*3;
    parts.push({body:m.geom_bodyid[i],position:m.geom_pos.slice(3*i,3*i+3),rotation:m.geom_quat.slice(4*i,4*i+4),
      white:m.geom_rgba[4*i]>.35,points:m.mesh_vert.slice(v,v+m.mesh_vertnum[a]*3),
      faces:new Uint32Array(m.mesh_face.slice(f,f+m.mesh_facenum[a]*3))});
  }
  return {parts,core:w.core,pieces:w.pieces,homes:w.homes};
}
let env,inputs,seq,steps;
async function boot(){
  const originals=sources();
  const desc=await read('model.json','36d43aed277d57fe2bd0d1730916bd6b7f6adf902f849f298b53ce63223d9d84');
  const [wasm,pack,starts]=await Promise.all([
    inflate('../vendor/mj41/mujoco.bin').then(buffer=>verified(buffer,desc.engine)),
    stream('hands.bin').then(r=>exact(r.body.pipeThrough(new DecompressionStream('gzip')),20841643,desc.digest)),
    read('inputs.json','d446363d0a1fdbce70372855b6ad09ce4593e44314067a07b6efde5a5db587fd')
  ]);
  env=await create(desc,new Uint8Array(wasm),pack);
  inputs=starts;
  const scene=geometry(env.m,desc.world);
  const options=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,{moves:v.moves,turns:v.turns}]));
  postMessage({type:'ready',info:{scene,options,bytes:desc.bytes,raw:await originals}},scene.parts.flatMap(g=>[g.points.buffer,g.faces.buffer]));
}
function processBatch(req){
  if(req.type==='start'){
    steps?.return();seq=req.seq;
    steps=env.run(inputs[req.payload.seed],req.payload.mode);
  }
  if(req.seq!==seq||!steps)return;
  let cycles=0;
  const batch=[];
  for(let i=0;i<req.count;i++){
    const {done,value}=steps.next();
    if(done)throw Error('Incomplete simulation');
    batch.push(value);
    if(value.last){steps.return();steps=null;break}
    if(!req.untilCycle)continue;
    // A discrete change of target, grasp or face deserves a visible stop.
    // During a phase, sample only operations executed on the current tick.
    if([1,2,3,8].includes(value.pos)){value.yieldFrame=true;value.delay=72;break}
    if(value.cycleEnd)cycles++;
    if(cycles<req.cyclesPerFrame-1)continue;
    const {turn,step}=value.frame.policy;
    const focus=step===3&&turn?7:step===4?5:step===1||step===2||step===6?4:6;
    if(value.pos===focus||cycles>=req.cyclesPerFrame)break;
  }
  postMessage({type:'batch',seq,batch});
}
self.onmessage=async({data:req})=>{
  try{
    if(req.type==='boot')await boot();
    else processBatch(req);
  }catch(err){
    postMessage({type:'error',seq:req.seq,why:String(err.message||err).slice(0,260)});
  }
};
