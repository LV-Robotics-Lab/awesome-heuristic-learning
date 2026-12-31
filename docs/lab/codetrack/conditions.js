import {draws} from './draws.js';
import {axis,matrix,quaternion,times} from './math.js';
import {DT} from './motion.js';

export const conditions=['nominal','delay10','delay20','noise','heavy','slippery','push',
  'friction','com','encoder','heading','noise_delay20','random','all'];
export const seeds=[42,43,44,45,46];
export function scenario({condition='nominal',trial=42}={}){
  if(!conditions.includes(condition)||!seeds.includes(trial))throw Error('Invalid CodeTrack condition or seed');
  return {
    condition,trial,delay:condition==='delay10'?10:['all','delay20','noise_delay20'].includes(condition)?20:0,
    force:['push','all'].includes(condition)?100:0,
    noise:['noise','noise_delay20','random','all'].includes(condition),
    heavier:['heavy','all'].includes(condition),
    friction:['slippery','all'].includes(condition)?.55:null,
    drift:0,delta:null,offset:new Float64Array(29),...draws[condition]?.[trial-42]
  };
}

// Keep track of only the fields modified by sim/run.py. Reset these to the
// nominal model before each trial in the validation sweep.
export function environment(mj,m){
  const initial={};
  for(const key of ['body_mass','body_inertia','geom_friction','body_ipos'])initial[key]=m[key].slice();
  const torso=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY.value,'torso_link');
  if(torso!==16)throw Error('Unexpected Unitree torso');
  return spec=>{
    m.opt.timestep=.001;
    for(const key of Object.keys(initial))m[key].set(initial[key]);
    if(spec.heavier){
      for(const field of [m.body_mass,m.body_inertia])for(let i=0;i<field.length;i++)field[i]*=1.05;
    }
    if(spec.friction!=null){
      const friction=m.geom_friction;
      for(let i=0;i<friction.length;i+=3)friction[i]=spec.friction;
    }
    if(spec.delta)spec.delta.forEach((v,k)=>{m.body_ipos[3*torso+k]+=v});
    const state=new mj.MjData(m);
    try{mj.mj_setConst(m,state)}finally{state.delete()}
  };
}

// 32-bit MT19937. Each uniform double takes two successive output words,
// low first, as in the C++ libraries used for the simulation.
function sequence(seed){
  const m=new Uint32Array(624);
  m[0]=seed;
  for(let i=1;i<624;i++)m[i]=Math.imul(1812433253,m[i-1]^(m[i-1]>>>30))+i;
  let p=624;
  function word(){
    if(p===624){
      for(let i=0;i<624;i++){
        const pair=(m[i]&0x80000000)|(m[(i+1)%624]&0x7fffffff);
        m[i]=m[(i+397)%624]^(pair>>>1)^((pair&1)?0x9908b0df:0);
      }
      p=0;
    }
    let y=m[p++];
    y^=y>>>11;y^=(y<<7)&0x9d2c5680;y^=(y<<15)&0xefc60000;
    return (y^(y>>>18))>>>0;
  }
  return ()=>((word()/4294967296+word())/2147483648)-1;
}

function perturb(next){
  // The three constructor arguments in native.cpp have unspecified order.
  // z → y → x reproduces the author's metrics for all 20 noisy trials.
  const z=next(),y=next(),x=next(),half=.025*next();
  const scale=Math.sin(half)/Math.hypot(x,y,z);
  return matrix([Math.cos(half),x*scale,y*scale,z*scale]);
}

export function sensors(spec){
  const next=sequence(spec.trial),u=spec.noise?next:()=>0;
  const obs=new Float64Array(65);
  return (i,body,q,v)=>{
    for(let j=0;j<29;j++){
      obs[j]=q[j+7]+spec.offset[j]+.01*u();
      obs[29+j]=v[j+6]+.5*u();
    }
    let imu=times(axis(2,i*DT*spec.drift),body);
    if(spec.noise)imu=times(imu,perturb(next));
    obs.set(quaternion(imu),58);
    for(let j=0;j<3;j++)obs[62+j]=v[3+j]+.2*u();
    return obs;
  };
}
