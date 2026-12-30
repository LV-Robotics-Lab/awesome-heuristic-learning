// Gymnasium Robotics 1.4.3. The policy receives the complete GoalEnv observation.
import {fixtures} from './fixtures.js';
import {model} from './assets.js';
import {invoke} from '../calls.js';

const point=(v,i)=>v.slice(i*3,i*3+3);
const minus=(x,y)=>x.map((v,i)=>v-y[i]);
const clamp=x=>Math.max(-1,Math.min(1,x));
const length=v=>Math.sqrt(v.reduce((s,x)=>s+x*x,0));

function mat2euler(R,site){
  const a=site*9,cy=Math.sqrt(R[a+8]**2+R[a+5]**2),ok=cy>4*Number.EPSILON;
  return Float64Array.of(ok?-Math.atan2(R[a+5],R[a+8]):0,
    -Math.atan2(-R[a+2],cy),ok?-Math.atan2(R[a+1],R[a]):-Math.atan2(-R[a+3],R[a+4]));
}

export async function world(mj,task,signal,local=false){
  const cfg=fixtures.worlds[task],pick=task==='pick';
  const m=await model(mj,cfg.xml,signal,local);
  if(mj.mj_versionString()!=='4.2.0'||m.nq!==22||m.nv!==21||m.nu!==cfg.actuators.length||
      m.ngeom!==24||m.nmocap!==1||m.neq!==1||m.opt.timestep!==.002)throw Error('Incompatible Fetch model');
  // The environment initializes the mocap weld before taking the warm-start pose.
  m.eq_data.set(cfg.weld);
  const d=new mj.MjData(m),jacp=new mj.DoubleBuffer(m.nv*3),jacr=new mj.DoubleBuffer(m.nv*3);
  let goal;
  const site=id=>point(d.site_xpos,id);
  const object=()=>site(cfg.obj),hand=()=>site(cfg.grip);
  function reset(layout){
    const record=cfg.starts[layout-1];
    goal=Float64Array.from(record.slice(2));
    mj.mj_resetData(m,d);
    d.time=cfg.time;
    d.qpos.set(cfg.qpos);d.qvel.set(cfg.qvel);
    d.qpos.set(record.slice(0,2),cfg.objectIndex);
    mj.mj_forward(m,d);
  }
  function velocity(id){
    invoke('mj_jacSite',()=>mj.mj_jacSite(m,d,jacp,jacr,id));
    const v=d.qvel;
    const project=buffer=>{
      const rows=buffer.GetView(),result=new Float64Array(3);
      for(let i=0;i<3;i++){
        let sum=0;
        for(let j=0;j<m.nv;j++)sum+=rows[i*m.nv+j]*v[j];
        result[i]=sum*.04;
      }
      return result;
    };
    return [project(jacp),project(jacr)];
  }
  function observe(){
    const grip=hand(),obj=object(),[gripVel]=velocity(cfg.grip),[objVel,spin]=velocity(cfg.obj);
    return {observation:Float64Array.from([...grip,...obj,...minus(obj,grip),...d.qpos.slice(13,15),
      ...mat2euler(d.site_xmat,cfg.obj),...minus(objVel,gripVel),...spin,...gripVel,
      ...d.qvel.slice(13,15).map(x=>x*.04)]),achieved_goal:obj,desired_goal:goal.slice()};
  }
  function prepare(raw){
    if(raw.length!==4||!raw.every(Number.isFinite))throw Error('Invalid Fetch action');
    const a=Float64Array.from(raw,clamp);
    return [a[0]*.05,a[1]*.05,a[2]*.05,1,0,1,0,pick?a[3]:0,pick?a[3]:0];
  }
  function fingers(ctrl){
    for(let i=0;i<m.nu;i++)d.ctrl[i]=d.qpos[cfg.actuators[i]]+ctrl[7+i];
    return Array.from(d.ctrl);
  }
  function mocap(ctrl){
    const p=d.xpos,q=d.xquat;
    for(let i=0;i<3;i++)d.mocap_pos[i]=p[cfg.wrist*3+i]+ctrl[i];
    for(let i=0;i<4;i++)d.mocap_quat[i]=q[cfg.wrist*4+i]+ctrl[3+i];
    return d.mocap_pos.slice();
  }
  function advance(){
    for(let i=0;i<20;i++)invoke('mj_step',()=>mj.mj_step(m,d));
  }
  function callback(){
    if(!pick){
      d.qpos[13]=0;d.qpos[14]=0;
      invoke('mj_forward',()=>mj.mj_forward(m,d));
    }
  }
  function grade(obs){
    const gap=length(minus(obs.achieved_goal,obs.desired_goal));
    return {gap,reward:gap>.05?-1:0,success:gap<.05};
  }
  return {model:m,data:d,reset,observe,prepare,fingers,mocap,advance,callback,grade,hand,object,
    close(){jacp.delete();jacr.delete();d.delete();m.delete()}};
}
