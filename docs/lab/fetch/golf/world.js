// Gymnasium-Robotics 1.4.3. The XML compiler and physics use MuJoCo 3.3.0.
// No frames, observations following reset, actions or answers are bundled.
import {fixtures} from './fixtures.js';
import {solver} from '../../vendor/mj330/index.js?v=e1890acd';
import {exact} from '../../jepa2265/simulation.js';
import {loadAssets} from '../wheel.js';
import {invoke} from '../../calls.js';

const point=(v,i)=>v.slice(i*3,i*3+3);
const minus=(x,y)=>x.map((v,i)=>v-y[i]);
const clamp=x=>Math.max(-1,Math.min(1,x));
const length=v=>Math.sqrt(v.reduce((s,x)=>s+x*x,0));
function angles(R,site){
  const a=site*9,cy=Math.sqrt(R[a+8]**2+R[a+5]**2),ok=cy>4*Number.EPSILON;
  return [ok?-Math.atan2(R[a+5],R[a+8]):0,
    -Math.atan2(-R[a+2],cy),ok?-Math.atan2(R[a+1],R[a]):-Math.atan2(-R[a+3],R[a+4])];
}

async function initial(task,signal){
  const cfg=fixtures.models[task],response=await fetch(new URL('./'+task+'.bin',import.meta.url),{signal});
  if(!response.ok)throw Error('Initial states HTTP '+response.status);
  const bytes=await exact(response.body.pipeThrough(new DecompressionStream('gzip')),cfg.size,cfg.sha);
  return new Float64Array(bytes.buffer,bytes.byteOffset,cfg.size/8);
}

export async function world(task,signal,local=false){
  const cfg=fixtures.models[task];
  if(!Object.hasOwn(fixtures.models,task))throw Error('Unknown robot');
  const [engine,rows]=await Promise.all([solver(signal),initial(task,signal)]);
  const meta={...fixtures.wheel,groups:fixtures.wheel[cfg.family]};
  const mj=await loadAssets(engine,meta,cfg.family,signal,local,()=>engine.load(cfg.path));
  return makeRobot(mj,task,rows);
}

export function makeRobot(mj,task,rows){
  const cfg=fixtures.models[task],pick=task==='pick',reach=task==='reach',hand=task==='hand';
  const {model:m,data:d}=mj;
  if(['nq','nv','nu','nbody','ngeom'].some(k=>cfg[k]!==m[k])||m.opt.timestep!==.002||
      rows.length!==500*cfg.columns.length||m.nmocap!==Number(!hand))throw Error('Robot setup mismatch');
  m.eq_data.set(cfg.weld);
  const goal=new Float64Array(hand?7:3);
  const site=id=>point(d.site_xpos,id);
  const object=()=>hand?d.qpos.slice(24,27):site(reach?cfg.grip:cfg.obj);
  const grip=()=>hand?point(d.xpos,m.bodyID('robot0:palm')):site(cfg.grip);

  function reset(seed){
    const row=seed-300000;
    if(!Number.isInteger(row)||row<0||row>=500)throw Error('Invalid policy golf seed');
    const start=Float64Array.from(cfg.base);
    cfg.columns.forEach((col,i)=>{start[col]=rows[row*cfg.columns.length+i]});
    mj.mj_resetData();
    d.time=cfg.time;
    let i=0;
    for(const part of [goal,d.qpos,d.qvel,d.qacc_warmstart,d.ctrl,d.mocap_pos,d.mocap_quat]){
      part.set(start.subarray(i,i+part.length));
      i+=part.length;
    }
    if(i!==start.length)throw Error('State size mismatch');
    const warm=d.qacc_warmstart.slice();
    mj.mj_forward();
    d.qacc_warmstart.set(warm);
  }
  function velocity(id){
    const [jp,jr]=invoke('mj_jacSite',()=>mj.jacSite(id));
    const project=rows=>{
      const result=new Float64Array(3);
      for(let i=0;i<3;i++){
        let sum=0;
        for(let j=0;j<m.nv;j++)sum+=rows[i*m.nv+j]*d.qvel[j];
        result[i]=sum*.04;
      }
      return result;
    };
    return [project(jp),project(jr)];
  }
  function observe(){
    // FlattenObservation visits achieved_goal, desired_goal, observation.
    if(hand){
      const item=d.qpos.subarray(24,31);
      return Float64Array.of(...item,...goal,...d.qpos.subarray(0,24),...d.qvel.subarray(0,30),...item);
    }
    const pos=grip(),obj=reach?pos:object(),[speed]=velocity(cfg.grip);
    const fields=[...obj,...goal,...pos];
    if(!reach)fields.push(...obj,...minus(obj,pos));
    fields.push(...d.qpos.subarray(13,15));
    if(!reach){
      const [objSpeed,spin]=velocity(cfg.obj);
      fields.push(...angles(d.site_xmat,cfg.obj),...minus(objSpeed,speed),...spin);
    }
    return Float64Array.of(...fields,...speed,d.qvel[13]*.04,d.qvel[14]*.04);
  }
  function clip(raw){
    if(raw.length!==(hand?20:4))throw Error('Incorrect action dimension');
    const action=Float32Array.from(raw,x=>clamp(Math.fround(x)));
    if(!action.every(Number.isFinite))throw Error('Invalid action');
    return action;
  }
  function control(action){
    if(hand){
      const limits=m.actuator_ctrlrange;
      for(let i=0;i<m.nu;i++){
        const lo=limits[2*i],hi=limits[2*i+1];
        d.ctrl[i]=Math.min(hi,Math.max(lo,(lo+hi)/2+action[i]*((hi-lo)/2)));
      }
      return d.ctrl;
    }
    if(pick)for(let i=0;i<m.nu;i++)d.ctrl[i]=d.qpos[cfg.actuators[i]]+action[3];
    // Gym multiplies a float32 subarray in place, then promotes to float64.
    for(let i=0;i<3;i++)d.mocap_pos[i]=d.xpos[cfg.wrist*3+i]+Math.fround(action[i]*Math.fround(.05));
    for(let i=0;i<4;i++)d.mocap_quat[i]=d.xquat[cfg.wrist*4+i]+(i%2?0:1);
    return d.mocap_pos;
  }
  function advance(){
    for(let j=0;j<20;j++)invoke('mj_step',mj.mj_step);
    if(!pick&&!hand){
      d.qpos[13]=d.qpos[14]=0;
      invoke('mj_forward',mj.mj_forward);
    }
  }
  function grade(o){
    // Match the benchmark quaternion convention, including the sign.
    const gap=hand?2*Math.acos(clamp(o[3]*o[10]+o[4]*o[11]+o[5]*o[12]+o[6]*o[13])):
      length(minus(o.subarray(0,3),goal));
    return {gap,success:gap<(hand?.1:.05)};
  }
  return {mj,model:m,data:d,reset,goal,observe,object,grip,clip,control,advance,grade,limit:hand?100:50,close:mj.close};
}
