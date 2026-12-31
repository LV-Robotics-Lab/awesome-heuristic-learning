// Lv.3 "graceful" from ottoctrl/zero-nn-humanoid under MIT.
// The evaluation harness and the controller have different observations.
import {invoke} from '../calls.js';
import {info} from './original.js';
import {blend,clamp,observe,pair,parameters,saturate,supports,wrist,zeros} from './policy.js';

const k=parameters('lv3_graceful').params;
export const speeds=[.4,.6,.8,1,1.2];
export const emptyState=()=>({clock:0,yaw_ref:0,slope_p:0,slope_r:0,rough:0,vx_f:0,vy_f:0,wz_f:0,arm_f:0});

function generator(seed){
  // NumPy default_rng (PCG64). The two integers for each seed come from
  // SeedSequence in prepare.py, before the first random number is drawn.
  let [state,increment]=info.seeds[seed].map(BigInt);
  return ()=>{
    state=BigInt.asUintN(128,state*47026247687942121848144207491837523525n+increment);
    const word=BigInt.asUintN(64,(state>>64n)^state),r=state>>122n;
    const out=BigInt.asUintN(64,(word>>r)|(word<<(64n-r)));
    return Number(out>>11n)/9007199254740992;
  };
}

export function sample(d,options){
  const {mode,trial,dv}=options,i=trial-1,omni=mode==='omni',n=omni?32:64;
  const random=generator(omni?7777:4200+Math.round(100*dv));
  // The release draws every row of q0, then every row of qvel.
  for(let row=0;row<n;row++)for(let j=0;j<29;j++){
    const x=(random()-.5)*.05;
    if(row===i)d.qpos[7+j]+=x;
  }
  for(let row=0;row<=i;row++)for(let j=0;j<35;j++){
    const x=(random()-.5)*.08;
    if(row===i)d.qvel[j]=x;
  }
}
export function impulse(vel,step,{trial,dv}){
  const angle=(Math.PI*2/64)*(trial-1)+(step===2500?.75*Math.PI:0);
  const delta=[dv*Math.cos(angle),dv*Math.sin(angle)];
  vel[0]+=delta[0];vel[1]+=delta[1];
  return delta;
}
export function omniSchedule(t){
  if(t<2.6)return [1.3,0,0,0];
  if(t<5)return [1.05,0,.72,1];
  if(t<7.4)return [1.05,0,-.72,2];
  if(t<9.4)return [0,.5,0,3];
  if(t<11.4)return [0,-.5,0,4];
  if(t<13)return [0,0,0,5];
  return [-.6,0,0,6];
}
function wrap(a){
  const u=a+Math.PI,cycle=2*Math.PI;
  const x=u%cycle;
  return (x<0?x+cycle:x)-Math.PI;
}

export function* graceful(p,v,t,dt,s,[vxC,vyC,wzC]){
  // No root x, y or z enters the controller. The harness below checks
  // absolute height separately, after both MuJoCo steps.
  const {q,dq,roll,pitch,yaw,vx,vy,wx,wy,wz}=invoke('observe',()=>observe(p,v));
  yield ['attitude',vx,vy,pitch];
  const {ramp,X,Y,W,eyaw,ex,ey,ew}=invoke('filterCommand',()=>{
    const a=Math.min(1,dt/.28);
    s.vx_f+=a*(vxC-s.vx_f);s.vy_f+=a*(vyC-s.vy_f);s.wz_f+=a*(wzC-s.wz_f);
    const ramp=Math.min(1,t/Math.max(.05,k.t_ramp));
    const X=s.vx_f*ramp,Y=s.vy_f*ramp,W=s.wz_f*ramp;
    s.yaw_ref=invoke('wrap',()=>wrap(s.yaw_ref+dt*W));
    const eyaw=clamp(invoke('wrap',()=>wrap(yaw-s.yaw_ref)),-.45,.45);
    s.yaw_ref=invoke('wrap',()=>wrap(yaw-eyaw));
    const ex=vx-k.v_ff_gain*X,ey=vy-k.vy_ff_gain*Y,ew=wz-W;
    return {ramp,X,Y,W,eyaw,ex,ey,ew};
  });
  yield ['filter',X,Y,W];
  const mag=Math.sqrt(X*X+1.6*Y*Y+.35*W*W),error=Math.sqrt(ex*ex+ey*ey);
  const amp=Math.max(clamp(Math.max(mag/.14,error/.28),0,1),Math.abs(vxC)+Math.abs(vyC)+Math.abs(wzC)>.05?ramp:0);
  const boost=clamp((error-.35)*.65,0,.45);
  const freq=clamp(k.freq_hz+k.freq_v_gain*(mag-1.1)+boost,1.05,2.15);
  s.clock=(s.clock+dt*freq)%1;
  yield ['cadence',freq,boost];
  const {phase,support}=invoke('supports',()=>supports(s.clock,k.stance_frac,k.sup_sharp,k.sup_phi,amp));
  yield ['phase',...support];
  const {legs,h,dh}=invoke('legHeight',()=>{
    const legs=pair((i,j)=>{
      const a1=pitch+q[j],a2=a1+q[j+3],cRoll=Math.cos(roll+q[j+1]);
      const h=.1027*Math.cos(pitch)*Math.cos(roll)+(.3366*Math.cos(a1)+.3176*Math.cos(a2))*cRoll+.035;
      const dh=-(.3366*Math.sin(a1)*(wy+dq[j])+.3176*Math.sin(a2)*(wy+dq[j]+dq[j+3]));
      const footP=a2+q[j+4],footR=roll+q[j+1]+q[j+5];
      const fp=wy+dq[j]+dq[j+3]+dq[j+4],fr=wx+dq[j+1]+dq[j+5];
      const flat=support[i]*Math.exp(-.5*(fp/1.2)**2-.5*(fr/1.2)**2);
      return {h,dh,footP,footR,flat};
    });
    const sum=Math.max(.001,support[0]+support[1]),w0=support[0]/sum,w1=support[1]/sum;
    const h=w0*legs[0].h+w1*legs[1].h,dh=w0*legs[0].dh+w1*legs[1].dh;
    return {legs,h,dh};
  });
  yield ['height',h,dh];
  const flat=invoke('updateFeet',()=>{
    const f0=legs[0].flat,f1=legs[1].flat,flat=f0+f1;
    const slopeP=flat>.15?clamp((f0*legs[0].footP+f1*legs[1].footP)/flat,-.32,.32):s.slope_p;
    const slopeR=flat>.15?clamp((f0*legs[0].footR+f1*legs[1].footR)/flat,-.22,.22):s.slope_r;
    const alpha=Math.min(1,dt/.26);
    s.slope_p+=alpha*(slopeP-s.slope_p);
    s.slope_r+=alpha*(slopeR-s.slope_r);
    const dev=Math.max(0,Math.abs(h-k.z_target)-.025);
    const rough=clamp(4.5*Math.max(0,Math.abs(s.slope_p)-.04)+4.5*Math.max(0,Math.abs(s.slope_r)-.03)+10*dev,0,1);
    s.rough+=Math.min(1,dt/(rough>s.rough?.08:1.2))*(rough-s.rough);
    return flat;
  });
  yield ['rough',s.rough,flat];
  const rp=k.pitch0+k.k_pitch_v*X+k.k_pitch_slope*(-s.slope_p),rr=-k.k_roll_vy*Y;
  const scale=clamp(X/1.25,-.75,1.45);
  const targets=invoke('legAngles',()=>{
    const targets=pair((i,j,side)=>{
      const swing=1-support[i],stride=amp*Math.cos(phase[i]-k.stride_phi);
      const lift=amp*Math.max(0,-Math.sin(phase[i]+k.lift_phi))**k.lift_pow;
      const ext=amp*Math.max(0,Math.cos(phase[i]-.20));
      const hp=clamp(k.hip0-k.stride_amp*scale*stride-(k.hip_lift+k.k_hip_rough*s.rough)*lift
        -k.k_pitch_hip*(pitch-rp)-swing*k.k_vx_hip*clamp(ex,-1.6,1.6),-.88,.48);
      const knee=Math.max(.1,k.knee0-k.knee_ext*ext*Math.abs(scale)+(k.knee_lift+k.k_knee_rough*s.rough)*lift);
      const lateral=side*k.spread0-k.sway_amp*amp*Math.sin(phase[0])+k.k_vy_stride*Y*stride
        -k.k_roll_hip*(roll-rr)+swing*k.k_vy_roll*clamp(ey,-1.4,1.4);
      const hr=i?Math.min(lateral,.14):Math.max(lateral,-.14),hy=k.k_wz_yaw*W*stride;
      const ap=k.ankle0+k.k_ank_slope*s.slope_p-(pitch+q[j]+q[j+3])
        -swing*(k.toe_lift*lift+k.heel_pitch*ext*Math.max(0,scale))
        +support[i]*k.push_amp*clamp(scale,-.4,1.2)*amp*Math.max(0,Math.sin(phase[i]-1.15));
      const ar=k.k_ank_slope*s.slope_r-(roll+q[j+1]);
      return {hp,hr,hy,knee,ap,ar,stride};
    });
    return targets;
  });
  yield ['targets',targets[0].knee,targets[1].knee];
  const tau=zeros();
  invoke('legTorques',()=>{
    const reactP=k.kp_pitch_r*(pitch-rp)+k.kd_pitch_r*wy;
    const reactR=k.kp_roll_r*(roll-rr)+k.kd_roll_r*wx;
    const reactY=k.kp_yaw_r*eyaw+k.kd_yaw_r*ew;
    for(let i=0;i<2;i++){
      const u=targets[i],j=i*6,b=k.bal_w*support[i];
      const servo=(off,target,kp,kd)=>kp*(target-q[j+off])-kd*dq[j+off];
      tau[j]=invoke('blend',()=>blend(servo(0,u.hp,k.kp_hip_p,k.kd_hip_p),b,reactP));
      tau[j+1]=invoke('blend',()=>blend(servo(1,u.hr,k.kp_hip_r,k.kd_hip_r),b,reactR));
      tau[j+2]=invoke('blend',()=>blend(servo(2,u.hy,110,6.5),b,reactY));
      tau[j+3]=servo(3,u.knee,k.kp_knee,k.kd_knee)+support[i]*(k.kp_z*(h-k.z_target)+k.kd_z*dh);
      const ak=k.kp_ankle*((1-support[i])+support[i]*k.ank_st_scale);
      tau[j+4]=servo(4,u.ap,ak,k.kd_ankle)+support[i]*(k.kp_ap_bal*(pitch-rp)+k.kd_ap_bal*wy);
      tau[j+5]=servo(5,u.ar,.8*ak,k.kd_ankle)+support[i]*(k.kp_ar_bal*(roll-rr)+k.kd_ar_bal*wx);
    }
  });
  yield ['legs',tau[3],tau[9]];
  invoke('upperBody',()=>{
    s.arm_f+=Math.min(1,dt/.08)*(clamp(q[6]-q[0],-.8,.8)-s.arm_f);
    const twist=clamp(k.waist_twist*s.arm_f,-.25,.25);
    tau[12]=125*(twist-q[12])-8*dq[12];
    tau[13]=115*(-.35*(roll-rr)-q[13])-6.5*dq[13];
    tau[14]=115*(.02-.25*(pitch-rp)-q[14])-6.5*dq[14];
    for(let i=0;i<2;i++){
      const j=15+7*i,drive=clamp(scale*targets[i].stride,-1,1);
      const sh=.12+k.arm_swing*drive,rollSh=(i?-.11:.11)+k.k_arm_roll*(roll-rr+.1*wx);
      const elbow=clamp(1.36+.22*drive,1.15,1.50);
      tau[j]=30*(sh-q[j])-2.6*dq[j];
      tau[j+1]=30*(rollSh-q[j+1])-2.6*dq[j+1];
      tau[j+2]=-22*q[j+2]-1.8*dq[j+2];
      tau[j+3]=30*(elbow-q[j+3])-2.4*dq[j+3];
    }
    for(const j of wrist)tau[j]=-12*q[j]-dq[j];
  });
  yield ['arms',tau[15],tau[22]];
  return invoke('saturate',()=>saturate(tau));
}
