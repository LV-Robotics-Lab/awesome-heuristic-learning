import {flight} from '../drone/dynamics.js';
import {data} from '../drone/starts.js';
import {levels} from './levels.js';
import {noise} from './random.js';
export const model=data.model;
const clamp=(x,a,b)=>Math.min(Math.max(x,a),b);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=a=>{const r=Math.hypot(...a);return a.map(v=>v/r)};
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
function rotation(x,y,z){
  // Largest-component reconstruction avoids cancellation at a half turn.
  const q=[1+x[0]-y[1]-z[2],1-x[0]+y[1]-z[2],1-x[0]-y[1]+z[2],1+x[0]+y[1]+z[2]];
  const i=q.indexOf(Math.max(...q));
  const a=x[1]+y[0],b=x[2]+z[0],c=y[2]+z[1],d=y[2]-z[1],e=z[0]-x[2],g=x[1]-y[0];
  return unit([[q[0],a,b,d],[a,q[1],c,e],[b,c,q[2],g],[d,e,g,q[3]]][i]);
}
// Crazyflow 0.4.0 state2attitude at 50 Hz. The reference sends a full 16-vector.
function commit(s,u,sum){
  const p=levels.state;
  const F=sum.map((v,i)=>{
    const a=u[i]-s.pos[i],b=u[3+i]-s.vel[i],limit=p.int_err_max[i];
    sum[i]=clamp(v+a/50,-limit,limit);
    return p.mass[0]*(u[6+i]-p.gravity_vec[i])+a*p.kp[i]+b*p.kd[i]+sum[i]*p.ki[i];
  });
  const [qx,qy,qz,qw]=u.slice(9,13);
  const yaw=Math.atan2(2*(qw*qz+qx*qy),qw*qw+qx*qx-qy*qy-qz*qz);
  const z=unit(F),y=unit(cross(z,[Math.cos(yaw),Math.sin(yaw),0]));
  s.desired.set(rotation(cross(y,z),y,z));
  const [a,b,c,d]=s.quat;
  const thrust=dot(F,[2*(a*c+b*d),2*(b*c-a*d),1-2*(a*a+b*b)]);
  s.applied[3]=p.mass_thrust[0]*thrust*4*p.thrust_max[0]/p.pwm_max[0];
}

function inner(s,cmd){
  const {att:p,ft,physics,rpm:[lo,hi]}=model;
  const [a,b,c,d]=s.desired,[x,y,z,w]=s.quat;
  const h=4*(a*x+b*y+c*z+d*w);
  const err=[d*x-a*w+c*y-b*z,d*y-b*w+a*z-c*x,d*z-c*w+b*x-a*y];
  for(let j=0;j<3;j++){
    const e=h*err[j],lim=p.int_err_max[j],max=p.torque_pwm_max[j];
    const diff=cmd[j+13]-s.omega[j];
    s.integral[j]=clamp(s.integral[j]-e/500,-lim,lim);
    const v=-e*p.kR[j]+p.kw[j]*diff+p.ki_m[j]*s.integral[j]+500*p.kd_omega[j]*(diff-s.prev[j]);
    s.prev[j]=diff;s.torque[j]=s.applied[3]>0?clamp(v,-max,max):0;
  }
  const m=physics.mixing_matrix,max=p.pwm_max[0],base=s.applied[3]*max/(4*p.thrust_max[0]);
  const [c0,c1,c2]=physics.rpm2thrust;
  for(let i=0;i<4;i++){
    const w=base+.5*(m[i]*s.torque[0]+m[i+4]*s.torque[1])+m[i+8]*s.torque[2];
    const F=clamp(clamp(w,p.pwm_min[0],max)*p.thrust_max[0]/max,ft.thrust_min[0],ft.thrust_max[0]);
    s.rpmGoal[i]=clamp((Math.sqrt(c1*c1+4*c2*(F-c0))-c1)/(2*c2),lo,hi);
  }
}
export function aircraft(seed){
  const scene=levels.starts[seed],sim=flight(model),s=sim.s;
  const applied=new Float32Array(16),sum=new Float32Array(3),perturb=noise(scene.key);
  sim.reset(scene);s.desired=new Float32Array(4);
  const calls={};
  function call(name,fn,...args){
    calls[name]=(calls[name]||0)+1;
    fn(...args);
  }
  function step(u){
    for(const k in calls)delete calls[k];
    if(u.length!==16||!u.every(Number.isFinite))throw Error('Expected a finite full-state command');
    // Latch the previous pose and advance the common disturbance stream once.
    // Replace attitude and thrust with the full-state controller outputs.
    call('actuate',sim.actuate,[0,0,0,0]);
    call('perturb',perturb,u,applied);
    call('commit',commit,s,applied,sum);
    for(let j=0;j<10;j++){
      call('inner',inner,s,applied);
      call('integrate',sim.integrate);
    }
    call('sense',sim.sense);
    return s;
  }
  return {s,scene,step,applied,calls};
}

export function observe({s,scene}){
  const known=(id,mask,n,init,updated)=>mask&(1<<id)?updated.slice(id*n,id*n+n):init.slice(id*n,id*n+n);
  const items=(mask,n,init,updated)=>[0,1,2,3].map(i=>known(i,mask,n,init,updated));
  return {pos:[...s.pos],vel:[...s.vel],quat:[...s.quat],
    gates_pos:items(s.gates,3,model.nominal,scene.gates),
    gates_quat:items(s.gates,4,model.rotations,scene.rotations),
    obstacles_pos:items(s.poles,3,model.poles,scene.poles),
    gates_visited:[0,1,2,3].map(i=>(s.gates>>i)&1),
    gate_sequence:model.order,gate_sequence_direction:[1,1,1,1,1]};
}
