import {boot} from './engine.js';

let session=0,engine,lastMount='',done=false,busy=false;
const send=(type,packet={},transfer=[])=>postMessage({session,type,...packet},transfer);
const own=Promise.all(['world.js','bridge.py'].map(async k=>{const r=await fetch(new URL(k,import.meta.url));if(!r.ok)throw Error('Missing '+k);return [k,await r.text()]}));
const progress=(n,total)=>send('load',{n,total});
const vec=(a,start,n)=>Array.from(a.subarray(start*n,(start+1)*n));
function visual(e){
  const m=e.world.m,geoms=[],meshes={},transfer=[];
  for(let i=1;i<m.ngeom;i++){
    const body=m.geom_bodyid[i],name=e.spec.robot[body];
    if(!body||m.geom_group[i]===3||/^gate[45]$/.test(name))continue;
    const mat=m.geom_matid[i],kind=m.geom_type[i];
    const color=mat<0?vec(m.geom_rgba,i,4):vec(m.mat_rgba,mat,4);
    if(color[3]===0&&name!=='backpack')continue;
    const mesh=m.geom_dataid[i];
    if(kind===7&&!meshes[mesh]){
      const v=m.mesh_vertadr[mesh]*3,f=m.mesh_faceadr[mesh]*3;
      const pos=m.mesh_vert.slice(v,v+m.mesh_vertnum[mesh]*3);
      const ind=m.mesh_face.slice(f,f+m.mesh_facenum[mesh]*3);
      meshes[mesh]={pos,ind};
      transfer.push(pos.buffer,ind.buffer);
    }
    geoms.push({kind,body,name,color,mesh,pos:vec(m.geom_pos,i,3),rot:vec(m.geom_quat,i,4),size:vec(m.geom_size,i,3)});
  }
  const {settings:s,conditions:c,robot}=e.spec;
  send('model',{spec:{robot,geoms,meshes,gates:s._targets,facing:s._facing,mount:c.mount,frame:s._frame,torso:s._torso}},transfer);
}
function pose(){
  const {d}=engine.world;
  const xyz=Float32Array.from(d.xpos),quat=Float32Array.from(d.xquat);
  return {xyz,quat};
}
function fail(err){send('error',{text:String(err?.message||err).slice(0,1600)})}
async function reset(msg){
  const sid=session=msg.session;
  done=false;busy=true;
  try{
    if(!engine)engine=await boot(progress);
    if(session!==sid)return;
    send('setup');
    const first=await engine.reset(msg.id,msg.test,true);
    const kind=engine.spec.conditions.mount;
    if(kind!==lastMount){
      visual(engine);
      lastMount=kind;
    }
    send('start',{first,pose:pose(),code:{...engine.sources(),...Object.fromEntries(await own)},params:engine.meta.tests[msg.test].params,
      names:engine.spec.settings.joints,tests:engine.meta.tests,meta:engine.meta.riders[msg.id]});
  }catch(err){fail(err)}finally{busy=false}
}
let queued=null;
onmessage=async({data:m})=>{
  if(m.type==='reset'){
    if(busy){queued=m;return}
    await reset(m);
    while(queued){const msg=queued;queued=null;await reset(msg)}
    return;
  }
  if(m.session!==session||busy||done||m.type!=='run')return;
  try{
    const rows=[];
    for(let i=0;i<Math.min(m.n,10)&&!done;i++){
      const current=engine.tick();
      rows.push({...current,pose:pose()});
      done=current.outcome.done;
    }
    send('rows',{rows});
  }catch(err){done=true;fail(err)}
};