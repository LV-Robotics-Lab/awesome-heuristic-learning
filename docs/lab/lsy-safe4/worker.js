import {load} from './source.js';
import {model} from './engine.js';
import {stops} from './guide.js';
let core,seq,iter;
const shot=(s,trail)=>({pose:s.pose.slice(),vel:s.vel.slice(),quat:s.quat.slice(),phase:s.rotors.slice(),rpm:s.rpm.slice(),
  tick:s.tick,disabled:s.disabled,count:s.count,gates:s.gates,poles:s.poles,trail:new Float32Array(trail)});
function updates(scene,before,previous){
  const list=[];
  for(const k of ['gates','poles']){
    const mask=before[k]&~previous[k],nominal=k==='gates'?model.nominal:model.poles;
    for(let i=0;i<4;i++)if(mask&(1<<i)){
      const offset=scene[k].slice(i*3,i*3+3).map((v,j)=>v-nominal[i*3+j]);
      list.push({k,i,offset:Math.hypot(...offset)});
    }
  }
  return list;
}
function* run({seed,plan}){
  const {plane,next}=core.run(seed,plan);
  const trail=[],previous={gates:0,poles:0};
  while(plane.s.tick<1500){
    const before=shot(plane.s,trail);
    const changes=updates(plane.scene,before,previous);
    previous.gates=before.gates;previous.poles=before.poles;
    trail.push(...before.pose);
    const {s,d}=next(),after=shot(s,trail);
    const frame={cycle:s.tick,changes,seed,old:d.old};
    let path=d.old,changed=false;
    for(const [line,owner,v,calls] of d.events){
      if(line===116){path=d.path;changed=changes.length>0}
      yield {...frame,snapshot:before,pos:stops.indexOf(line)+1,v,owner,
        calls:calls.map(([a,b,n])=>({path:a+' › '+b,n})),path,changed};
    }
    function physics(line,snapshot,v,names,extra){
      return {...frame,snapshot,pos:stops.indexOf(line)+1,v,path,changed,owner:'step',
        calls:names.map(name=>({path:'step › '+name,n:plane.calls[name]})),...extra};
    }
    yield physics(70,before,s.applied[3],['actuate','perturb','commit']);
    yield physics(73,{...after,gates:before.gates,poles:before.poles,count:before.count,disabled:''},
      Math.max(...s.rpm),['inner','integrate']);
    yield physics(75,after,s.count,['sense'],{cycleEnd:true,last:!!s.disabled});
    if(s.disabled)return;
  }
}
self.onmessage=async({data:d})=>{
  try{
    if(d.type==='boot'){
      core=await load();postMessage({type:'ready',info:{files:{...core.files,'engine.js':await fetch(new URL('./engine.js',import.meta.url)).then(r=>r.text())}}});return;
    }
    if(d.type==='start'){seq=d.seq;iter=run(d.payload)}
    if(d.seq!==seq||!iter)return;
    const batch=[];
    for(let k=0;k<d.count;k++){
      const e=iter.next().value;
      if(!e)throw Error('Flight exceeded its time limit');
      batch.push(e);
      if(e.last){iter=null;break}
      if(d.untilCycle&&e.cycleEnd)break;
    }
    postMessage({type:'batch',batch,seq});
  }catch(e){postMessage({type:'error',why:String(e.message||e),seq:d.seq})}
};
