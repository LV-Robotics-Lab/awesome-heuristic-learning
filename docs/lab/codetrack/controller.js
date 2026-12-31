// Independent mathematical implementation of CodeTrack's fixed-foot controller.
// The published configuration selects only the k[42] branch, with k[25] and
// k[56:60] zero. The parameter reader checks these assumptions before running.
import {invoke} from '../calls.js';
import {add,sub,cross,clamp,limit,axis,yaw,matrix,rotate,times,blend,solve} from './math.js';
import {DT} from './motion.js';

const jointAxes=[1,0,2,1,1,0];
const normal=[0,0,1];
const angle=m=>Math.acos(limit(m[8],1));
const rotateXYZ=(r,w,h)=>w.reduce((m,x,i)=>times(m,axis(i,x*h)),r);

// The controller's simplified leg dimensions are rounded relative to the
// simulation XML. Geometry here is computed from encoders, never ground truth.
function sole(frame,q,side,derivatives=false){
  let p=rotate(frame,[0,.06445*side,-.1027]);
  const links=[[0,.052*side,-.030465],[.025,0,-.12412],[-.078273,.00215*side,-.17734],
    [0,0,-.30001],[0,0,-.01756],[.025,0,-.035]];
  const centers=[],directions=[];
  for(let i=0;i<6;i++){
    if(i===1||i===3)frame=times(frame,axis(1,i===1?-.1749:.1749));
    const j=jointAxes[i];
    if(derivatives){
      centers.push(p);directions.push([frame[j],frame[3+j],frame[6+j]]);
    }
    frame=times(frame,axis(j,q[i]));
    p=add(p,rotate(frame,links[i]));
  }
  if(!derivatives)return {p,frame};
  const jac=new Float64Array(36);
  for(let i=0;i<6;i++){
    const column=[...cross(directions[i],sub(p,centers[i])),...directions[i]];
    for(let r=0;r<6;r++)jac[6*r+i]=column[r];
  }
  return {p,frame,jac};
}

function velocityEstimate(r,gyro,obs,previous){
  // Infer pelvis velocity twice, assuming each foot's lowest corner stays
  // planted in turn. A smooth confidence weights height and consistency.
  const h=.00001,forward=rotateXYZ(r,gyro,h);
  const support=[1,-1].map((side,k)=>{
    const offset=6*k;
    const q=obs.subarray(offset,offset+6);
    const next=q.map((x,i)=>x+h*obs[29+offset+i]);
    const now=sole(r,q,side),later=sole(forward,next,side);
    let deepest=-Infinity,corner;
    for(const x of [-.075,.095])for(const y of [-.026,.026]){
      const height=-(now.p[2]+now.frame[6]*x+now.frame[7]*y);
      if(height>deepest){deepest=height;corner=[x,y,0]}
    }
    const point=({p,frame})=>add(p,rotate(frame,corner));
    const v=sub(point(now),point(later)).map(x=>x*1e5);
    const quality=145*deepest-2*Math.min(1.5,Math.hypot(...sub(v,previous)));
    return {quality,v};
  });
  const [l,b]=support;
  const share=1/(1+Math.exp(limit(b.quality-l.quality,30)));
  const velocity=previous.map((old,i)=>old+.4*limit(share*l.v[i]+(1-share)*b.v[i]-old,.8));
  return {velocity,share};
}

// Return the lean, heading and joint mismatch used by the stop checks.
function errors(now,target,obs,row){
  let total=0;
  for(let j=0;j<29;j++)total+=(obs[j]-row[7+j])**2;
  const projection=(a,b)=>target[a]*now[b]+target[3+a]*now[3+b]+target[6+a]*now[6+b];
  return {attitude:[projection(2,1),-projection(2,0),projection(1,0)],
    rms:Math.sqrt(total/29),lean:angle(now)};
}
function safety(i,err,old,obs,cmd,gains,measured,target){
  if(measured[8]<Math.cos(1.3)||Math.abs(measured[8]-target[8])>.8)return 'fall';
  for(let j=0;j<29;j++){
    const lo=gains.lo[j],hi=gains.hi[j];
    if(!(obs[j]>=lo-.05&&obs[j]<=hi+.05&&Math.abs(obs[j+29])<=gains.speed[j]&&
      cmd[j]>=lo&&cmd[j]<=hi))return 'limit';
  }
  const {lean,rms,attitude}=err;
  const extrapolated=lean+.085*(lean-old)/DT;
  if(lean>.48||i>0&&lean>.20&&extrapolated>.40)return 'tilt';
  if(i>75&&(rms>.40||Math.hypot(attitude[0],attitude[1])>.36))return 'error';
  return null;
}

function referenceTerms(row,gains){
  const {k,kd}=gains;
  const position=row.slice(36,65);
  position[16]=Math.max(k[62],position[16]);
  position[23]=Math.min(-k[62],position[23]);
  const torque=row.slice(94,123).map((f,j)=>f*k[5]+row[65+j]*kd[j]*k[6]);
  return {position,torque};
}
function balance(frame,gyro,obs,velocity,desired,ahead,attitude,k){
  const toBody=axis(2,-yaw(frame)),measured=times(toBody,frame);
  const flat=times(axis(1,-Math.asin(desired[124])),axis(0,Math.atan2(desired[125],desired[126])));
  const speed=rotate(toBody,velocity);
  const displacement=[0,0];
  const hips=[0,0],ankles=[0,0];
  const twist=limit(k[60]*attitude[2]+k[61]*gyro[2],.35);
  const heading=[1,-1].map((side,i)=>{
    const q=desired.subarray(36+i*6,42+i*6);
    const wanted=sole(flat,q,side,true),actual=sole(measured,obs.subarray(i*6,i*6+6),side);
    for(let j=0;j<2;j++)displacement[j]+=(wanted.p[j]-actual.p[j])*.5;
    const turn=[...cross(normal,wanted.p),...normal];
    return invoke('yawSolve',()=>solve(wanted.jac,turn,.001)).map(v=>v*twist);
  });
  const tilt=[frame[7]-desired[125],desired[124]-frame[6]];
  const rate=[gyro[0]-(ahead[125]-desired[125])/.03,gyro[1]-(desired[124]-ahead[124])/.03];
  // Body roll couples to negative lateral displacement, pitch to forward.
  for(let i=0;i<2;i++){
    const j=1-i,sign=i?-1:1,foot=43+4*i,hip=51+2*i;
    const u=k[foot]*tilt[j]+k[foot+1]*rate[j]+sign*(k[foot+2]*displacement[i]+k[foot+3]*speed[i]);
    ankles[i]=limit(u,i?.15:.24)+(i?0:k[55]);
    hips[i]=k[hip]*tilt[j]+k[hip+1]*rate[j];
  }
  return {ankles,hips,heading};
}
function stabilize(base,{heading,ankles,hips}){
  for(let foot=0;foot<2;foot++){
    const s=foot*6;
    for(let j=0;j<6;j++)base[s+j]+=heading[foot][j];
    for(let j=0;j<2;j++){
      base[s+j]+=hips[j];base[s+4+j]+=ankles[j];
    }
  }
}
function shape(ctx,i,goal,obs,gains){
  const {k,kp,kd,effort,lo,hi}=gains;
  const {initial,command,fast,slow}=ctx;
  const t=clamp(i*DT/k[16],0,1),a=t*t*(3-2*t);
  const ramp=(j,x)=>initial[j]*(1-a)+a*x;
  let limited=0;
  for(let j=0;j<29;j++){
    const target=clamp(ramp(j,goal.position[j]),lo[j],hi[j]);
    fast[j]+=k[63]*(target-fast[j]);slow[j]+=k[63]*(fast[j]-slow[j]);
    command[j]=clamp(command[j]+limit(slow[j]-command[j],.05),lo[j],hi[j]);
    const p=ramp(j+29,kp[j]*k[17]),d=ramp(j+58,kd[j]*k[18]);
    const feed=limit(ramp(j+87,goal.torque[j]),.75*effort[j]);
    const torque=p*(command[j]-obs[j])-d*obs[29+j]+feed;
    const scale=Math.min(1,.9*effort[j]/(Math.abs(torque)+1e-9));
    if(scale<1)limited++;
    command[j+29]=scale*p;command[j+58]=scale*d;command[j+87]=scale*feed;
  }
  return limited;
}

export class Tracker {
  constructor(gains,start){
    this.gains=gains;
    this.initial=start;this.command=start.slice();
    this.fast=start.slice(0,29);this.slow=start.slice(0,29);
    this.velocity=[0,0,0];this.lean=0;
  }
  *update(obs,rows,i,emit){
    const {gains}=this,row=rows[i],gyro=Array.from(obs.subarray(62,65));
    const imu=obs.subarray(58,62);
    if(!obs.every(Number.isFinite)||Math.abs(Math.hypot(...imu)-1)>.1)return 'invalid';
    const raw=matrix(imu);
    if(i===0){
      this.fused=raw;
      this.offset=axis(2,yaw(raw)-yaw(matrix(rows[0].subarray(3,7))));
    }
    const prior=invoke('integrateGyro',()=>rotateXYZ(this.fused,gyro,DT));
    this.fused=invoke('slerp',()=>blend(prior,raw,.022));
    const target=times(this.offset,matrix(row.subarray(3,7)));
    const err=invoke('errors',()=>errors(this.fused,target,obs,row));
    yield emit('attitude',err.lean);
    const stop=invoke('safety',()=>safety(i,err,this.lean,obs,this.command,gains,raw,target));
    yield emit('safety',err.rms,stop);
    if(stop)return stop;
    this.lean=err.lean;
    const support=invoke('velocityEstimate',()=>velocityEstimate(this.fused,gyro,obs,this.velocity));
    this.velocity=support.velocity;
    yield emit('feet',support.share,...this.velocity);
    const goal=invoke('referenceTerms',()=>referenceTerms(row,gains));
    yield emit('goal',goal.position[4],goal.torque[4]);
    const correction=invoke('balance',()=>balance(this.fused,gyro,obs,this.velocity,row,
      rows[Math.min(rows.length-1,i+6)],err.attitude,gains.k));
    yield emit('balance',...correction.ankles);
    invoke('stabilize',()=>stabilize(goal.position,correction));
    yield emit('correct',goal.position[4],goal.position[10]);
    this.limited=invoke('shape',()=>shape(this,i,goal,obs,gains));
    if(!this.command.every(Number.isFinite))return 'invalid';
    yield emit('smooth',this.command[4],this.limited);
    return null;
  }
}
