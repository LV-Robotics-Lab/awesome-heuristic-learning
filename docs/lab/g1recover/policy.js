// Scalar port of ottoctrl/zero-nn-humanoid (MIT, see LICENSE.txt).
// The batch dimension has length one. All computations stay in binary64.
import {invoke,nested} from '../calls.js';
import {source} from './original.js';

export function parameters(name){
  const raw=JSON.parse(source['g1_hl/params/best_'+name+'.json']);
  const keys=Object.keys(raw.params);
  if(keys.length!==raw.vector.length||keys.some((k,i)=>raw.params[k]!==raw.vector[i]))
    throw Error('Mismatched parameter order in '+name);
  return raw;
}
export const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
export const pair=fn=>[fn(0,0,1),fn(1,6,-1)];
export const zeros=()=>new Float64Array(29);
const leg=[88,88,88,139,50,50],arm=[25,25,25,25,25,5,5];
export const limits=[...leg,...leg,88,50,50,...arm,...arm];
export function saturate(tau){
  for(let i=0;i<29;i++)tau[i]=clamp(tau[i],-limits[i],limits[i]);
  return tau;
}
export function attitude(p){
  const w=p[3],x=p[4],y=p[5],z=p[6];
  const roll=Math.atan2(2*(w*x+y*z),1-2*(x*x+y*y));
  const pitch=Math.asin(clamp(2*(w*y-z*x),-1,1));
  const yaw=Math.atan2(2*(w*z+x*y),1-2*(z*z+y*y));
  return {roll,pitch,yaw};
}
export function observe(p,v){
  const a=attitude(p),c=Math.cos(a.yaw),s=Math.sin(a.yaw);
  return {...a,vx:c*v[0]+s*v[1],vy:-s*v[0]+c*v[1],vz:v[2],wx:v[3],wy:v[4],wz:v[5],
    q:p.subarray(7,36),dq:v.subarray(6,35)};
}
export function supports(clock,stance,sharp,phi,amplitude=1){
  const phase=pair(i=>{
    const a=clock+.5*i,l=a-Math.floor(a); // NumPy modulo, including negative startup phase
    return Math.PI*(l<stance?l/stance:1+(l-stance)/(1-stance));
  });
  const support=phase.map(v=>.5*(1-amplitude)+amplitude*clamp(.5+sharp*Math.sin(v+phi),0,1));
  const sum=Math.max(1,support[0]+support[1]);
  support[0]/=sum;support[1]/=sum;
  return {phase,support};
}
export const blend=(servo,w,react)=>(1-w)*servo+w*react;
export const wrist=[19,20,21,26,27,28];

const walk=parameters('lv1_walk').params;
export function* gait(p,v,t,standalone){
  // The standalone release spells the same 48 coefficients out in code.
  const k=walk;
  const {roll,pitch,yaw,vx,vy,vz,wx,wy,wz,q,dq}=invoke('observe',()=>observe(p,v));
  yield ['attitude',vx,vy,pitch];
  const ramp=Math.min(1,t/Math.max(.05,k.t_ramp));
  const clock=k.freq_hz*t+clamp(k.k_phase_vx*(vx-1.6),-.08,.08);
  const {phase,support}=invoke('supports',()=>supports(clock,k.stance_frac,k.sup_sharp,k.sup_phi));
  yield ['phase',...support];
  const legs=invoke('legAngles',()=>{
    const legs=pair((i,j,side)=>{
      const swing=1-support[i],stride=ramp*Math.cos(phase[i]-k.stride_phi);
      const hip=k.hip0-k.stride_amp*stride-k.k_pitch_hip*pitch-swing*k.k_vx_hip*(vx-k.v_bias*ramp);
      const lift=Math.max(0,-Math.sin(phase[i]+k.lift_phi))**k.lift_pow;
      const knee=k.knee0+ramp*k.knee_lift*lift;
      const rollHip=side*k.spread0-k.sway_amp*ramp*Math.sin(phase[0])-k.k_roll_hip*roll+swing*k.k_vy_roll*vy;
      const ankle=k.ankle0-(pitch+q[j]+q[j+3])-swing*k.toe_lift*lift+
        support[i]*k.push_amp*ramp*Math.max(0,Math.sin(phase[i]-1.2));
      return {hip,rollHip,knee,ankle,ankleRoll:-(roll+q[j+1]),stride};
    });
    return legs;
  });
  yield ['targets',legs[0].knee,legs[1].knee];
  const tau=zeros();
  invoke('legTorques',()=>{
    const rp=k.kp_pitch_r*(pitch-k.pitch_ref*ramp)+k.kd_pitch_r*wy;
    const rr=k.kp_roll_r*roll+k.kd_roll_r*wx;
    const ry=k.kp_yaw_r*yaw+k.kd_yaw_r*wz;
    for(let i=0;i<2;i++){
      const j=i*6,b=k.bal_w*support[i],u=legs[i];
      const servo=(off,target,kp,kd)=>kp*(target-q[j+off])-kd*dq[j+off];
      tau[j]=invoke('blend',()=>blend(servo(0,u.hip,k.kp_hip_p,k.kd_hip_p),b,rp));
      tau[j+1]=invoke('blend',()=>blend(servo(1,u.rollHip,k.kp_hip_r,k.kd_hip_r),b,rr));
      tau[j+2]=invoke('blend',()=>blend(-100*q[j+2]-5*dq[j+2],b,ry));
      tau[j+3]=servo(3,u.knee,k.kp_knee,k.kd_knee)+support[i]*(k.kp_z*(p[2]-k.z_target)+k.kd_z*vz);
      tau[j+4]=servo(4,u.ankle,k.kp_ankle,k.kd_ankle)+support[i]*(k.kp_ap_bal*(pitch-k.pitch_ref*ramp)+k.kd_ap_bal*wy);
      // In the standalone file this gain is rounded to 86.0829. The batch
      // policy used after recovery keeps 0.8 * 107.60363 = 86.082904.
      tau[j+5]=servo(5,u.ankleRoll,standalone?86.0829:.8*k.kp_ankle,k.kd_ankle)+
        support[i]*(k.kp_ar_bal*roll+k.kd_ar_bal*wx);
    }
  });
  yield ['legs',tau[3],tau[9]];
  invoke('upperBody',()=>{
    tau[12]=-120*q[12]-6*dq[12];tau[13]=-100*q[13]-5*dq[13];
    tau[14]=100*(k.waist_pitch0*ramp-q[14])-5*dq[14];
    for(let i=0;i<2;i++){
      const j=15+7*i;
      tau[j]=35*(.22+k.arm_swing*legs[i].stride-q[j])-2.2*dq[j];
      tau[j+1]=35*((i?-.20:.20)-q[j+1])-2.2*dq[j+1];
      tau[j+2]=-25*q[j+2]-1.5*dq[j+2];
      tau[j+3]=35*(.65-q[j+3])-2.2*dq[j+3];
    }
    for(const j of wrist)tau[j]=-12*q[j]-.8*dq[j];
  });
  yield ['arms',tau[15],tau[22]];
  return invoke('saturate',()=>saturate(tau));
}

const prone=parameters('prone_standup');
const hk=parameters('link1_hk'),rise=parameters('link2_stand');
export const pronePose=prone.prone_q0;
const gains=(leg,trunk,arm)=>[...leg,...leg,trunk,trunk,trunk,...arm,...arm];
const kneelP=gains([200,150,90,230,95,75],120,[80,80,35,80,15,12,12]);
const kneelD=gains([10,8,5,10,5,4],6,[3.5,3.5,2,3.5,1,.8,.8]);
const riseP=gains([210,160,90,240,105,80],120,[70,65,30,65,14,12,12]);
const riseD=gains([10,8,5,10,5.5,4.5],6,[3.5,3.5,2,3.5,1,.8,.8]);
function ss(x){
  const c=clamp(x,0,1);
  return c*c*(3-2*c);
}
function twoTargets(r1,r2){
  return (v0,v1,v2)=>{
    const a=v0+r1*(v1-v0);
    return a+r2*(v2-a);
  };
}
function schedule(t,d1,d2){
  const a=ss(t/Math.max(.08,d1)),b=ss((t-d1)/Math.max(.08,d2));
  return {mix:twoTargets(a,b),r2:b};
}
function pd(des,q,dq,kp,kd){
  return des.map((target,i)=>kp[i]*(target-q[i])-kd[i]*dq[i]);
}
function rotate(pos,vel,heading){
  // mju_mulQuat([cos(-heading/2),0,0,sin(-heading/2)], pos[3:7])
  const p=pos.slice(),v=vel.slice();
  const c=Math.cos(-heading*.5),s=Math.sin(-heading*.5);
  p[3]=c*pos[3]-s*pos[6];p[4]=c*pos[4]-s*pos[5];
  p[5]=c*pos[5]+s*pos[4];p[6]=c*pos[6]+s*pos[3];
  const cy=Math.cos(-heading),sy=Math.sin(-heading);
  v[0]=cy*vel[0]-sy*vel[1];v[1]=sy*vel[0]+cy*vel[1];
  return [p,v];
}
function* turnOver(p,v,t){
  const q=p.subarray(7),dq=v.subarray(6);
  if(t>=2.45){
    const tau=invoke('saturate',()=>saturate(dq.map(speed=>-4*speed)));
    yield ['damp',tau[3]];
    return tau;
  }
  const des=invoke('rollPose',()=>{
    const des=zeros();
    if(t<.45){
      des[0]=-1.8;des[3]=2.3;des[4]=-.3;des[15]=-.5;des[16]=.8;des[18]=1;des[25]=1.5;
    }else if(t<1.35){
      des[0]=.1;des[1]=1.2;des[2]=-1.5;des[3]=.2;des[7]=-.2;des[9]=.1;
      des[12]=-2.5;des[13]=.5;des[14]=.4;des[15]=-1.2;des[16]=-1.5;
      des[18]=.4;des[23]=-.1;des[25]=1.5;
    }else if(t<1.95){
      des[15]=-.4;des[16]=.7;des[18]=.6;des[22]=-.4;des[23]=-.7;des[25]=.6;
    }else des.set(pronePose.slice(7));
    return des;
  });
  yield ['rollTarget',t,des[12]];
  const tau=des.map((x,i)=>(i<12?150:i<15?110:65)*(x-q[i])-(i<12?7:i<15?5:3)*dq[i]);
  invoke('saturate',()=>saturate(tau));
  yield ['roll',tau[3],tau[12]];
  return tau;
}
function* pushUp(p,v,t){
  const k=prone.params,q=p.subarray(7),dq=v.subarray(6),tau=zeros();
  const r1=ss((t-k.t1_s)/Math.max(.08,k.t1_d)),r2=ss((t-k.t2_s)/Math.max(.08,k.t2_d));
  const mix=invoke('twoTargets',()=>twoTargets(r1,r2));
  const hip=mix(0,k.hip1,k.hip2),kn=mix(0,k.kn1,k.kn2),sp=mix(.02,k.sp1,k.sp2);
  const ank=mix(0,k.ank1,k.ank2),wp=mix(0,k.wp1,k.wp2);
  const shp=mix(0,k.shp1,k.shp2),shr=mix(.18,k.shr1,k.shr2),el=mix(.55,k.el1,k.el2);
  for(let i=0;i<2;i++){
    const side=i?-1:1,j=6*i,a=15+7*i;
    tau[j]=k.kp_hip*(hip-q[j])-k.kd_hip*dq[j];
    tau[j+1]=.85*k.kp_hip*(side*sp-q[j+1])-k.kd_hip*dq[j+1];
    tau[j+2]=-80*q[j+2]-5*dq[j+2];
    tau[j+3]=k.kp_kn*(kn-q[j+3])-k.kd_kn*dq[j+3];
    tau[j+4]=k.kp_ank*(ank-q[j+4])-k.kd_ank*dq[j+4];
    tau[j+5]=-k.kd_ank*dq[j+5];
    tau[a]=k.kp_arm*(shp-q[a])-k.kd_arm*dq[a];
    tau[a+1]=k.kp_arm*(side*shr-q[a+1])-k.kd_arm*dq[a+1];
    tau[a+2]=-30*q[a+2]-2*dq[a+2];
    tau[a+3]=k.kp_arm*(el-q[a+3])-k.kd_arm*dq[a+3];
  }
  tau[12]=-k.kp_wst*q[12]-k.kd_wst*dq[12];
  tau[13]=-k.kp_wst*q[13]-k.kd_wst*dq[13];
  tau[14]=k.kp_wst*(wp-q[14])-k.kd_wst*dq[14];
  for(const j of wrist)tau[j]=-12*q[j]-.8*dq[j];
  invoke('saturate',()=>saturate(tau));
  yield ['pushUp',tau[18],tau[3]];
  return tau;
}
function* kneel(p,v,t){
  const q=p.subarray(7),dq=v.subarray(6),k=hk.params,a=hk.q_af0;
  const w=p[3],x=p[4],y=p[5],z=p[6];
  const ux=2*(x*z+w*y),uy=2*(y*z-w*x),uz=1-2*(x*x+y*y);
  const fx=1-2*(x*x+z*z),fy=-2*(x*y-w*z);
  const norm=Math.max(1e-6,Math.hypot(fx,fy));
  const pitch=Math.atan2(ux*(fx/norm)+uy*(fy/norm),uz),roll=Math.asin(clamp(2*(y*z+w*x),-1,1));
  const {mix,r2}=invoke('schedule',()=>schedule(t,k.d1,k.d2)),d=zeros();
  d[0]=mix(a[0],k.l_hp1,k.l_hp2);
  d[1]=mix(a[1],k.l_hr1,k.l_hr2)-r2*k.k_r_hr*roll;
  d[2]=mix(a[2],k.l_hy1,0);d[3]=mix(a[3],k.l_kn1,k.l_kn2);
  d[4]=(1-r2)*mix(a[4],k.l_ap1,k.l_ap2)+r2*(k.l_ap2-.5*(pitch+q[0]+q[3]));
  d[5]=-r2*(roll+q[1]);
  d[6]=mix(a[6],k.r_hp1,k.r_hp2)-r2*k.k_p_hp*(pitch-.15);
  d[7]=mix(a[7],k.r_hr1,k.r_hr2)-r2*k.k_r_hr*roll;
  d[9]=mix(a[9],k.r_kn1,k.r_kn2);d[10]=mix(a[10],k.r_ap1,k.r_ap2);
  d[13]=mix(a[13],k.wr1,k.wr2);d[14]=mix(a[14],k.wp1,k.wp2);
  d[15]=mix(a[15],k.l_sh1,k.l_sh2);d[16]=mix(a[16],k.l_sr1,.24);
  d[18]=mix(a[18],k.el1,k.el2);
  d[22]=mix(a[22],k.r_sh1,k.r_sh2);d[23]=mix(a[23],k.r_sr1,-.24);
  d[25]=mix(a[25],k.el1,k.el2);
  const tau=invoke('pd',()=>pd(d,q,dq,kneelP,kneelD));
  invoke('saturate',()=>saturate(tau));
  yield ['kneel',tau[3],tau[9]];
  return tau;
}
function* stand(p,v,t){
  const k=rise.params,a=rise.q_hk0;
  const {q,dq,roll,pitch,yaw,vx,vy,vz,wx,wy,wz}=invoke('observe',()=>observe(p,v));
  const {mix,r2}=invoke('schedule',()=>schedule(t,k.d1,k.d2));
  const sw=Math.sin(Math.PI*r2),R=ss((t-k.rsup_s)/Math.max(.08,k.rsup_d)),L=ss(t/.15);
  const d=zeros();
  d[0]=mix(a[0],k.l_hp1,k.hip_end);
  d[1]=mix(a[1],k.l_hr1,k.sp_end)+k.l_hr_mid*sw;
  d[3]=mix(a[3],k.l_kn1,k.kn_end);
  d[4]=(1-r2)*mix(a[4],k.l_ap1,k.ank_trim)+r2*(k.ank_trim-(pitch+q[0]+q[3]));
  d[5]=-(roll+q[1]);
  d[6]=mix(a[6],k.r_hp1,k.hip_end)+k.r_hp_sw*sw;
  d[7]=mix(a[7],k.r_hr1,-k.sp_end)+k.r_hr_sw*sw;
  d[9]=mix(a[9],k.r_kn1,k.kn_end)+k.r_kn_sw*sw;
  d[10]=(1-R)*(mix(a[10],k.r_ap1,k.ank_trim)+k.r_ap_sw*sw)+R*(k.ank_trim-(pitch+q[6]+q[9]));
  d[11]=-R*(roll+q[7]);
  d[13]=mix(a[13],k.wr1,0);d[14]=mix(a[14],k.wp1,k.wp_end);
  d[15]=mix(a[15],k.shp1,.15);d[16]=.22;d[18]=mix(a[18],k.el1,.65);
  d[22]=mix(a[22],k.shp1,.15);d[23]=-.22;d[25]=mix(a[25],k.el1,.65);
  const tau=invoke('pd',()=>pd(d,q,dq,riseP,riseD));
  const pr=k.pitch_d1*(1-R)+k.pitch_s*R,rr=k.roll_d1*(1-R),gate=ss((p[2]-.56)/.14);
  const weights=[L/Math.max(1,L+R),R/Math.max(1,L+R)];
  const adjust=[
    k.kp_ph*(pitch-pr)+k.kd_ph*wy,k.kp_rh*(roll-rr)+k.kd_rh*wx,
    k.kp_yaw*yaw+k.kd_yaw*wz,gate*(k.kp_zb*(p[2]-k.z_s)+k.kd_zb*vz),
    k.kp_ap*(pitch-pr)+k.kd_ap*wy+k.k_vx_a*vx,k.kp_ar*(roll-rr)+k.kd_ar*wx-k.k_vy_a*vy
  ];
  for(let j=0;j<12;j++)tau[j]+=weights[j<6?0:1]*adjust[j%6];
  invoke('saturate',()=>saturate(tau));
  yield ['stand',tau[3],tau[9]];
  return tau;
}

// Preserve the IMU test and the release's time gates. Reading the pelvis
// matrix from the live MjData (not the display state) matters after rollover.
export class Recovery {
  stage=0;
  needRoll=null;
  proneStart=null;
  proneYaw=null;
  walkYaw=null;
  *step(d,t){
    const p=d.qpos,v=d.qvel;
    if(this.needRoll===null){
      const chest=d.xmat[16*9+6];
      this.needRoll=chest>0;
      if(!this.needRoll)this.proneStart=t;
      yield ['detect',chest];
    }
    if(this.needRoll){
      if(t<2.90){
        this.stage=0;
        return yield* nested('turnOver',turnOver(p,v,t));
      }
      if(this.proneStart===null)this.proneStart=t;
    }
    const tp=t-this.proneStart;
    if(this.proneYaw===null)this.proneYaw=Math.atan2(d.xmat[9+5],d.xmat[9+2]);
    const [qr,vr]=invoke('rotate',()=>rotate(p,v,this.proneYaw));
    yield ['align',tp,this.proneYaw];
    if(tp<.50){
      this.stage=1;
      return yield* nested('pushUp',pushUp(qr,vr,tp));
    }
    if(tp<2){
      this.stage=2;
      return yield* nested('kneel',kneel(qr,vr,tp-.5));
    }
    if(tp<3.6){
      this.stage=tp<2.75?3:4;
      return yield* nested('stand',stand(qr,vr,tp-2));
    }
    if(this.walkYaw===null)this.walkYaw=attitude(p).yaw;
    const tw=tp-3.6;
    this.stage=5;
    const [qw,vw]=invoke('rotate',()=>rotate(p,v,this.walkYaw));
    yield ['heading',this.walkYaw,tw];
    const walkTau=yield* nested('gait',gait(qw,vw,tw,false));
    if(tw<.1){
      const alpha=tw/.1;
      const standTau=yield* nested('stand',stand(qr,vr,tp-2));
      const tau=standTau.map((s,i)=>(1-alpha)*s+alpha*walkTau[i]);
      yield ['mix',alpha,tau[3]];
      return tau;
    }
    return walkTau;
  }
}
