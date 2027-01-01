import {pcg} from '../../air-hockey/random.js';
import {scene} from './scene.js';

export const DT=.015;
export const PUSH_AT=300;
export const PUSH_FOR=6;
export const MAX=1000;
const xyz=(n=1)=>new Float64Array(3*n);

// Pinned MuJoCo 3.3.2 C ABI. No imported script is evaluated. The module owns
// its memory. The calling code cannot submit files, strings or dynamic code.
function open(engine,model){
  const stop=()=>{throw Error('CARD simulation halted')};
  const zero=()=>0;
  const imports={a:stop,b:()=>performance.now(),c:zero,d:()=>52,e:()=>70,
    f:()=>52,g:()=>52,h:zero,i:zero,j:Date.now,k:stop,l:zero,m:zero,n:stop,o:stop,p:zero,q:zero};
  const api=new WebAssembly.Instance(engine,{a:imports}).exports;
  api.s();
  if(api.v()!==332)throw Error('Expected MuJoCo 3.3.2');
  const offset=api.u(model.byteLength);
  if(!offset)throw Error('Cannot allocate scene');
  new Uint8Array(api.r.buffer,offset,model.byteLength).set(new Uint8Array(model));
  const table=api.w(offset,model.byteLength);
  api.t(offset);
  if(!table)throw Error('Cannot load CARD scene');
  const views=new Uint32Array(api.r.buffer,table,13);
  const read=(i,n)=>new Float64Array(api.r.buffer,views[i],n);
  const d={mass:read(0,14),qpos:read(1,24),qvel:read(2,23),inertia:read(3,140),
    velocity:read(4,84),actuator:read(5,23),external:read(6,84),ctrl:read(7,17),
    center:read(8,42),body:read(9,42),rotation:read(10,56),point:read(11,3),force:read(12,3),time:0};
  return {d,reset:api.x,forward:api.y,advance:api.z};
}

function rotation(q,i){
  const [w,x,y,z]=q.subarray(4*i,4*i+4);
  return [1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),
    2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),
    2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];
}

// Match the author's displayed body transforms without calling mj_forward a
// second time. The latter would change contact feedback on the next tick.
function renderer(d){
  const renderState={qpos:new Float64Array(24),xpos:xyz(scene.ngeom),xmat:xyz(3*scene.ngeom),time:NaN};
  const {xpos,xmat}=renderState;
  function position(){
    for(const {id,offset,rot,i} of scene.shapes){
      const m=rotation(d.rotation,id);
      for(let row=0;row<3;row++){
        const j=3*row;
        xpos[3*i+row]=d.body[3*id+row]+m[j]*offset[0]+m[j+1]*offset[1]+m[j+2]*offset[2];
        for(let col=0;col<3;col++){
          xmat[9*i+j+col]=m[j]*rot[col]+m[j+1]*rot[3+col]+m[j+2]*rot[6+col];
        }
      }
    }
  }
  return {renderState,mj_fwdPosition:position};
}

function squared(v){
  let total=0;
  for(const n of v)total+=n*n;
  return total;
}

function stopInverted(d,pose){
  const vertical=i=>{
    const x=d.rotation[4*i+1],y=d.rotation[4*i+2];
    return 1-2*(x*x+y*y);
  };
  const clearance=i=>d.body[3*i+2]+vertical(i)*.1-.075;
  const pitch=vertical(1),dz=d.qpos[2]-pose.height;
  if(d.body[5]+pitch*.19-.09<.15)return 'head';
  if(Math.min(clearance(6),clearance(9))<1.005)return 'feet';
  if(pitch>-.35)return 'tilt';
  if(!(dz>-.085&&dz<.09))return 'height';
  let dot=0;
  for(let i=0;i<4;i++)dot+=pose.quat[i]*d.qpos[i+3];
  if(2*Math.acos(Math.min(1,Math.abs(dot)))>.6)return 'tilt';
  for(let i=0;i<17;i++){
    const v=d.qpos[7+i];
    if(pose.bounds[2*i]-v>.07||v-pose.bounds[2*i+1]>.07)return 'limit';
  }
  return '';
}

export function simulation({model,engine,pose}){
  const api=open(engine,model),{d}=api;
  const mass=d.mass.reduce((a,b)=>a+b,0);
  const observation=new Float64Array(348);
  const center=()=>{
    let sum=0;
    for(let i=1;i<14;i++)sum+=d.mass[i]*d.center[i*3];
    return sum/mass;
  };
  function sense(){
    // Gymnasium Humanoid-v5 omits root X/Y, world body and root wrench.
    observation.set(d.qpos.subarray(2),0);
    observation.set(d.qvel,22);
    observation.set(d.inertia.subarray(10),45);
    observation.set(d.velocity.subarray(6),175);
    observation.set(d.actuator.subarray(6),253);
    observation.set(d.external.subarray(6),270);
    return observation;
  }
  let stats,origin,previous;
  function reset(seed){
    const uniform=pcg(seed);
    const noise=Float64Array.from({length:47},()=>uniform(0,1)*.02-.01);
    api.reset();
    if(pose){
      d.qpos.set(pose.pose);
      for(let i=0;i<11;i++)d.qpos[7+i]=pose.joint[i]+(pose.shift[i]+noise[i]);
      d.qvel.set(noise.subarray(11,34));
    }else{
      for(let i=0;i<24;i++)d.qpos[i]+=noise[i];
      d.qvel.set(noise.subarray(24));
    }
    api.forward();
    d.time=0;
    previous=origin=center();
    stats={seed,steps:0,speed:0,distance:0,total:0,reward:0,effort:0,finished:false,cause:'',height:d.qpos[2]};
  }
  function force(newtons){
    d.force[1]=newtons;
    d.force[0]=d.force[2]=0;
    d.point.fill(0);
    stats.effort=newtons;
  }
  function advance(){
    if(stats.finished)throw Error('Reset this run before stepping');
    const warning=api.advance(stats.effort?1:0);
    if(warning)throw Error('MuJoCo warning '+warning);
    const x=center();
    stats.speed=(x-previous)/DT;
    previous=x;
    stats.distance=x-origin;
    stats.height=d.qpos[2];
    d.time=++stats.steps*DT;
    return stats.speed;
  }
  function evaluate(){
    const bad=pose?stopInverted(d,pose):(stats.height>1&&stats.height<2?'':'height');
    const cost=.1*squared(d.ctrl)+Math.min(10,5e-7*squared(d.external));
    stats.reward=1.25*stats.speed+(bad?0:5)-cost;
    stats.total+=stats.reward;
    stats.cause=bad;
    stats.finished=!!bad||stats.steps===MAX;
    if(!Number.isFinite(stats.total))throw Error('Invalid Humanoid return');
    return stats;
  }
  return {data:d,mj:renderer(d),model:{opt:{timestep:.003}},reset,sense,force,advance,evaluate,
    state:()=>stats};
}
