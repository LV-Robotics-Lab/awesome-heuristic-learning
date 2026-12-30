import {invoke,nested} from '../calls.js';
// Copyright 2026 Garena Online Private Limited. Apache-2.0, see LICENSE.txt.
// EnvPool supplies the original scene, initial state and NumPy program.
// The browser generates the entire episode from the selected reset seed.
import {kernels} from './kernels.js';
import {START,initialize} from './start.js';
import {hopper,walker} from './legs.js';
import {gallop} from './cheetah.js?v=paths';
import {trot,pusher,points} from './articulated.js';
const controllers={hopper,walker,stride:gallop,trot,pusher};
const {abs,min,max,fround}=Math;
const clip=x=>min(10,max(-10,x));
const show=a=>Array.from(a,v=>v.toFixed(3)).join(', ');

export function create(key,mj){
  const {math}=mj,policy=kernels(math);
  const {data:d,model}=mj;
  const {qpos:q,qvel:v}=d;
  const control=controllers[key];
  const arm=key==='pusher',ant=key==='trot',run=key==='stride';
  const step=run||ant||arm?5:4;
  const limit=arm?100:1000,dt=step*model.opt.timestep;
  const observe=()=>arm?[...q.subarray(0,7),...v.subarray(0,7),...points(d)]:
    ant?[...q.subarray(2),...v]:[...q.subarray(1),...(run?v:v.map(clip))];
  function distance(i,j) {
    const p=invoke('points',()=>points(d)),x=p[i]-p[j],y=p[i+1]-p[j+1],z=p[i+2]-p[j+2];
    return Math.sqrt(x*x+y*y+z*z);
  }
  function healthy(){
    if(ant)return q[2]>=.2&&q[2]<=1;
    if(key==='walker')return q[1]>=.8&&q[1]<=2&&abs(q[2])<=1;
    if(key==='hopper')return q[1]>.7&&abs(q[2])<.2&&q.subarray(2).every(x=>abs(x)<100)&&v.every(x=>abs(x)<100);
    return true;
  }
  function outcome(){
    if(arm){
      const [,,,px,py,,gx,gy]=points(d);
      return math.gap_length(gx-px,gy-py)<=.08?'pushed':'missed';
    }
    if(ant)return healthy()&&1-2*(q[4]**2+q[5]**2)>.5?'finished':'unhealthy';
    if(key==='stride')return math.phase_cos(q[2])<=.5?'flipped':v[0]>1?'finished':'stalled';
    return healthy()?'finished':'unhealthy';
  }
  let seed,moves,reward,score,over;
  function reset(s) {
    seed=Number.isInteger(s)&&s>=START&&s<START+256?s:START;
    mj.mj_resetData();
    initialize(key,seed,model,d,math.log);
    mj.mj_forward();
    moves=score=reward=0;over=false;
  }
  function* tick(){
    if(over)return true;
    const cmd=yield* nested(control.name,control(d,moves,policy));
    invoke('d.ctrl.set',()=>d.ctrl.set(cmd));
    yield {line:7,value:show(cmd)};
    const x=ant?d.xpos[3]:q[0];
    for(let k=0;k<step;k++)invoke('mj.mj_step',()=>mj.mj_step());
    invoke('mj.mj_rnePostConstraint',()=>mj.mj_rnePostConstraint());
    const speed=((ant?d.xpos[3]:q[0])-x)/dt;
    const gap=arm?invoke('distance',()=>distance(3,6)):null;
    yield {line:8,value:arm?gap.toFixed(5)+' m':speed.toFixed(6)+' m/s'};
    let energy=0;
    for(let j=0;j<cmd.length;j++)energy+=cmd[j]*cmd[j];
    const ok=invoke('healthy',()=>healthy()),bonus=run?0:+ok,penalty=run?.1:ant?.5:.001;
    let contact=0;
    if(ant)for(const f of d.cfrc_ext){
      const u=min(1,max(-1,f));
      contact+=.0005*u*u;
    }
    reward=fround(arm?-.1*energy-gap-.5*invoke('distance',()=>distance(3,0)):speed+bonus-penalty*energy-contact);
    moves++;score+=reward;
    over=moves===limit||!ok;
    yield {line:9,value:reward.toFixed(6)};
    return over;
  }
  reset();
  const metrics=()=>({seed,moves,reward,score,over,outcome:over?outcome():null});
  return {mj,model,data:d,tick,reset,observation:observe,metrics,dt};
}

const scenes={
  hopper:{anchor:'L465-L518',target:[0,0,1.05],eye:[.74,-3.37,1.62],fit:1.08,planar:true,follow:true},
  walker:{anchor:'L807',target:[0,0,.94],eye:[1.02,-3.25,1.78],fit:1.08,planar:true,follow:true},
  pusher:{anchor:'L224-L329',target:[.30,-.27,-.155],eye:[.76,-1.13,1.37],fit:1.22},
  stride:{anchor:'L683-L804',target:[.1,0,.55],eye:[.65,-2.65,.98],fit:1.17,follow:true,planar:true},
  trot:{anchor:'L520-L680',target:[0,0,.42],eye:[1.45,-3.4,2.05],follow:true}
};

export function variant(key,mj,raw,t,upstream,guide){
  const sim=create(key,mj);
  const {anchor,...camera}=scenes[key];
  function readout(){
    const {score,outcome,moves}=sim.metrics();
    let primary;
    if(key==='pusher'){
      const [,,,px,py,,gx,gy]=points(sim.data);
      const gap=100*mj.math.hypot(px-gx,py-gy);
      primary=[outcome==='pushed'?t('Reached','已推到'):outcome==='missed'?t('Missed','未达标'):t('Scored gap','计分间距'),gap.toFixed(2)+' cm'];
    }else if(outcome==='unhealthy')primary=[t('Fell at step','跌倒步数'),String(moves)];
    else primary=[t('Forward speed','前进速度'),sim.data.qvel[0].toFixed(2)+' m/s'];
    return [primary,[t('Return','累计奖励'),score.toFixed(4)]];
  }
  camera.scene=key==='stride'?'cheetah':key;
  return {...sim,...guide(key,t),camera,raw,readout,source:upstream+anchor,detail:()=>({pool:sim.metrics()})};
}
