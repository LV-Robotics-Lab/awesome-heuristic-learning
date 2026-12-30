// SI units throughout. The time argument for a servo is an integer millisecond.
// The two rails are followed by yaw, roll, three planar hinges and blade roll.
export const madd=([x,y,z],u,[a,b,c])=>[fma(x,u,a),fma(y,u,b),fma(z,u,c)];
export const add=([x,y,z],[a,b,c])=>[x+a,y+b,z+c];
export const sub=([x,y,z],[a,b,c])=>[x-a,y-b,z-c];
export const mul=([x,y,z],s)=>[x*s,y*s,z*s];
export const dot=([x,y,z],[a,b,c])=>fma(z,c,fma(y,b,x*a));
export const cross=([x,y,z],[a,b,c])=>[fma(y,c,-z*b),fma(z,a,-x*c),fma(x,b,-y*a)];
export const norm=a=>Math.sqrt(dot(a,a));
export const lerp=(a,b,s)=>add(mul(a,1-s),mul(b,s));
export const unit=a=>mul(a,1/norm(a));
export const clip=(x,a,b)=>Math.min(b,Math.max(a,x));
const {cos,sin}=Math;
export const home=[-.4950923411539952,.024817739706588238,Math.PI/2,.04624094288891903,
  -2.5407963267948963,1.1,1.4407963267948967,1.4945553839059775];
export const limits=[.925,.675,3.14,1.57,3.14,2.44,2.40,6.28,
  4,4,7.85,7.85,12.56,12.56,7.85,31.42,
  10.8,15.7,39.27,39.27,125.66,125.66,78.54,628.32,
  600,600,750,750,1500,1500,1000,6000];

// One midpoint step. A spinning ball changes direction in flight.
// The planner and the referee use slightly different arithmetic upstream.
export function advance([p,v,w],dt,planner=true){
  const spin=norm(w);
  function gravityAndLift(u){
    const s=planner?Math.max(.001,norm(u)):norm(u);
    const drag=mul(u,-.09033*s),den=1+.05667028*spin/s;
    const rot=cross(w,u);
    const lift=planner?mul(rot,.00511701/den):rot.map(c=>.00511701*c/den);
    drag[2]-=9.81;
    return add(drag,lift);
  }
  const mid=madd(gravityAndLift(v),dt*.5,v);
  return [madd(mid,dt,p),madd(gravityAndLift(mid),dt,v),w];
}

// Forward kinematics and the velocity of the moving racket centre.
export function frame(q){
  const c=cos(q[2]),s=sin(q[2]),a=cos(q[3]),b=sin(q[3]);
  const axis=[c,s,0],lateral=[-s*a,c*a,b],hinge=[s*b,-c*b,a];
  let omega=add([0,0,q[10]],mul(axis,q[11])),v=[q[8],q[9],0];
  let p=[q[0]-2,q[1],.25],angle=0,along;
  const path=[p];
  for(let j=0;j<3;j++){
    angle+=q[4+j];
    omega=add(omega,mul(hinge,q[12+j]));
    along=add(mul(axis,cos(angle)),mul(lateral,sin(angle)));
    const ray=mul(along,[.405,.38,.26][j]);
    p=add(p,ray);
    path.push(p);
    v=add(v,cross(omega,ray));
  }
  const n=add(mul(hinge,cos(q[7])),mul(cross(along,hinge),sin(q[7])));
  return {p,n,v,omega:add(omega,mul(along,q[15])),path,along,hinge};
}

// [delay, Tw, Tz, damping ratio], one row per actuator. Integrate the
// second-order motor response to a step in jerk. Superposition makes it
// possible to evaluate a trial motion at just one instant during search.
const motors=[[1,.0213,.095,2.33],[1,.0284,.180,3.25],[2,.0192,.155,4.10],
  [1,.0015,0,1],[0,.291,19.5,33.6],[2,.0121,.060,2.60],[1,.0017,0,1],[3,.0024,.004,1.06]];
let response;
export function calibrate(){
  if(response)return;
  response=new Float64Array(4096*32);
  const dt=.001/8;
  for(const [axis,[delay,tw,tz,damping]] of motors.entries()){
    const A=1/(tw*tw),B=2*damping/tw;
    const f=(t,p,v)=>fma(A,fma(t*t,t/6+tz*.5,-p),-B*v);
    let x=0,u=0;
    for(let ms=1;ms<4096-delay;ms++){
      for(let substep=0;substep<8;substep++){
        const t=(ms-1)*.001+substep*dt,half=t+.5*dt;
        const a1=f(t,x,u),v2=fma(a1,.5*dt,u);
        const a2=f(half,fma(.5*dt,u,x),v2),v3=fma(a2,.5*dt,u);
        const a3=f(half,fma(.5*dt,v2,x),v3),v4=fma(a3,dt,u);
        const a4=f(t+dt,fma(v3,dt,x),v4);
        x+=(u+2*v2+2*v3+v4)*dt/6;
        u+=(a1+2*a2+2*a3+a4)*dt/6;
      }
      const index=32*(ms+delay)+axis,time=ms*.001;
      response[index]=x;
      response[index+8]=u;
      response[index+16]=f(time,x,u);
      response[index+24]=fma(A,fma(time,time*.5+tz,-u),-B*response[index+16]);
    }
  }
}
export const round8=t=>8*Math.max(1,Math.round(t/8));
export function pulse(start,duration){
  const rise=Math.min(duration/2,round8(.35*duration));
  return {start,rise,width:duration-rise,gain:new Float64Array(8)};
}

export function evaluate(plan,ms,actual=true,out=new Float64Array(32)){
  out.set(home);
  out.fill(0,8);
  for(const {gain,start,rise,width} of plan){
    const t=ms-start;
    if(t<=0)continue;
    const s=Math.max(t-rise,0),r=Math.max(t-width,0),l=Math.max(t-rise-width,0);
    const factor=1e6/(width*rise);
    if(actual){
      if(t>=4096)throw Error('Motor response horizon exceeded');
      for(let j=0;j<32;j++){
        const h=response[32*t+j]-response[32*s+j]-response[32*r+j]+response[32*l+j];
        out[j]+=h*(factor*gain[j&7]);
      }
    }else{
      const pos=(t*t*t-s*s*s-r*r*r+l*l*l)*factor*1e-9/6;
      const vel=(t*t-s*s-r*r+l*l)*factor*.5e-6;
      const acc=(t-s-r+l)*factor*.001;
      const jerk=(1-(s>0)-(r>0)+(l>0))*factor;
      for(let j=0;j<8;j++){
        out[j]=fma(pos,gain[j],out[j]);
        out[8+j]=fma(vel,gain[j],out[8+j]);
        out[16+j]=fma(acc,gain[j],out[16+j]);
        out[24+j]=fma(jerk,gain[j],out[24+j]);
      }
    }
  }
  return out;
}

import {portable} from './round.js';
function instantiate(data,name) {
  const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
  return new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports[name];
}
function choose(){
  try{
    const native=instantiate("AGFzbQEAAAABCAFgA3x8fAF8AwIBAAQFAXABAQEFAwEAAQcSAgZtZW1vcnkCAAVwcm9iZQAAChYBFAAgAP0UIAH9FCAC/RT9hwL9IQAL","probe");
    if(native(1+2**-27,1-2**-27,-1)===-(2**-54))return native;
  }catch{}
  return instantiate(portable,'madd');
}
const fma=choose();
