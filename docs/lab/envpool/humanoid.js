// Copyright 2026 Garena Online Private Limited. Apache-2.0, see LICENSE.txt.
// Single-instance port of Humanoid.__call__ and _support_torque from EnvPool.
import {invoke} from '../calls.js';
const show=(a,unit='')=>a.toFixed(3)+unit;
const values=a=>Array.from(a,x=>show(x)).join(', ');
const line=(line,value)=>({line,value});
const {max,min,PI}=Math;
const clip=(v,lo,hi)=>max(lo,min(hi,v));
const gear=[100,100,100,100,100,300,200,100,100,300,200,25,25,25,25,25,25];
export function* humanoid(d,step,{atan2,asin,sin,cos}=Math){
  const q=d.qpos.subarray(7),dq=d.qvel.subarray(6);
  const [,,height,w,x,y,z]=d.qpos,[vx,vy,vz,wx,wy,wz]=d.qvel;
  yield line(0,show(height,' m')+' · '+show(vx,' m/s'));
  const roll=atan2(2*(w*x+y*z),1-2*(x*x+y*y));
  const pitch=asin(clip(2*(w*y-z*x),-1,1));
  const yaw=atan2(2*(w*z+x*y),1-2*(z*z+y*y));
  yield line(1,values([roll,pitch,yaw])+' rad');
  const dt=.015,t=step*dt,ramp=min(1,t/.849),walk=clip((t-2)/2,0,1),run=clip((t-4)/2,0,1);
  yield line(2,values([ramp,walk,run]));
  const target=(a,b,c)=>invoke('target',()=>a+walk*(b-a)+run*(c-b));
  let cycle=-1.045/(2*PI)+2.83008*t;
  cycle+=(2.8756-2.83008)*walk*(t-2-walk);
  cycle+=(1/(22*dt)-2.8756)*run*(t-4-run);
  yield line(3,show(cycle));
  const err=vx-4.702,offset=.004554+.00307*err+.3381*(height-1.135)+.02838*(pitch+.135);
  const clock=cycle+run*clip(offset,-.045,.045), stance=.5458-.0685*run;
  yield line(4,show(clock)+' · '+show(stance));
  const phase=[clock,clock+.5].map(a=>{
    const u=a-Math.floor(a);
    return PI*(u<stance?u/stance:1+(u-stance)/(1-stance));
  });
  yield line(5,values(phase)+' rad');
  const load=phase.map(a=>clip(.5+2*sin(a+.0661*run),0,1));
  const support=load.map(a=>a/max(1,load[0]+load[1]));
  yield line(6,values(support));
  const stride=phase.map(a=>ramp*cos(a-.0647-.1515*run));
  const hip=stride.map((s,i)=>target(-.493,-.492,-.051)-target(.549,.579,.844)*s-(pitch+q[1])-(1-support[i])*target(.337,.339,.519)*(vx-.445*ramp));
  yield line(7,values(hip)+' rad');
  const lift=phase.map(a=>max(0,-sin(a+.1077-.2494*run))**(.964+.2935*run));
  const flexion=target(-.681,-.739,-.774)-run*.0341*err;
  const knee=lift.map(h=>flexion-ramp*target(1.631,1.674,2.306)*h);
  yield line(8,values(knee)+' rad');
  const lateral=support.map((s,i)=>-.0057+(i?-1:1)*((1-s)*.268*vy-(roll+q[2])));
  const lean=target(-.0178,-.0954,.076),h0=target(1.106,1.090,1.036);
  const tau=new Float64Array(17);
  const balance=(j,angle,kp,kd,reaction,sign)=>invoke('balance',()=>{
    const r=kp*(angle[0]-q[j])-kd*dq[j],l=kp*(angle[1]-q[j+4])-kd*dq[j+4];
    const extra=reaction-(r+sign*l);
    tau[j]=r+.9333*support[0]*extra;tau[j+4]=l+.9333*support[1]*sign*extra;
  });
  balance(3,lateral,149.6,4.302,332.5*roll+49.09*wx,-1);
  balance(4,[0,0],149.6,4.302,61.12*yaw+4.789*wz,-1);
  balance(5,hip,160.9,14.28,276.5*(pitch-lean)+11.22*wy,1);
  yield line(9,values([tau[5],tau[9]])+' Nm');
  for(let i=0;i<2;i++){
    const j=6+i*4;
    tau[j]=197.2*(knee[i]-q[j])-3.936*dq[j]+support[i]*(147.2*(h0-height)-17.79*vz);
  }
  yield line(10,values([tau[6],tau[10]])+' Nm');
  for(const [j,i] of [1,0,2].entries())tau[j]=-279.7*q[i]-5.429*dq[i];
  tau[0]+=279.7*.2137;
  for(let i=11;i<17;i++)tau[i]=-12*q[i]-2*dq[i];
  tau[12]+=12*.944*stride[0];tau[15]-=12*.944*stride[1];
  tau[13]+=12*.339;tau[16]+=12*.339;
  yield line(11,values(tau.slice(0,3))+' Nm');
  const u=tau.map((n,j)=>invoke('clip',()=>clip(n/gear[j],-.4,.4)));
  invoke('d.ctrl.set',()=>d.ctrl.set(u));
  yield line(12,values(d.ctrl.slice(3,7)));
}

export function center(model,d){
  const b=model.body_mass,p=d.xipos;
  let n=0,x=0;
  for(let i=0;i<model.nbody;i++){n+=b[i];x+=p[i*3]*b[i]}
  return x/n;
}

export function rewardHumanoid(model,d,x,dt,end){
  const forward=1.25*((invoke('center',()=>center(model,d))-x)/dt);
  let effort=0,contact=0;
  for(const u of d.ctrl)effort+=u*u;
  for(const f of d.cfrc_ext)contact+=5e-7*f*f;
  return Math.fround(forward+(end?0:5)-.1*effort-min(10,contact));
}
