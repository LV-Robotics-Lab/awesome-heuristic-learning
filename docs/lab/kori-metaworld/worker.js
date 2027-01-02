import {load,request} from './environment.js';
import {listing,policies} from './lines.js';

let suite,files,seq,cursor;

function model({model:m}){
  const parts=[],meshes={};
  for(let i=0;i<m.ngeom;i++){
    if(m.geom_group[i]>=3||!m.geom_rgba[i*4+3])continue;
    const type=m.geom_type[i],mesh=m.geom_dataid[i];
    if(type===7&&!meshes[mesh]){
      const p=m.mesh_vertadr[mesh]*3,f=m.mesh_faceadr[mesh]*3;
      meshes[mesh]={xyz:m.mesh_vert.slice(p,p+3*m.mesh_vertnum[mesh]),faces:m.mesh_face.slice(f,f+3*m.mesh_facenum[mesh])};
    }
    parts.push({i,type,mesh,size:Array.from(m.geom_size.slice(i*3,i*3+3)),body:m.bodyName(m.geom_bodyid[i])});
  }
  return {parts,meshes};
}

// mj_fwdPosition operates on the second mjData. Rendering can never change
// the contact solver's warm start or the controller's observations.
function pose({mj},parts){
  const d=mj.renderState;
  d.qpos.set(mj.data.qpos);d.time=mj.data.time;
  mj.mj_fwdPosition();
  const result=new Float32Array(12*parts.length);
  parts.forEach(({i},j)=>{
    result.set(d.geom_xpos.subarray(3*i,3*i+3),12*j);
    result.set(d.geom_xmat.subarray(9*i,9*i+9),12*j+3);
  });
  return result;
}
function* episode(world,{task,seed,version},geometry){
  const {positions}=listing(task,version,files);
  world.reset(seed,version);
  const {parts}=geometry;
  let frame=pose(world,parts),stage,action,last,obs=world.obs;
  for(let cycle=1;cycle<=500;cycle++){
    const events=[];let target;
    const trace={stack:[],events,step(marker,value){events.push({marker,owner:'tick',value})}};
    const result=world.tick(trace);
    if(trace.stack.length)throw Error('Unbalanced policy call stack');
    const changed=result.phase!==stage;
    const move=events.findIndex(e=>e.marker==='command');
    for(const [index,item] of events.entries()){
      const {file,n,marker,owner,value}=item;
      const pos=positions[marker||file+n];
      if(!pos)throw Error('Unknown policy line '+file+' '+n);
      const calls=[];
      if(item.first)calls.push({path:owner,n:1});
      if(marker==='target'){target=value;calls.push({path:'tick › clip',n:6})}
      if(index===move-1){
        action=result.action;
        stage=result.phase;
      }
      if(marker==='physics'){
        frame=pose(world,parts);
        calls.push({path:'tick › mj_step',n:5});
      }
      if(marker==='observe'){
        obs=world.obs;
        calls.push({path:'tick › mj_forward',n:1},{path:'tick › observe',n:1});
        if(task==='pick-place-wall'||task==='shelf-place')calls.push({path:'tick › observe › mj_fwdPosition',n:1});
      }
      if(marker==='grade'){
        last=result;
        calls.push({path:'tick › grade',n:1});
        if(task==='stick-push')calls.push({path:'tick › grade › force',n:1});
      }
      const event={cycle,pos,owner,calls,v:value,marker,stage,frame,action,obs,target,score:last,
        cycleEnd:marker==='grade',last:marker==='grade'&&cycle===500};
      if(cycle===1&&index===0)event.geometry=geometry;
      if(changed&&index===move-1)event.yieldFrame=true;
      yield event;
    }
  }
}

async function dispatch(d){
  if(d.type==='boot'){
    const resources=[...policies,'environment.js','actor.js','math.js'];
    [suite,files]=await Promise.all([load(),Promise.all(resources.map(async name=>{
      const response=await request(name.endsWith('.py')?'source/'+name+'.txt':name);
      return [name,await response.text()];
    })).then(Object.fromEntries)]);
    postMessage({type:'ready',info:{tasks:suite.tasks,files}});
    return;
  }
  if(d.type==='start'){
    seq=d.seq;
    const world=await suite.open(d.payload.task);
    cursor=episode(world,d.payload,model(world.mj));
  }
  if(!cursor||d.seq!==seq)return;
  const batch=[];
  for(let i=0;i<d.count;i++){
    const event=cursor.next().value;
    if(!event)throw Error('Unexpected end of Meta-World episode');
    batch.push(event);
    if(event.last){cursor=null;break}
    if(d.untilCycle&&(event.cycleEnd||event.yieldFrame))break;
  }
  postMessage({type:'batch',seq,batch});
}
// A task change can arrive while the previous asset package loads.
let queue=Promise.resolve();
self.onmessage=({data})=>{
  queue=queue.then(()=>dispatch(data)).catch(error=>postMessage({type:'error',why:error.message,seq:data.seq}));
};
