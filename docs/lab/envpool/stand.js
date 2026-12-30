// Copyright 2026 Garena Online Private Limited. Apache-2.0, see LICENSE.txt.
// Single-instance port of the HumanoidStandup controller in EnvPool 1.4.0.
import {invoke} from '../calls.js';
const {max,min}=Math;
const clip=(x,lo,hi)=>max(lo,min(hi,x)),motor=x=>invoke('motor',()=>clip(x,-.4,.4));
const fmt=x=>x.toFixed(3),values=a=>Array.from(a,fmt).join(', ');
const trace=(line,value)=>({line,value});
export function* stand(d,step,{atan2,asin,sin,cos}=Math){
  const t=step-15;
  yield trace(0,'t = '+t);
  if(t<0){
    const preload=[.095,0,0,0,0,.04,.075,0,0,.04,.075,-.03,0,-.015,.03,0,-.015];
    invoke('d.ctrl.set',()=>d.ctrl.set(preload));
    yield trace(1,values(preload.slice(0,7)));
    return;
  }
  const [,,height,w,x,y,z]=d.qpos,[vx,vy,,wx,wy,wz]=d.qvel;
  const q=d.qpos.subarray(7),dq=d.qvel.subarray(6);
  yield trace(2,fmt(height)+' m · '+fmt(vx)+' m/s');
  const up=2*(w*y-x*z),bank=2*(w*x+y*z),incline=2*(x*x+y*y)-1;
  const fx=2*(x*z+w*y),fy=2*(y*z-w*x);
  yield trace(3,values([up,bank,incline]));
  const ramp=(start,duration)=>invoke('ramp',()=>clip((t-start)/duration,0,1));
  const blend=ramp(29.886,15.623);
  yield trace(4,fmt(blend));
  let rise;
  if(blend<1){
    const curl=ramp(1.7959,11.468),thrust=ramp(14.31,8.9373);
    const extend=ramp(15.616,11.022),brace=ramp(11.782,3.6146);
    yield trace(5,values([curl,thrust,extend,brace]));
    const waist=-.082639-1.3308*curl+1.5026*thrust,tilt=atan2(incline,up)+.73*q[1];
    const hip=-2.777+thrust*(5.6009+.24704*tilt-.25428*wy-.046747*(vx*fx+vy*fy));
    rise=[2*(waist-q[1]-.08*dq[1]),-3.1537*q[0]-.14717*dq[0],-2.1025*q[2]-.084098*dq[2]];
    const set=(j,target,k,b)=>invoke('set',()=>rise[j]=k*(target-q[j]-b*dq[j]));
    for(const s of [1,-1]){
      const j=s===1?3:7,i=s===1?11:14;
      const knee=.76079-4.3234*curl+6.425*extend-s*1.1938*bank;
      set(j,.5108-.1475*thrust,2.4256,.04);
      set(j+1,-.10212+.25913*thrust-s*.44754*bank,.89336,.05);
      set(j+2,hip,.64288,.035);set(j+3,knee,.96523,.035);
      set(i,-s*(1.0053+.047781*brace),1,.065);
      set(i+1,-.081865-.78797*brace,1,.058);set(i+2,-.9*brace,1,.045);
    }
    rise=rise.map(motor);
    yield trace(6,values(rise.slice(0,7)));
    if(blend===0){
      invoke('d.ctrl.set',()=>d.ctrl.set(rise));
      yield trace(7,values(rise.slice(0,3)));
      return;
    }
  }
  const roll=atan2(bank,up),pitch=asin(clip(incline,-1,1)),yaw=atan2(fy,fx);
  const forward=vx*cos(yaw)+vy*sin(yaw),lateral=vy*cos(yaw)-vx*sin(yaw);
  yield trace(8,values([roll,pitch,yaw])+' rad');
  const phase=(t-55)*.37649+.29767,tall=ramp(100,96);
  const load=[1,-1].map(s=>clip(.5+1.8012*s*sin(phase),0,1));
  yield trace(9,values(load));
  const a=[2.1009*(-.48086-.14*tall-q[1])-.086*dq[1],-2*q[0]-.082*dq[0],-2*q[2]-.08*dq[2]];
  for(const s of [1,-1]){
    const j=s===1?3:7,i=s===1?11:14,support=load[s===1?0:1],swing=1-support;
    let knee=.034847+.19*tall-.99972*max(0,-s*sin(phase+.077725));
    let hip=-.14693+.1*tall-.96159*(pitch+q[1])+.21506*knee;
    hip-=.89631*swing*forward;
    hip-=(.10248-.088*tall)*s*cos(phase);
    const spread=-.042446+.064*tall+s*(.38998*swing*lateral-1.5789*(roll+q[0]));
    a[j]=1.65*(-.1863-q[j])-.051*dq[j]+s*.07*wx;
    a[j+1]=2.1451*(spread-q[j+1])-.10056*dq[j+1];
    a[j+2]=.49454*(hip-q[j+2])-.023983*dq[j+2];
    knee+=ramp(165,90)*(.17*support);
    a[j+3]=.9948*(knee-q[j+3])-.032524*dq[j+3];
    a[i]=-.60064*s-q[i]-.065*dq[i];
    a[i+1]=.0088436-q[i+1]-.058*dq[i+1];
    a[i+2]=-.90442-q[i+2]-.045*dq[i+2];
  }
  yield trace(10,values(a.slice(3,7)));
  const lateralError=2.7713*roll+.71473*wz-(a[4]-a[8]);
  const forwardError=.92919*(pitch-.062297-.088*tall)+.068155*wy-(a[5]+a[9]);
  a[4]+=.55927*load[0]*lateralError;a[8]-=.55927*load[1]*lateralError;
  a[5]+=.56445*load[0]*forwardError;a[9]+=.56445*load[1]*forwardError;
  const walk=a.map(motor);
  yield trace(11,values([walk[4],walk[5],walk[8],walk[9]]));
  const u=blend<1?walk.map((v,i)=>(1-blend)*rise[i]+blend*v):walk;
  invoke('d.ctrl.set',()=>d.ctrl.set(u));
  yield trace(12,values(u.slice(0,7)));
}

export function rewardStand(model,d){
  let effort=0,impact=0;
  for(const u of d.ctrl)effort+=.1*u*u;
  for(const f of d.cfrc_ext)impact+=5e-7*f*f;
  return Math.fround(d.qpos[2]/model.opt.timestep+1-effort-min(10,impact));
}
