// Browser binding of arena.py. Units are metres, seconds and radians.
// Keep the virtual Dyno clock separate from MuJoCo's fixed 2 ms clock.
import {exact} from '../jepa2265/simulation.js';

export const url=path=>new URL(path,import.meta.url);
export async function unpack({file,size,hash},signal){
  const response=await fetch(url(file),{signal});
  if(!response.ok)throw Error(file+' HTTP '+response.status);
  return exact(response.body.pipeThrough(new DecompressionStream('gzip')),size,hash);
}

export async function scene(mj,meta,signal){
  if(mj.mj_versionString()!=='4.2.0')throw Error('Dyno requires MuJoCo 4.2.0');
  const bytes=await unpack(meta.scene,signal),vfs=new mj.MjVFS(),fs=mj.FS;
  const root='/dyno/';
  let at=0,m;
  fs.mkdirTree(root+'assets');
  try{
    for(const [path,n] of meta.scene.files){
      fs.writeFile(root+path,bytes.subarray(at,at+n));
      at+=n;
    }
    if(at!==bytes.length)throw Error('Incomplete G1 scene');
    m=mj.MjModel.from_xml_path(root+'scene.xml',vfs);
  }finally{
    for(const [path] of meta.scene.files)fs.unlink(root+path);
    vfs.delete();
  }
  if(!m||m.nq!==36||m.nv!==35||m.nu!==29||m.opt.timestep!==.002)throw Error('G1 model mismatch');
  return m;
}

const clip=(v,l,h)=>Math.min(h,Math.max(l,v));
export function arena(mj,m,meta){
  const d=new mj.MjData(m),dt=m.opt.timestep;
  function id(type,name){
    const i=mj.mj_name2id(m,mj.mjtObj['mjOBJ_'+type].value,name);
    if(i<0)throw Error('Missing '+name);
    return i;
  }
  const act=meta.joints.map(j=>id('ACTUATOR',j+'_joint'));
  const jid=act.map(a=>m.actuator_trnid[2*a]),qadr=jid.map(j=>m.jnt_qposadr[j]);
  const floor=id('GEOM','floor'),gyro=m.sensor_adr[id('SENSOR','imu-pelvis-angular-velocity')];
  const range=m.actuator_ctrlrange.slice(),limits=m.jnt_range.slice();
  const aim=new Float64Array(m.nu),speed=new Float64Array(act.length);
  let clock,seed,end,steps,fastest,edge;
  function reset(which){
    const draws=meta.seeds[which];
    if(!draws||draws.length!==24)throw Error('Unknown Dyno race seed '+which);
    seed=+which;
    mj.mj_resetDataKeyframe(m,d,0);
    for(let i=0;i<23;i++)d.qpos[qadr[i]]+=draws[i];
    m.geom_friction[3*floor]=draws[23];
    mj.mj_forward(m,d);
    aim.set(d.ctrl);
    for(let i=0;i<23;i++)aim[act[i]]=d.qpos[qadr[i]];
    speed.fill(0);
    clock=steps=fastest=edge=0;
    end=null;
  }
  function read(slot){
    if(!slot)return clock;
    if(slot<25)return d.qpos[qadr[slot-2]];
    if(slot<48)return aim[act[slot-25]];
    if(slot<51){
      const q=d.qpos,w=q[3],x=q[4],y=q[5],z=q[6];
      // The four entries of mju_quat2Mat used in arena.rot().
      if(slot===48)return Math.asin(clip(2*(w*y-x*z),-1,1));
      if(slot===49)return -Math.asin(clip(2*(y*z+w*x),-1,1));
      return Math.atan2(2*(x*y+w*z),w*w+x*x-y*y-z*z);
    }
    if(slot===51)return d.sensordata[gyro+1];
    if(slot===52)return -d.sensordata[gyro];
    if(slot===53)return d.sensordata[gyro+2];
    throw Error('Unknown sensor '+slot);
  }
  function motor(slot,value){
    speed[slot-54]=value;
    fastest=Math.max(fastest,Math.abs(value));
  }
  function wait(seconds){clock+=seconds;return clock}
  function pending(){return d.time<clock-1e-6}
  const next=new Float64Array(23);
  function propose(){
    for(let i=0;i<23;i++)next[i]=aim[act[i]]+speed[i]*dt;
    return next;
  }
  function limit(){
    for(let i=0;i<23;i++){
      const a=act[i];
      aim[a]=clip(next[i],range[2*a],range[2*a+1]);
    }
  }
  function apply(){d.ctrl.set(aim)}
  function target(){propose();limit();apply()}
  function advance(){
    mj.mj_step(m,d);
    steps++;
    return d.time;
  }
  function atLimit(){
    const q=d.qpos;
    for(let i=0;i<23;i++){
      const j=jid[i],v=q[qadr[i]];
      if(v<=limits[2*j]+1e-4||v>=limits[2*j+1]-1e-4){edge++;break}
    }
    return edge;
  }
  function timeUp(){if(d.time>=20)end='time';return end}
  function fell(){if(d.qpos[2]<.45)end='fell';return end}
  function outside(){if(Math.abs(d.qpos[1])>1)end='left the lane';return end}
  function check(){
    atLimit();
    timeUp()||fell()||outside();
    return end;
  }
  function result(){
    return {seed,end,fastest,at_end_of_joint:edge,metres:d.qpos[0],seconds:d.time,sideways:d.qpos[1],steps};
  }
  return {model:m,data:d,act,qadr,gyro,aim,speed,reset,read,motor,wait,pending,propose,limit,apply,target,advance,get steps(){return steps},atLimit,timeUp,fell,outside,check,result};
}
