// JS port of ljding94/backflip-hl at 246784b. MIT, see LICENSE.txt.
// Score an action from the union of ground contacts at all sixteen RK4
// evaluations. Read only the observation, step number and published pulses
// in the controller. No trajectory or answer file is used here.
import {invoke,nested} from '../calls.js';
import {randomStep,resetNoise} from './random.js';
const tau=Math.PI*2;
const trim=x=>Math.max(-1,Math.min(1,x));
const show=x=>x.toFixed(4);
const triplet=a=>Array.from(a,show).join(', ');
const line=(line,value)=>({line,value});
export function observe(d){
  const o=new Float64Array(11);
  o.set(d.qpos.subarray(1));
  for(let j=0;j<6;j++)o[j+5]=Math.max(-10,Math.min(10,d.qvel[j]));
  return o;
}
export function scoreStep(s,floor,z,angle,t){
  s.low=Math.min(s.low,angle);
  s.high=Math.max(s.high,z);
  const body=floor&~16;
  if(s.crash===null&&body){
    s.crash=t+1;
    s.geom=31-Math.clz32(body&-body);
  }
  if(s.crash!==null)return;
  let target=-tau*(s.clean+1);
  if(s.pending!==null){
    const upright=Math.abs(angle-target)<=.45&&z>=.95;
    if(upright&&t-s.pending>=62&&!s.departed){
      s.clean++;
      s.pending=null;
      target-=tau;
    }else if(!upright){
      if(floor||angle>target+.45)s.pending=null;
      else s.departed=true;
    }
  }
  if(floor){
    if(s.pending!==null&&s.departed)s.pending=null;
    if(s.inverted&&s.peak>=1.35&&Math.abs(angle-target)<=.45&&z>=.95){
      s.pending=t;
      s.departed=false;
    }
    s.peak=0;
    s.inverted=false;
  }else{
    s.peak=Math.max(s.peak,z);
    if(s.pending!==null){
      if(angle<=target-Math.PI&&s.peak>=1.35){
        s.clean++;
        s.pending=null;
        s.inverted=true;
      }
    }else if(s.previous>target+Math.PI&&target+Math.PI>=angle)s.inverted=true;
  }
  s.previous=angle;
}
export function parsePolicy(id,raw){
  // The loader checks the digest of raw, so we only decode known literals.
  if(id==='r00')return {};
  if(id==='golf'){
    const packed=raw.match(/for c in '([^']+)'/u)?.[1];
    if(packed?.length!==69)throw Error('Expected 69 motor codes');
    return {packed};
  }
  const rows=Array.from(raw.matchAll(/\((-?\d+), (-?\d+), (-?\d+)\)/g),m=>m.slice(1).map(Number));
  if(rows.length!==(id==='r01'?20:23))throw Error('Unexpected controller table');
  return {rows};
}
export function* randomPolicy(t){
  const uniform=invoke('Random',()=>randomStep(t));
  yield line(0,'seed '+t);
  const u=Array.from({length:3},()=>invoke('rng.uniform',uniform));
  yield line(1,triplet(u));
  return u;
}
export function* jumps(o,t,program,select){
  const k=invoke('Math.floor',()=>Math.floor((t+230)/320)),phase=(t+230)%320;
  yield line(1,'k '+k+' · phase '+phase);
  const count=program.packed?23:program.rows.length;
  const jump=k>0&&phase<5*count;
  yield line(2,jump?'True':'False');
  if(jump){
    const i=invoke('Math.floor',()=>Math.floor(phase/5));
    select?.(i);
    yield line(3,(i+1)+' / '+count);
    let block;
    if(program.packed){
      const packed=program.packed;
      yield line(4,'69 B · ['+(3*i)+':'+(3*i+3)+']');
      block=invoke('packed.slice',()=>packed.slice(3*i,3*i+3));
    }else{
      const pulses=program.rows;
      yield line(4,count+' × 3');
      block=pulses[i];
    }
    yield line(5,program.packed?JSON.stringify(block):block.join(', '));
    const u=program.packed?Array.from(block,c=>(invoke('ord',()=>c.charCodeAt(0))-65)/20):block.map(x=>x/20);
    yield line(6,triplet(u));
    return u;
  }
  const tilt=o[1]+k*6.2831853;
  yield line(7,show(tilt)+' rad');
  const ankle=-tilt-o[5]/4;
  yield line(8,show(ankle));
  const u=[.2,.2,invoke('clip',()=>trim(ankle))];
  yield line(9,triplet(u));
  return u;
}
export function simulate(mj,id,raw,initial=1000){
  const program=parsePolicy(id,raw);
  const {model,data:d}=mj;
  const random=id==='r00',first=random?2:10;
  const dt=4*model.opt.timestep;
  if(dt!==.008||d.qpos.length!==6||d.qvel.length!==6||d.ctrl.length!==3)throw Error('Wrong Hopper model');
  let seed,moves,s,lastMask,lastCalls,pulse=null;
  function reset(value=initial){
    seed=value;pulse=null;
    const noise=resetNoise(seed,mj.uniform);
    mj.mj_resetData(model,d);
    for(let j=0;j<6;j++){
      d.qpos[j]+=noise[j];
      d.qvel[j]+=noise[j+6];
    }
    mj.mj_forward(model,d);
    moves=lastMask=lastCalls=0;
    s={previous:d.qpos[2],low:d.qpos[2],high:d.qpos[1],pending:null,departed:false,peak:0,inverted:false,crash:null,geom:null,clean:0};
  }
  function* tick(){
    if(moves>=1000)return true;
    let u;pulse=null;
    if(random)u=yield* nested('policy',randomPolicy(moves));
    else{
      const o=invoke('observe',()=>observe(d));
      yield line(0,'θ '+show(o[1])+' rad · vx '+show(o[5])+' m/s');
      u=yield* nested('policy',jumps(o,moves,program,i=>{pulse=i}));
    }
    const command=u.map(v=>invoke('clip',()=>trim(v)));
    invoke('d.ctrl.set',()=>d.ctrl.set(command));
    yield line(first,triplet(d.ctrl));
    invoke('beginContacts',mj.begin);
    for(let j=0;j<4;j++)invoke('mj.mj_step',()=>mj.mj_step(model,d));
    invoke('mj.mj_rnePostConstraint',()=>mj.mj_rnePostConstraint(model,d));
    lastMask=invoke('mj.floorMask',()=>mj.floorMask());lastCalls=invoke('mj.calls',()=>mj.calls());
    if(lastCalls!==16)throw Error('Expected 16 RK4 evaluations per action');
    yield line(first+1,d.time.toFixed(3)+' s · '+lastCalls+' RK4');
    invoke('scoreStep',()=>scoreStep(s,lastMask,d.qpos[1],d.qpos[2],moves));
    moves++;
    yield line(first+2,moves+' / 1000 · '+s.clean);
    return moves===1000;
  }
  function metrics(){
    return {seed,moves,over:moves===1000,clean_flips:s.clean,crash_step:s.crash,crash_geom:s.geom,
      success:moves===1000?s.clean>0&&s.crash===null:null,min_angle:s.low,max_z:s.high,final_z:d.qpos[1],
      final_angle:d.qpos[2],mask:lastMask,calls:lastCalls,hold:s.pending===null?null:moves-1-s.pending,
      cause:s.crash!==null?'crash':moves!==1000?null:s.clean?'held':'no verified landing'};
  }
  reset(initial);
  return {model,data:d,mj,dt,reset,tick,metrics,pulse:()=>pulse,observation:()=>observe(d)};
}
