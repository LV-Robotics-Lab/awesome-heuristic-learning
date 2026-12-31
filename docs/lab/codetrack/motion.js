// Independent implementation of the motion preparation described in
// CodeTrack/docs/METHOD.md. The visitor's tab builds every derived value.
// No transformed motion, controller outputs or robot trajectories are served.
import {clamp,limit,matrix,rotate,solve,unit,yaw} from './math.js';
export const DT=.005, COUNT=3721;
const zeros=n=>new Float64Array(n);
const grid=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const positions=[0,1,...grid(12,i=>i+7)];
const velocities=positions.map(i=>i<2?i:i-1);

function interpolate(rows,p){
  const i=Math.floor(p),a=rows[i],b=rows[i+1];
  return b?a.map((x,j)=>x+(p-i)*(b[j]-x)):a.slice();
}

function resample(text){
  const src=text.trim().split(/\r?\n/);
  if(src.length!==3945)throw Error('Expected 3,945 G1 poses');
  // CSV uses xyzw. Keep the quaternion hemisphere continuous even between
  // frames which precede the cut. Only the 8.2–26.8 s interval is used.
  let prev;
  const clip=src.slice(0,806).map(line=>{
    const q=Float64Array.from(line.split(','),Number);
    if(q.length!==36||!q.every(Number.isFinite))throw Error('Invalid G1 clip');
    q.set([q[6],q[3],q[4],q[5]],3);
    if(prev&&q[3]*prev[3]+q[4]*prev[4]+q[5]*prev[5]+q[6]*prev[6]<0)
      for(let j=3;j<7;j++)q[j]=-q[j];
    prev=q;return q;
  });
  return grid(COUNT,i=>{
    const a=interpolate(clip,30*(8.2+i*DT));
    a.set(unit(a.subarray(3,7)),3);
    return a;
  });
}

function gaussian(rows,sigma){
  const n=3*sigma,weights=grid(2*n+1,i=>Math.exp(-.5*((i-n)/sigma)**2));
  const total=weights.reduce((a,b)=>a+b,0);
  return rows.map((row,i)=>{
    const out=zeros(row.length);
    for(let d=-n;d<=n;d++){
      const q=rows[clamp(i+d,0,rows.length-1)],w=weights[d+n]/total;
      for(let j=0;j<row.length;j++)out[j]+=w*q[j];
    }
    return out;
  });
}
export function attitude(mj,out,z,y,x){
  mj.mju_euler2Quat(out,Float64Array.of(z,y,x),'zyx');
  return out.GetView();
}

function inverseKinematics(mj,m,a,src){
  const {d,qbuf,pelvis,feet,lin,ang,change}=a;
  const goal=feet.map((id,i)=>{
    const side=1-2*i;
    return {id,point:[-.03,.16*side,.035],orientation:attitude(mj,qbuf,.17*side,0,0).slice()};
  });
  const base=yaw(matrix(src[0].subarray(3,7)));
  const trim=gaussian(src,10),solutions=[];
  const J=zeros(196),delta=zeros(14);
  function writeJacobian(row,source,n=3){
    const view=source.GetView();
    for(let j=0;j<n;j++)for(let k=0;k<14;k++)J[(row+j)*14+k]=view[j*m.nv+velocities[k]];
  }
  for(let i=0;i<src.length;i+=4){
    const original=trim[i],R=matrix(original.subarray(3,7)),q=d.qpos;
    const angle=yaw(R)-base,z=Math.atan2(Math.sin(angle),Math.cos(angle));
    const x=Math.atan2(R[7],R[8]),y=-Math.asin(R[6]);
    q.set(original);
    q[0]=q[1]=0;
    q[2]=clamp(.768+.73*(q[2]-.78),.685,.774);
    q.set(attitude(mj,qbuf,.57*z,limit(.57*y,.298),limit(.57*x,.298)),3);
    q[19]+=.52*(1-.57)*z;q[20]+=.22*x;q[21]+=.22*y;
    for(const side of [1,-1])q.set([-.32,side*.06,side*.17,.64,-.32,-side*.06],side>0?7:13);

    for(let iteration=0;iteration<8;iteration++){
      mj.mj_kinematics(m,d);mj.mj_comPos(m,d);
      // Two centre-of-mass constraints and two complete sole frames.
      mj.mj_jacSubtreeCom(m,d,lin,pelvis);writeJacobian(0,lin,2);
      delta[0]=-d.subtree_com[3*pelvis];delta[1]=-d.subtree_com[3*pelvis+1];
      for(let f=0;f<2;f++){
        const {id,point,orientation}=goal[f],r=2+6*f;
        mj.mj_jacBody(m,d,lin,ang,id);
        writeJacobian(r,lin);writeJacobian(r+3,ang);
        for(let k=0;k<3;k++)delta[r+k]=point[k]-d.xpos[id*3+k];
        mj.mju_subQuat(change,orientation,d.xquat.subarray(4*id,4*id+4));
        delta.set(rotate(d.xmat.subarray(9*id,9*id+9),change.GetView()),r+3);
      }
      const update=solve(J,delta,.00012);
      for(let k=0;k<14;k++)q[positions[k]]+=limit(update[k],.24);
      for(const j of [10,16])q[j]=Math.max(.2,q[j]);
      if(delta.every(x=>Math.abs(x)<1e-5))break;
    }
    solutions.push(q.slice());
  }
  return grid(COUNT,i=>interpolate(solutions,i/4));
}

function inverseDynamics(mj,m,a,motion,record){
  const {d,pelvis,feet,lin,nv}=a;
  mj.mj_resetData(m,d);
  const pos=gaussian(motion,7);
  for(const row of pos)row.set(unit(row.subarray(3,7)),3);
  const vel=grid(COUNT,i=>{
    mj.mj_differentiatePos(m,nv,2*DT,pos[Math.max(0,i-1)],pos[Math.min(COUNT-1,i+1)]);
    return nv.GetView().slice();
  });
  const torque=[],shares=[];
  for(let i=0;i<COUNT;i++){
    d.qpos.set(pos[i]);d.qvel.set(vel[i]);
    mj.mj_fwdPosition(m,d);mj.mj_fwdVelocity(m,d);
    const lo=Math.max(0,i-1),hi=Math.min(COUNT-1,i+1);
    const acc=d.qacc;
    for(let k=0;k<35;k++)acc[k]=(vel[hi][k]-vel[lo][k])/((hi-lo)*DT);
    mj.mj_rne(m,d,1,nv);
    const f=nv.GetView().slice();
    const feetXYZ=feet.map(id=>{
      const p=d.xpos.slice(3*id,3*id+3),r=d.xmat.subarray(9*id,9*id+9);
      for(let k=0;k<3;k++)p[k]+=.025*r[3*k]-.035*r[3*k+2];
      return p;
    });
    const [l,r]=feetXYZ;
    // Allocate the ground reaction by projecting the centre of pressure
    // onto the line of support. Limit the share if a foot is lifted.
    const cop=[0,1].map(k=>d.subtree_com[3*pelvis+k]-.7*f[k]/Math.max(200,f[2]));
    const dx=l[0]-r[0],dy=l[1]-r[1],dz=(r[2]-l[2])/.035;
    const w=clamp(((cop[0]-r[0])*dx+(cop[1]-r[1])*dy)/(dx*dx+dy*dy+1e-6),
                  clamp(dz,0,1),clamp(1+dz,0,1));
    const cx=clamp(cop[0]-(w*l[0]+(1-w)*r[0]),-.055,.065);
    const cy=limit(cop[1]-(w*l[1]+(1-w)*r[1]),.02);
    for(let side=0;side<2;side++){
      const point=feetXYZ[side],ratio=side?1-w:w;
      point[0]+=cx;point[1]+=cy;
      mj.mj_jac(m,d,lin,null,point,feet[side]);
      const jac=lin.GetView();
      for(let j=6;j<35;j++)
        f[j]-=ratio*(jac[j]*f[0]+jac[j+35]*f[1]+jac[j+70]*f[2]);
    }
    torque.push(f.subarray(6));shares.push([w]);
    record[i].set(pos[i].subarray(7),36);
    record[i].set(vel[i].subarray(6),65);
    record[i].set(matrix(motion[i].subarray(3,7)).slice(6),124);
  }
  const forces=gaussian(torque,5),pressure=gaussian(shares,4);
  for(let i=0;i<COUNT;i++){
    record[i].set(forces[i],94);record[i][123]=pressure[i][0];
  }
}

export function prepare(mj,m,text,progress=()=>{}){
  const storage=[];
  function allocate(obj){storage.push(obj);return obj}
  const body=name=>mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY.value,name);
  const buffer=n=>allocate(new mj.DoubleBuffer(n));
  try{
    const a={d:allocate(new mj.MjData(m)),pelvis:body('pelvis'),
      feet:['left','right'].map(s=>body(s+'_ankle_roll_link')),
      nv:buffer(35),lin:buffer(105),ang:buffer(105),qbuf:buffer(4),change:buffer(3)};
    if(a.feet.some(x=>x<0)||a.pelvis<0)throw Error('Unknown G1 body');
    const clip=resample(text);
    const out=clip.map(q=>{const row=zeros(127);row.set(q);return row});
    progress('ik');
    const motion=inverseKinematics(mj,m,a,clip);
    progress('dynamics');
    inverseDynamics(mj,m,a,motion,out);
    // Match the nine significant digits of the author's text interface.
    for(const row of out)for(let k=0;k<127;k++){
      if(!Number.isFinite(row[k]))throw Error('Non-finite motion reference');
      row[k]=Number(row[k].toPrecision(9));
    }
    return out;
  }finally{for(const x of storage)x.delete()}
}
