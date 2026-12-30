// Gymnasium Robotics 1.4.3, AdroitHandRelocate-v2 and AdroitHandHammer-v2.
// Position buffers are sampled before the next forward pass, matching step().
import {exact} from '../jepa2265/simulation.js';
import {fixtures} from './fixtures.js';
import {invoke} from '../calls.js';

const clamp=x=>Math.max(-1,Math.min(1,x));
const point=(array,id)=>array.slice(3*id,3*id+3);
const minus=(a,b)=>a.map((x,i)=>x-b[i]);
const norm=v=>Math.sqrt(v.reduce((s,x)=>s+x*x,0));
const dist=(a,b)=>norm(minus(a,b));

// The three unused hammer rotation fields follow Gymnasium Robotics' Euler
// convention. Keeping them preserves all 46 observation positions.
function euler(orientation,id){
  const [w,x,y,z]=orientation.subarray(4*id,4*id+4);
  const s=2/(w*w+x*x+y*y+z*z),X=x*s,Y=y*s,Z=z*s;
  const m00=1-(y*Y+z*Z),m01=x*Y-w*Z,m02=x*Z+w*Y;
  const m10=x*Y+w*Z,m11=1-(x*X+z*Z),m12=y*Z-w*X,m22=1-(x*X+y*Y);
  const cy=Math.sqrt(m22*m22+m12*m12),ok=cy>4*Number.EPSILON;
  return [ok?-Math.atan2(m12,m22):0,-Math.atan2(-m02,cy),ok?-Math.atan2(m01,m00):-Math.atan2(-m10,m11)];
}
export async function world(mj,name,signal){
  const rec=fixtures.worlds[name],ball=name==='relocate';
  const request=await fetch(new URL(name+'.bin',import.meta.url),{signal});
  if(!request.ok)throw Error(name+' model HTTP '+request.status);
  const bytes=await exact(request.body.pipeThrough(new DecompressionStream('gzip')),rec.bytes,rec.digest);
  const path='/adroit.mjb',fs=new mj.MjVFS();
  mj.FS.writeFile(path,bytes);
  let m;
  try{m=mj.MjModel.from_binary_path(path,fs)}finally{mj.FS.unlink(path);fs.delete()}
  if(mj.mj_versionString()!=='4.2.0'||!m||m.nq!==rec.nq||m.nu!==rec.nu||m.ngeom!==rec.ng||m.opt.timestep!==.002)
    throw Error('Unexpected Adroit model or simulator');
  // A second MjData is allocated by the viewer after loading the controller.
  // Growing the WASM heap can detach a view, so copy these fixed limits once.
  const d=new mj.MjData(m),limits=m.actuator_ctrlrange.slice();
  const site=id=>point(d.site_xpos,id),obj=()=>point(d.xpos,rec.obj),palm=()=>site(rec.palm);
  const goal=()=>site(ball?rec.target:rec.goal),moving=()=>ball?obj():site(rec.target);
  function reset(layout){
    const values=rec.states[layout-1];
    if(ball){
      m.body_pos.set(values.slice(0,2),rec.obj*3);
      m.site_pos.set(values.slice(2),rec.target*3);
    }else m.body_pos[rec.board*3+2]=values[0];
    mj.mj_resetData(m,d);
    d.qpos.fill(0);d.qvel.fill(0);
    mj.mj_forward(m,d);
  }
  function observe(){
    const joints=d.qpos.subarray(0,m.nq-6),o=obj(),p=palm(),target=site(rec.target);
    return Float64Array.from(ball?
      [...joints,...minus(p,o),...minus(p,target),...minus(o,target)]:
      [...joints,...d.qvel.slice(-6).map(clamp),...p,...o,...euler(d.xquat,rec.obj),...target,clamp(d.sensordata[rec.sensor])]);
  }
  function command(raw){
    if(raw.length!==m.nu||raw.some(x=>!Number.isFinite(x)))throw Error('Invalid policy action');
    // trial.py explicitly casts to float32 before the environment scales it.
    return Float32Array.from(raw).map(clamp);
  }
  function scale(actions){
    const u=d.ctrl;
    for(let i=0;i<m.nu;i++){
      const a=limits[2*i],b=limits[2*i+1];
      u[i]=(a+b)*.5+actions[i]*((b-a)*.5);
      if(!Number.isFinite(u[i]))throw Error('Invalid actuator target');
    }
    return u;
  }
  function physics(){
    for(let i=0;i<5;i++)invoke('mj_step',()=>mj.mj_step(m,d));
    invoke('mj_rnePostConstraint',()=>mj.mj_rnePostConstraint(m,d));
  }
  function grade(){
    const o=obj(),p=palm(),target=goal(),thing=moving(),gap=dist(thing,target);
    let reward=-.1*dist(p,o);
    if(ball){
      if(o[2]>.04)reward+=1-.5*dist(p,target)-.5*gap;
      if(gap<.1)reward+=10;
      if(gap<.05)reward+=20;
    }else{
      const head=site(rec.head);
      reward-=dist(head,thing);
      reward-=10*gap;
      reward-=.01*norm(d.qvel);
      if(o[2]>.04&&head[2]>.04)reward+=2;
      if(gap<.02)reward+=25;
      if(gap<.01)reward+=75;
    }
    return {gap,reward,success:gap<(ball ? .1 : .01)};
  }
  return {model:m,data:d,goal,moving,obj,reset,observe,command,scale,physics,grade,
    close(){d.delete();m.delete()}};
}
