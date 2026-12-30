import {circuit} from './contact.js';
import {disturbances} from './noise.js';

const f=Math.fround,dt=f(1/500),clamp=(x,lo,hi)=>Math.min(Math.max(x,lo),hi);
const triple=()=>new Float32Array(3),quad=()=>new Float32Array(4);
const product=(m,i,x,y,z)=>m[i]*x+m[i+1]*y+m[i+2]*z;
function attitude([roll,pitch,yaw],out){
  const x=Math.sin(roll/2),y=Math.sin(pitch/2),z=Math.sin(yaw/2);
  const a=Math.cos(roll/2),b=Math.cos(pitch/2),c=Math.cos(yaw/2);
  out[0]=x*b*c-a*y*z;out[1]=a*y*c+x*b*z;out[2]=a*b*z-x*y*c;out[3]=a*b*c+x*y*z;
}
function integrateRotation(q,u,v,r){
  const [x,y,z,w]=q;
  const n=Math.sqrt(u*u+v*v+r*r),c=Math.cos(n*dt*.5),s=n?Math.sin(n*dt*.5)/n:dt*.5;
  const a=x*c+(w*u+y*r-z*v)*s,b=y*c+(w*v+z*u-x*r)*s;
  const d=z*c+(w*r+x*v-y*u)*s,e=w*c-(x*u+y*v+z*r)*s;
  const inv=1/Math.sqrt(a*a+b*b+d*d+e*e);
  q[0]=a*inv;q[1]=b*inv;q[2]=d*inv;q[3]=e*inv;
}
function visit(pos,centers,radius){
  let bits=0;
  for(let i=0;i<4;i++){
    const x=f(pos[0]-centers[3*i]),y=f(pos[1]-centers[3*i+1]);
    if(f(Math.sqrt(f(x*x+f(y*y))))<radius)bits|=1<<i;
  }
  return bits;
}

// Specialisation to one cf21B_500, Level 2, attitude control, explicit Euler.
// Positions in m, quaternions xyzw, body rates rad/s and rotors in rpm.
export function flight(model){
  const {physics:p,att,ft,rpm:limits,order}=model,M=p.mixing_matrix;
  const [c,b,a]=p.rpm2thrust,[c0,b0,a0]=p.rpm2torque;
  const drag=p.drag_matrix[0],axial=p.drag_matrix[8]-drag;
  const inertia=p.prop_inertia[0]*Math.PI/30,lag=p.rotor_dyn_coef;
  const pos=triple(),vel=triple(),quat=quad(),omega=triple(),rpm=quad(),prev=triple(),integral=triple();
  const command=quad(),applied=quad(),desired=quad(),force=triple(),rpmGoal=quad(),torque=triple(),old=triple();
  const pose=triple(),rotors=quad();
  const s={pos,vel,quat,omega,rpm,prev,integral,command,applied,force,rpmGoal,torque,pose,rotors};
  let start,track,noise;

  function reset(scene){
    start=scene;track=circuit(start);noise=disturbances(start.key);
    for(const x of [vel,omega,rpm,prev,integral,command,applied,force,rpmGoal,torque,rotors])x.fill(0);
    pose.set(start.pos);pos.set(pose);quat.set(start.quat);
    Object.assign(s,{gates:0,poles:0,count:0,tick:0,sub:0,disabled:'',pass:null,checkpoints:[]});
  }

  function actuate(action){
    old.set(pos);s.pass=null;
    for(let i=0;i<3;i++)command[i]=clamp(action[i],-Math.PI/2,Math.PI/2);
    command[3]=clamp(action[3],4*ft.thrust_min[0],4*ft.thrust_max[0]);
    noise.action(command,applied);
    attitude(applied,desired);
  }

  function onboard(){
    const [dx,dy,dz,dw]=desired,[x,y,z,w]=quat;
    // vee(Rd^T R - R^T Rd) = 4 q_err.w * q_err.xyz
    const scale=4*(dw*w+dx*x+dy*y+dz*z);
    torque[0]=scale*(dw*x-dx*w-dy*z+dz*y);
    torque[1]=scale*(dw*y-dy*w-dz*x+dx*z);
    torque[2]=scale*(dw*z-dz*w-dx*y+dy*x);
    for(let i=0;i<3;i++){
      const error=torque[i],imax=att.int_err_max[i],tmax=att.torque_pwm_max[i];
      integral[i]=clamp(integral[i]-error*dt,-imax,imax);
      const pwm=-att.kR[i]*error-att.kw[i]*omega[i]+att.ki_m[i]*integral[i]+att.kd_omega[i]*(prev[i]-omega[i])/dt;
      torque[i]=applied[3]>0?clamp(pwm,-tmax,tmax):0;
      prev[i]=omega[i];
    }
    // Mixing to torque and back has an orthogonal inverse for this X frame.
    const max=att.pwm_max[0],base=applied[3]*.25/att.thrust_max[0]*max;
    for(let i=0;i<4;i++){
      const pwm=base+.5*(M[i]*torque[0]+M[i+4]*torque[1])+M[i+8]*torque[2];
      const thrust=clamp(clamp(pwm,att.pwm_min[0],max)/max*att.thrust_max[0],ft.thrust_min[0],ft.thrust_max[0]);
      rpmGoal[i]=clamp((-b+Math.sqrt(b*b-4*a*(c-thrust)))/(2*a),limits[0],limits[1]);
    }
  }

  function integrate(){
    noise.force(force);
    const {mass,J,inv}=start,[u,v,r]=omega,[x,y,z,w]=quat;
    let total=0,tx=0,ty=0,tz=0,spin=0,dspin=0;
    for(let i=0;i<4;i++){
      const n=rpm[i],target=rpmGoal[i],j=target>n?0:2;
      const rate=lag[j]*(target-n)+lag[j+1]*(target*target-n*n);
      const thrust=c+b*n+a*n*n;
      total+=thrust;
      tx+=M[i]*thrust*p.L[0];ty+=M[i+4]*thrust*p.L[0];
      tz+=M[i+8]*(c0+b0*n+a0*n*n);
      spin+=M[i+8]*inertia*n;dspin+=M[i+8]*inertia*rate;
      rotors[i]=(rotors[i]+M[i+8]*dt*n/60)%1;
      rpm[i]=n+rate*dt;
    }
    const h0=product(J,0,u,v,r),h1=product(J,3,u,v,r),h2=product(J,6,u,v,r);
    tx+=v*spin-(v*h2-r*h1);ty-=u*spin+(r*h0-u*h2);tz+=dspin-(u*h1-v*h0);
    // Body drag has equal transverse entries. Resolve its axial component
    // along the current thrust axis in the world frame.
    const ux=2*(x*z+w*y),uy=2*(y*z-w*x),uz=1-2*(x*x+y*y);
    const along=total+axial*(ux*vel[0]+uy*vel[1]+uz*vel[2]);
    for(let i=0;i<3;i++){
      const up=i===0?ux:i===1?uy:uz;
      pos[i]+=dt*vel[i];
      vel[i]+=dt*((along*up+drag*vel[i]+force[i])/mass+p.gravity_vec[i]);
      omega[i]+=dt*product(inv,i*3,tx,ty,tz);
    }
    integrateRotation(quat,u,v,r);
    if(pos[2]<f(-.001)){pos[2]=-.001;vel.fill(0);}
    s.sub++;
    pose.set(pos);
  }

  function sense(){
    s.tick++;
    const offPad=Math.abs(pos[0]-start.pos[0])>.02||Math.abs(pos[1]-start.pos[1])>.02;
    if(s.count>=order.length)s.disabled='finish';
    else if(pos.some((v,i)=>v>model.high[i]||(v<model.low[i]&&offPad)))s.disabled='bounds';
    else s.disabled=track.contact(pos,quat);
    // LSY warps disabled bodies below the floor before observing them.
    // Keep pose separately so viewers see the aircraft at its last location.
    if(s.disabled)pos.fill(-1);
    s.gates|=visit(pos,start.gates,model.radius);
    s.poles|=visit(pos,start.poles,model.radius);
    if(!s.disabled){
      s.pass=track.crossing(order[s.count],old,pos);
      if(s.pass?.pass){
        s.count++;
        s.checkpoints.push({...s.pass,step:s.tick});
      }
    }
  }
  return {s,reset,actuate,onboard,integrate,sense};
}
