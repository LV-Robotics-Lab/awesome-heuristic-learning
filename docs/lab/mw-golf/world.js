// MT1 / v3, Meta-World 3.1.2. The Python benchmark reads only the
// observation, termination, truncation and info.success. No dense reward.
import {fixtures} from './fixtures.js';
import {solver} from '../vendor/mj330/index.js?v=e1890acd';
import {exact} from '../jepa2265/simulation.js';
import {invoke} from '../calls.js';
import {compile} from './assets.js';

const cap=(x,a,b)=>Math.max(a,Math.min(b,x));
const at=(x,i)=>x.slice(3*i,3*i+3);
const len=([x,y,z])=>Math.sqrt(x*x+y*y+z*z);
const delta=(x,y)=>x.map((a,i)=>a-y[i]);
const id=n=>{if(n<0)throw Error('Missing model component');return n};

// Rotation.from_matrix(...).as_quat() uses scalar-last order. All inputs
// here are orthogonal physical orientations supplied by MuJoCo.
function xyzw(matrix,index){
  const a=9*index,R=(i,j)=>matrix[a+3*i+j];
  const t=R(0,0)+R(1,1)+R(2,2);
  const b=[R(0,0),R(1,1),R(2,2),t];
  const i=b.indexOf(Math.max(...b));
  const j=(i+1)%3,k=(i+2)%3;
  let q;
  if(i===3)q=[R(2,1)-R(1,2),R(0,2)-R(2,0),R(1,0)-R(0,1),1+t];
  else{
    q=[0,0,0,R(k,j)-R(j,k)];
    q[i]=1-t+2*R(i,i);q[j]=R(j,i)+R(i,j);q[k]=R(k,i)+R(i,k);
  }
  const norm=Math.sqrt(q.reduce((s,x)=>s+x*x,0));
  return q.map(x=>x/norm);
}

async function initial(task,cfg,signal){
  const res=await fetch(new URL('./'+task+'.bin',import.meta.url),{signal});
  if(!res.ok)throw Error('MT1 reset HTTP '+res.status);
  const raw=await exact(res.body.pipeThrough(new DecompressionStream('gzip')),cfg.size,cfg.sha);
  return new Float64Array(raw.buffer,raw.byteOffset,cfg.size/8);
}

export async function world(task,signal,local=false){
  if(!Object.hasOwn(fixtures.models,task))throw Error('Unknown Sawyer task');
  const cfg=fixtures.models[task];
  const [engine,rows]=await Promise.all([solver(signal),initial(task,cfg,signal)]);
  const mj=await compile(engine,cfg,fixtures.wheel,signal,local);
  try{return robot(mj,task,cfg,rows)}catch(e){mj.close();throw e}
}

function robot(mj,task,cfg,rows){
  const {model:m,data:d,renderState:v}=mj;
  const button=task==='mw-button-press-topdown',drawer=task.startsWith('mw-drawer-'),
    windowTask=task.startsWith('mw-window-'),door=task==='mw-door-open',reach=task==='mw-reach',
    peg=task==='mw-peg-insert-side',close=task.endsWith('-close'),axis=button?2:door||windowTask?0:-1;
  if(['nq','nv','nbody','ngeom','nsite','nmesh'].some(k=>cfg[k]!==m[k])||
      m.opt.timestep!==.0025||m.nmocap!==1||m.nu!==2||m.na!==0||
      rows.length!==500*cfg.columns.length)throw Error('MT1 model mismatch');
  const body=name=>id(m.bodyID(name)),site=name=>id(m.siteID(name));
  const hand=body('hand'),right=body('rightclaw'),left=body('leftclaw');
  const tips=[site('rightEndEffector'),site('leftEndEffector')];
  const targetBody=body(button?'button':drawer?'drawer_link':windowTask?'windowb_a':
    peg?'peg':door?'door_link':'obj');
  const gripper=[right,left,body('rightpad'),body('leftpad'),hand,body('right_hand')];
  const gripperShapes=[];
  for(let i=0;i<m.ngeom;i++)if(gripper.includes(m.geom_bodyid[i])){
    gripperShapes.push({i,type:m.geom_type[i],size:at(m.geom_size,i),body:m.bodyName(m.geom_bodyid[i])});
  }
  const objGeom=button||drawer||peg||windowTask?-1:id(Array.from({length:m.ngeom},(_,i)=>m.geomName(i))
    .indexOf(door?'handle':'objGeom'));
  const anchor=windowTask?site(close?'handleCloseStart':'handleOpenStart'):peg?site('pegGrasp'):-1;
  const head=peg?site('pegHead'):-1,targetSite=door||button?-1:site('goal');
  const movable=cfg.body?body(cfg.body):-1;
  const storedSite=button?-1:site('goal');
  const goal=new Float64Array(3),previous=new Float64Array(18);
  const handPos=()=>at(d.xpos,hand);
  const opening=()=>cap(len(delta(at(d.xpos,right),at(d.xpos,left)))/.1,0,1);
  const tcp=()=>{
    const a=at(d.site_xpos,tips[0]),b=at(d.site_xpos,tips[1]);
    return a.map((x,i)=>(x+b[i])*.5);
  };
  function object(){
    if(door)return at(d.geom_xpos,objGeom);
    if(anchor!==-1)return at(d.site_xpos,anchor);
    const pos=at(d.xpos,targetBody);
    if(button)pos[2]+=.193;
    if(drawer){pos[1]-=.16;if(close)pos[2]+=.05}
    return pos;
  }
  function rotation(){
    if(windowTask||drawer&&close)return [0,0,0,0];
    if(button||drawer)return d.xquat.subarray(4*targetBody,4*targetBody+4);
    if(peg)return xyzw(d.site_xmat,anchor);
    // The shared engine exposes geom rotation on its separate render data.
    // Recompute from the same qpos, leaving solver and warm start untouched.
    if(v.time!==d.time){
      v.time=d.time;v.qpos.set(d.qpos);
      invoke('mj_fwdPosition',mj.mj_fwdPosition);
    }
    return xyzw(v.geom_xmat,objGeom);
  }
  function observe(){
    const o=new Float64Array(39);
    o.set(invoke('get_endeff_pos',handPos));o[3]=invoke('opening',opening);
    o.set(invoke('_get_pos_objects',object),4);
    o.set(invoke('_get_quat_objects',rotation),7);
    o.set(previous,18);o.set(goal,36);
    previous.set(o.subarray(0,18));
    for(let i=0;i<7;i++){
      const j=i<4?i:i+32;
      o[j]=cap(o[j],cfg.lower[i],cfg.upper[i]);
      if(i<4)o[18+i]=cap(o[18+i],cfg.lower[i],cfg.upper[i]);
    }
    return o;
  }
  function reset(seed){
    const row=seed-300000;
    if(!Number.isInteger(row)||row<0||row>=500)throw Error('Use held-out seeds 300000–300499');
    const x=Float64Array.from(cfg.base),cols=cfg.columns;
    for(let i=0;i<cols.length;i++)x[cols[i]]=rows[row*cols.length+i];
    if(!x.every(Number.isFinite))throw Error("Missing MT1 reset state");
    mj.mj_resetData();
    v.time=NaN;
    m.eq_data.set(cfg.weld);d.time=cfg.time;
    let j=0;
    function restore(out){out.set(x.subarray(j,j+out.length));j+=out.length}
    previous.fill(0);restore(previous.subarray(0,11));restore(goal);
    [d.qpos,d.qvel,d.qacc_warmstart,d.ctrl,d.mocap_pos,d.mocap_quat].forEach(restore);
    if(movable>=0)restore(m.body_pos.subarray(3*movable,3*movable+3));
    if(storedSite>=0)restore(m.site_pos.subarray(3*storedSite,3*storedSite+3));
    if(j!==x.length)throw Error('Malformed reset row');
    const warm=d.qacc_warmstart.slice();
    mj.mj_forward();
    d.qacc_warmstart.set(warm);
    // reset() returns the current frame twice, unclipped. In Window Close
    // it samples the handle before forwarding the last slider assignment.
    return Float64Array.of(...previous,...previous,...goal);
  }
  function clip(raw){
    if(raw.length!==4||!raw.every(Number.isFinite))throw Error('Invalid MT1 control');
    return Float32Array.from(raw,x=>cap(Math.fround(x),-1,1));
  }
  function setXYZ(a){
    const p=d.mocap_pos;
    for(let i=0;i<3;i++)p[i]=cap(p[i]+Math.fround(a[i]*Math.fround(.01)),cfg.lo[i],cfg.hi[i]);
    d.mocap_quat.set([1,0,1,0]);
    return p.slice();
  }
  function control(a){d.ctrl[0]=a[3];d.ctrl[1]=-a[3];return d.ctrl.slice()}
  function advance(){
    for(let i=0;i<5;i++)invoke('mj_step',mj.mj_step);
    if(targetSite>=0)invoke('_set_pos_site',()=>d.site_xpos.set(goal,targetSite*3));
    invoke('mj_forward',mj.mj_forward);
    if(mj.warning())throw Error('MuJoCo warned during the Sawyer step');
  }
  function contact(){
    // This is the post-forward manifold at a decision boundary. It is
    // independent of the width-based policy and the MT1 success metric.
    // The jaw MJCF uses a 1 mm contact margin and zero gap. A positive
    // signed distance can still be a solver contact. The windows and hinge
    // also touch the eGripperBase mesh belonging to right_hand.
    const members=new Map();
    for(const [a,b,dist] of mj.contacts()){
      const x=m.geom_bodyid[a],y=m.geom_bodyid[b];
      const i=x===targetBody&&gripper.includes(y)?b:y===targetBody&&gripper.includes(x)?a:-1;
      if(i>=0&&(!members.has(i)||members.get(i).dist>dist))
        members.set(i,{i,body:m.bodyName(m.geom_bodyid[i]),dist});
    }
    return [...members.values()].sort((a,b)=>a.i-b.i);
  }
  const tracked=()=>reach?tcp():peg?at(d.site_xpos,head):object();
  function grade(){
    const point=tracked(),v=delta(point,goal);
    if(peg){v[1]*=2;v[2]*=2}
    const gap=axis>=0?Math.abs(v[axis]):len(v);
    return {gap,success:gap<=cfg.limit,point};
  }
  return {mj,model:m,data:d,goal,axis,limit:cfg.limit,startTime:cfg.time,gripperShapes,
    reset,observe,clip,setXYZ,control,advance,contact,grade,object,tracked,opening,handPos,tcp,
    close:mj.close};
}
