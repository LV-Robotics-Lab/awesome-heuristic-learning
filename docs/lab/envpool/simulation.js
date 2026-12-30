import {invoke,nested} from '../calls.js';
// Copyright 2026 Garena Online Private Limited. Apache-2.0, see LICENSE.txt.
// Single-environment port of EnvPool 1.4.0 MuJoCo v5 policies and rewards.
// The standard evaluator constructs each reset from a single seed.
import {kernels} from './kernels.js';
import {initialize} from './start.js';
import {stand,rewardStand} from './stand.js?v=gym11';
import {humanoid,center,rewardHumanoid} from './humanoid.js?v=gym11';
const {sqrt,abs,min,max,PI,fround}=Math;
const clip=(x,r=1)=>min(r,max(-r,x));
const wrap=a=>{const v=(a+PI)%(2*PI);return (v<0?v+2*PI:v)-PI};
const pair=(a,b)=>a.toFixed(4)+', '+b.toFixed(4);
const line=(i,value)=>({line:i,value});
export const START=60040000;
export const configs={
  stand:{name:'HumanoidStandup',step:5,limit:1000,anchor:'L332-L463',camera:{target:[.26,0,.79],eye:[1.53,-3.4,1.37],fit:1.05,follow:true}},
  humanoid:{name:'Humanoid',step:5,limit:1000,anchor:'L21-L128',camera:{target:[0,0,.87],eye:[1.23,-3.85,1.35],fit:1.04,follow:true}},
  reach:{name:'Reacher',step:2,limit:50,anchor:'L158-L190',camera:{target:[0,0,0],eye:[0,-.29,1.22],fit:1.18}},
  swim:{name:'Swimmer',step:4,limit:1000,anchor:'L193-L221',camera:{target:[0,0,0],eye:[0,-3.6,5.6],fit:1.22,follow:true}},
  pole:{name:'InvertedPendulum',step:2,limit:1000,anchor:'L131-L140',camera:{target:[0,0,.27],eye:[.19,-1.81,.54],fit:1.68}},
  double:{name:'InvertedDoublePendulum',step:5,limit:1000,anchor:'L143-L155',camera:{target:[0,0,.56],eye:[.34,-3.16,1.02]}}
};

function* reach(d,i,{sin,cos,atan2,acos}){
  const [s,e]=d.qpos;
  const shoulder=atan2(sin(s),cos(s)),elbow=atan2(sin(e),cos(e));
  yield line(0,pair(shoulder,elbow));
  const [,,x,y]=d.qpos,[ds,de]=d.qvel;
  yield line(1,'xy '+pair(x,y)+' · dq '+pair(ds,de));
  const cosine=(x*x+y*y-.0221)/.022;
  yield line(2,cosine.toFixed(4));
  const bend=min(3,acos(invoke('clip',()=>clip(cosine))));
  yield line(3,bend.toFixed(4)+' rad');
  const offset=atan2(.11*sin(bend),.1+.11*cos(bend));
  yield line(4,offset.toFixed(4)+' rad');
  const heading=atan2(y,x)-shoulder;
  yield line(5,heading.toFixed(4)+' rad');
  const up=invoke('wrap',()=>wrap(heading-offset)),down=invoke('wrap',()=>wrap(heading+offset));
  yield line(6,pair(up,down));
  const positive=abs(up)-abs(down)<1.71*elbow;
  yield line(7,positive?'True':'False');
  const turn=positive?up:down,fold=(positive?bend:-bend)-elbow;
  yield line(8,pair(turn,fold));
  const gain=(turn**2+fold**2+.0025)**(-.3075);
  yield line(9,gain.toFixed(5));
  const brake=invoke('sqrt',()=>sqrt(gain));
  yield line(10,brake.toFixed(5));
  const a=gain*(.388*turn+.085*fold)-brake*(.0586*ds+.0071*de);
  yield line(11,a.toFixed(5));
  const b=gain*(.325*fold+.085*turn)-brake*(.0533*de+.0071*ds);
  yield line(12,b.toFixed(5));
  const u=[a,b].map(x=>invoke('clip',()=>clip(x)));
  invoke('d.ctrl.set',()=>d.ctrl.set(u));
  yield line(13,pair(...d.ctrl));
}
function* swim(d,i,{sin}){
  const [,,yaw,neck,tail]=d.qpos,[,vy,spin]=d.qvel;
  yield line(0,'yaw '+yaw.toFixed(3)+' · vy '+vy.toFixed(3));
  const start=max(0,1-i/36),finish=max(0,(i-964)/36);
  yield line(1,pair(start,finish));
  const phase=2*PI*i/36.157+5.665-.273*start-.9391*finish;
  yield line(2,phase.toFixed(4)+' rad');
  const front=.5145*sin(phase)+.722*vy+.08811*start-9.832*finish;
  yield line(3,front.toFixed(5));
  const steering=.8926*yaw-.5155*spin-.5166*neck-2.492*tail;
  yield line(4,steering.toFixed(5));
  const rear=4.618*sin(phase-2.663)+steering+vy+.9722*start-1.802*finish;
  yield line(5,rear.toFixed(5));
  const u=[front,rear].map(x=>invoke('clip',()=>clip(x)));
  invoke('d.ctrl.set',()=>d.ctrl.set(u));
  yield line(6,pair(...d.ctrl));
}
function* pole(d){
  const [x,angle]=d.qpos,[v,w]=d.qvel;
  yield line(0,pair(x,angle)+' · '+pair(v,w));
  const u=.72*x+7*angle+.96*v+1.11*w;
  yield line(1,u.toFixed(6));
  d.ctrl[0]=invoke('clip',()=>clip(u,3));
  yield line(2,d.ctrl[0].toFixed(6));
}
function* double(d,i,{sin,cos,atan2}){
  const [x,a,b]=d.qpos;
  const s=[sin(a),sin(b)],c=[cos(a),cos(b)];
  yield line(0,'x '+x.toFixed(4)+' m · s '+pair(...s)+' · c '+pair(...c));
  const lower=atan2(s[0],c[0]),upper=atan2(s[1],c[1]);
  yield line(1,pair(lower,upper));
  const [v,w1,w2]=d.qvel.map(x=>invoke('clip',()=>clip(x,10)));
  yield line(2,'v '+v.toFixed(4)+' m/s');
  let u=-(.14356*x+.25291*v);
  yield line(3,u.toFixed(6));
  u-=2.05959*lower+6.21395*upper;
  yield line(4,u.toFixed(6));
  u-=.92724*w1+.91623*w2;
  yield line(5,u.toFixed(6));
  d.ctrl[0]=invoke('clip',()=>clip(u));
  yield line(6,d.ctrl[0].toFixed(6));
}
const controllers={stand,humanoid,reach,swim,pole,double};
export function physics(mj,key,xml,resets){
  const config=configs[key];
  const model=mj.model??mj.MjModel.from_xml_string(xml), data=mj.data??new mj.MjData(model);
  const math=mj.math??Math,{sin,cos}=math,policy=kernels(math);
  const dt=config.step*model.opt.timestep;
  const body=name=>{
    const id=mj.model?Array.from({length:model.nbody},(_,j)=>model.bodyName(j)).indexOf(name):
      mj.mj_name2id(model,mj.mjtObj.mjOBJ_BODY.value,name);
    if(id<0)throw Error('Missing MuJoCo body '+name);
    return 3*id;
  };
  const tip=key==='reach'?body('fingertip'):0, goal=key==='reach'?body('target'):0;
  const diff=k=>data.xpos[tip+k]-data.xpos[goal+k];
  const distance=()=>sqrt(diff(0)**2+diff(1)**2+diff(2)**2);
  let currentSeed,moves,score,reward,push,sign,over,perturbed;
  function reset(seed=START){
    currentSeed=seed;
    mj.mj_resetData(model,data);
    if(resets){
      // Only used by the offline comparison against local EnvPool resets.
      const start=resets[seed-START];
      if(start?.length!==model.nq+model.nv)throw new RangeError('Missing reset '+seed);
      data.qpos.set(start.slice(0,model.nq));
      data.qvel.set(start.slice(model.nq));
    }else initialize(key,seed,model,data,math.log);
    mj.mj_forward(model,data);
    moves=score=reward=push=0;sign=1;over=perturbed=false;
  }
  function kick(){
    if(key!=='double'&&key!=='pole')return;
    push=sign*(key==='pole'?12:300);
    sign*=-1;
  }
  function* tick(){
    if(over)return true;
    const x=key==='humanoid'?invoke('center',()=>center(model,data)):data.qpos[0],v=data.qvel;
    yield* nested(controllers[key].name,controllers[key](data,moves,policy));
    if(push)invoke('applyPush',()=>{data.qfrc_applied[0]=push;perturbed=true});
    for(let k=0;k<config.step;k++)invoke('mj.mj_step',()=>mj.mj_step(model,data));
    if(push)invoke('clearPush',()=>{data.qfrc_applied[0]=push=0});
    invoke('mj.mj_rnePostConstraint',()=>mj.mj_rnePostConstraint(model,data));
    // Match the evaluator's reads of xpos and site_xpos after mj_step.
    // The renderer owns a separate MjData and never modifies this state.
    moves++;
    let end=false;
    if(key==='humanoid'){
      end=data.qpos[2]<=1||data.qpos[2]>=2;
      reward=invoke('rewardHumanoid',()=>rewardHumanoid(model,data,x,dt,end));
    }else if(key==='stand'){
      reward=invoke('rewardStand',()=>rewardStand(model,data));
    }else if(key==='reach'){
      const [a,b]=data.ctrl;
      reward=fround(-invoke('distance',()=>distance())-(a*a+b*b));
    }else if(key==='swim'){
      const [a,b]=data.ctrl;
      reward=fround((data.qpos[0]-x)/dt-.0001*(a*a+b*b));
    }else if(key==='pole'){
      end=abs(data.qpos[1])>.2;
      reward=end?0:1;
    }else{
      const dx=data.site_xpos[0],y=data.site_xpos[2];
      const pos=.01*dx*dx+(y-2)**2,vel=.001*v[1]*v[1]+.005*v[2]*v[2];
      end=y<=1;
      reward=fround((end?0:10)-pos-vel);
    }
    if(!Number.isFinite(reward))throw Error('Non-finite return');
    score+=reward;
    over=end||moves===config.limit;
    yield line(key==='stand'||key==='humanoid'?13:key==='pole'?3:key==='reach'?14:7,moves+' / '+config.limit+' · '+data.time.toFixed(2)+' s');
    return over;
  }
  function observation(){
    const q=data.qpos,v=data.qvel;
    if(key==='pole')return [...q,...v];
    if(key==='swim'||key==='humanoid'||key==='stand')return [...q.slice(2),...v];
    if(key==='reach')return [cos(q[0]),cos(q[1]),sin(q[0]),sin(q[1]),q[2],q[3],v[0],v[1],diff(0),diff(1)];
    return [q[0],sin(q[1]),sin(q[2]),cos(q[1]),cos(q[2]),...v.map(x=>clip(x,10)),clip(data.qfrc_constraint[0],10)];
  }
  function outcome(){
    if(!over)return null;
    if(key==='stand'){
      const [,,h,w,x,y,z]=data.qpos;
      return h>1.05&&2*(w*y-x*z)>.8?'standing':'down';
    }
    if(key==='reach')return math.hypot(diff(0),diff(1))<=.02?'reached':'missed';
    const unhealthy=key==='humanoid'?data.qpos[2]<=1||data.qpos[2]>=2:key==='double'?data.site_xpos[2]<=1:key==='pole'&&abs(data.qpos[1])>.2;
    return unhealthy?'unhealthy':'finished';
  }
  const metrics=()=>({seed:currentSeed,score,reward,moves,over,perturbed,outcome:outcome()});
  reset();
  return {model,data,dt,reset,kick,tick,metrics,observation,distance,config};
}
