// Panda OSC_POSE port of robosuite 1.5.2. All lengths in metres.
// Uses data after mj_step1, with a fresh Jacobian and inertia at every substep.
import {invoke} from '../calls.js';
import {diagonalize,rotateDelta} from './algebra.js';

const vec=n=>new Float64Array(n);
const clip=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));

// Fast paths for positive definite M, J M^-1 J^T and its two diagonal
// blocks. Fall back to the Moore–Penrose solution near rank loss.
function factor(A,L,n,stride,offset){
  let peak=0;
  for(let i=0;i<n;i++){
    for(let j=0;j<=i;j++){
      let x=A[offset+i*stride+j];
      for(let k=0;k<j;k++)x-=L[i*n+k]*L[j*n+k];
      if(i===j){
        peak=Math.max(peak,x);
        if(!(x>1e-10*peak))return false;
        L[i*n+i]=Math.sqrt(x);
      }else L[i*n+j]=x/L[j*n+j];
    }
  }
  return true;
}

function solve(A,offset,n,L,rhs,start,x,E,V){
  if(factor(A,L,n,6,offset)){
    for(let i=0;i<n;i++){
      let s=rhs[start+i];
      for(let k=0;k<i;k++)s-=L[i*n+k]*x[start+k];
      x[start+i]=s/L[i*n+i];
    }
    for(let i=n-1;i>=0;i--){
      let s=x[start+i];
      for(let k=i+1;k<n;k++)s-=L[k*n+i]*x[start+k];
      x[start+i]=s/L[i*n+i];
    }
    return 0;
  }
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)E[i*n+j]=A[offset+i*6+j];
  diagonalize(E,V,n);
  let largest=0;
  for(let i=0;i<n;i++){largest=Math.max(largest,Math.abs(E[i*n+i]));x[start+i]=0}
  for(let i=0;i<n;i++){
    if(Math.abs(E[i*n+i])<=1e-15*largest)continue;
    let s=0;
    for(let j=0;j<n;j++)s+=V[n*j+i]*rhs[start+j];
    for(let j=0;j<n;j++)x[start+j]+=V[n*j+i]*s/E[n*i+i];
  }
  return 1;
}

export function osc(mj,site,base){
  const {model:m,data:d}=mj;
  const q0=vec(7),q=d.qpos,qd=d.qvel,J=vec(42),B=vec(42),A=vec(36),L=vec(49);
  const W=vec(6),p=vec(6),D=vec(7),F=vec(6),E=vec(36),V=vec(36),u=vec(6);
  const torque=vec(7),bias=vec(7),posture=vec(7),error=vec(6),vel=vec(6);
  const tip=d.site_xpos.subarray(3*site,3*site+3),rot=d.site_xmat.subarray(9*site,9*site+9);
  const damp=2*Math.sqrt(150),dampNull=2*Math.sqrt(10);
  const nv=m.nv,range=m.actuator_ctrlrange;
  let grip,goal,desired,orientation,fallbacks;
  let initialMass;
  function reset(mass){
    initialMass=mass;
    q0.set(q.subarray(0,7));grip=0;goal=desired=orientation=null;fallbacks=0;
  }
  function target(action){
    // For this rigid Panda the arm base axes coincide with the world axes.
    goal=tip.map((x,i)=>x-base[i]+.05*action[i]);
    desired=goal.map((x,i)=>base[i]+x);
    orientation=invoke('rotateDelta',()=>rotateDelta(action.slice(3,6).map(x=>.5*x),rot));
    return Array.from(desired);
  }
  function fingers(direction){
    // PandaGripper.format_action adds +/-0.2 once per decision. SimpleGrip
    // maps the two opposite normalized goals to [0,.04] and [-.04,0].
    grip=clip(grip-.2*Math.sign(direction),-1,1);
    d.ctrl[7]=.02+.02*grip;d.ctrl[8]=-.02-.02*grip;
    return [d.ctrl[7],d.ctrl[8]];
  }
  function capture(){
    const [jp,jr]=mj.jacSite(site);
    for(let r=0;r<3;r++)for(let j=0;j<7;j++){
      J[7*r+j]=jp[nv*r+j];J[21+7*r+j]=jr[nv*r+j];
    }
    for(let i=0;i<6;i++){
      let speed=0;
      for(let j=0;j<7;j++)speed+=J[7*i+j]*qd[j];
      vel[i]=speed;
    }
  }
  function orientationError(){
    for(let i=0;i<3;i++){
      const a=3*((i+1)%3),b=3*((i+2)%3);
      let x=0;
      for(let j=0;j<3;j++)x+=rot[a+j]*orientation[b+j]-rot[b+j]*orientation[a+j];
      error[i]=desired[i]-tip[i];error[3+i]=x*.5;
    }
    for(let i=0;i<6;i++)F[i]=150*error[i]-damp*vel[i];
  }
  function projected(){
    const M=initialMass||mj.fullMass();initialMass=null;
    if(!factor(M,L,7,nv,0))throw Error('Panda mass is not positive definite');
    // M = L L^T. B = J L^-T, hence B B^T = J M^-1 J^T.
    for(let r=0;r<6;r++)for(let i=0;i<7;i++){
      let s=J[7*r+i];
      for(let j=0;j<i;j++)s-=L[7*i+j]*B[7*r+j];
      B[7*r+i]=s/L[7*i+i];
    }
    for(let i=0;i<6;i++)for(let j=0;j<=i;j++){
      let s=0;
      for(let k=0;k<7;k++)s+=B[7*i+k]*B[7*j+k];
      A[i*6+j]=A[j*6+i]=s;
    }
    fallbacks+=solve(A,0,3,L,F,0,W,E,V);
    fallbacks+=solve(A,21,3,L,F,3,W,E,V);
    return M;
  }
  function nullspace(M){
    // (I - Jbar J)^T M D = M D - J^T pinv(A) J D. This is the same
    // projection as control_utils.nullspace_torques without forming Jbar.
    for(let i=0;i<7;i++)D[i]=10*(q0[i]-q[i])-dampNull*qd[i];
    for(let i=0;i<6;i++){
      let s=0;
      for(let k=0;k<7;k++)s+=J[i*7+k]*D[k];
      u[i]=s;
    }
    fallbacks+=solve(A,0,6,L,u,0,p,E,V);
    for(let i=0;i<7;i++){
      let s=0,r=0;
      for(let j=0;j<7;j++)s+=M[i*nv+j]*D[j];
      for(let j=0;j<6;j++){s-=J[j*7+i]*p[j];r+=J[j*7+i]*W[j]}
      posture[i]=s;bias[i]=d.qfrc_bias[i];
      torque[i]=r+bias[i]+s;
      d.ctrl[i]=clip(torque[i],range[i*2],range[i*2+1]);
    }
  }
  function control(){
    invoke('mj_jacSite',capture);
    invoke('orientation_error',orientationError);
    const M=invoke('opspace_matrices',projected);
    invoke('nullspace_torques',()=>nullspace(M));
  }
  return {reset,target,fingers,control,tip,rot,error,vel,torque,bias,posture,W,
    get goal(){return goal},get orientation(){return orientation},get fallbacks(){return fallbacks}};
}
