import {build} from './engine.js';
import {assess} from './judge.js';

let sim,seq,iterator;
async function* run({id,push}){
  const c=sim.info.cases[id];
  let before={tick:0,pose:await sim.reset(id,push),x:0,y:0,feet:[0,0],tilt:0};
  const y=[];
  for(;;){
    const {tick:cycle,row,stop,forces,nsteps,regions,pose,calls}=sim.next();
    y.push(row);
    const post={tick:cycle,pose,x:row[0],y:row[1],feet:[row[7],row[8]],
      tilt:Math.acos(Math.max(-1,Math.min(1,1-2*(row[4]**2+row[5]**2))))*180/Math.PI};
    const vx=row[94],force=cycle>125&&cycle<=130?push:0;
    const raw=row.slice(50,64),targets=row.slice(78,92);
    function event(pos,snapshot,details={},calls=[],owner='rollout'){
      return {pos,cycle,snapshot,vx,force,calls,owner,...details};
    }
    const one=(path,n=1)=>({path:'rollout › '+path,n});
    yield event(1,before,{gyro:row[16]},[one('measure')]);
    yield event(2,before);
    const path=calls.find(a=>a.path.endsWith(' › nearest'))?.path;
    if(path)yield event(3,before,{regions},[],path.slice(0,-10));
    const command={...before,raw,targets};
    yield event(4,command,{},calls);
    yield event(5,command,{peak:Math.max(...targets.map((x,i)=>Math.abs(x-row[i+64])))});
    yield event(6,command,{friction:[row[92],row[93]]});
    const after={...post,raw,targets};
    yield event(7,after,{nsteps},[one('dynamics',nsteps),one('mj_step',nsteps)]);
    yield event(8,after,{cycleEnd:!stop},[one('contacts'),...(forces?[one('contacts › mj_contactForce',forces)]:[])]);
    if(stop){
      const score=assess(y,c.task);
      yield event(9,after,{score,last:true,cycleEnd:true},[{path:'assess',n:1}],'assess');
      return;
    }
    before=after;
  }
}
self.onmessage=async({data:d})=>{
  try{
    if(d.type==='boot'){
      sim=await build(d.payload.bytes);
      const {files,visual,meshes,pieces,cases}=sim.info;
      postMessage({type:'ready',info:{files,visual,meshes,pieces,cases}});
      return;
    }
    if(d.type==='start'){seq=d.seq;iterator=run(d.payload)}
    if(seq!==d.seq||!iterator)return;
    const batch=[];
    let cycles=0;
    for(let i=0;i<d.count;i++){
      const e=(await iterator.next()).value;
      if(d.seq!==seq)return;
      if(!e)throw Error('Missing walk event');
      batch.push(e);
      if(e.last){iterator=null;break}
      if(d.untilCycle&&e.cycleEnd&&++cycles>=d.cyclesPerFrame)break;
    }
    postMessage({type:'batch',seq,batch});
  }catch(e){postMessage({type:'error',why:String(e.message||e).slice(-400),seq:d.seq})}
};
