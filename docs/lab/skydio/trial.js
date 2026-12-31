import init from '../vendor/mj42/init.js';
import {verified} from '../upstream.js';
import {files} from './pin.js';
import {control} from './controller.js';

const file=p=>new URL('../vendor/mj42/'+p,import.meta.url);
const tau=2*Math.PI;
export const total=1200;

export async function build(signal){
  const [mj,buffers]=await Promise.all([
    fetch(file('mujoco.bin'),{signal}).then(async res=>{
      if(!res.ok)throw Error('MuJoCo '+res.status);
      const stream=res.body.pipeThrough(new DecompressionStream('gzip'));
      return init({wasmBinary:await new Response(stream).arrayBuffer()});
    }),
    Promise.all(Object.entries(files).map(async ([path,digest])=>{
      const res=await fetch(new URL('model/'+path,import.meta.url),{signal});
      if(!res.ok)throw Error(path+' '+res.status);
      return [path,new Uint8Array(await verified(await res.arrayBuffer(),digest))];
    })),
  ]);
  signal.throwIfAborted();
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  const vfs=new mj.MjVFS();
  let m;
  try{
    mj.FS.mkdirTree('/x2/assets');
    for(const [name,data] of buffers)mj.FS.writeFile('/x2/'+name,data);
    m=mj.MjModel.from_xml_path('/x2/scene.xml',vfs);
  }finally{
    vfs.delete();
    for(const [name] of buffers)mj.FS.unlink('/x2/'+name);
  }
  if(m.nq!==7||m.nv!==6||m.nu!==4||m.opt.timestep!==.01)throw Error('Unexpected X2 model');
  const d=new mj.MjData(m);
  const shape={sites:[1,2,3,4].map(i=>Array.from(m.site_pos.slice(i*3,i*3+3))),
               obj:buffers.find(([s])=>s.endsWith('.obj'))[1],
               texture:buffers.find(([s])=>s.endsWith('.png'))[1]};
  let start,k,theta,turns,contacts,ops,pending,prior,trail,cycles,completed;
  const pose=()=>({time:d.time,q:d.qpos.slice(),v:d.qvel.slice(),turns,contacts,
                   cmd:d.ctrl.slice(),force:d.actuator_force.slice()});
  function reset(height=start){
    if(![10,30,100].includes(height))throw Error('Unknown launch height');
    start=height;
    if(height===30)mj.mj_resetDataKeyframe(m,d,0);
    else{
      mj.mj_resetData(m,d);
      if(height===100)d.qpos[2]=1;
    }
    k=turns=contacts=theta=0;
    cycles=[];ops=[];pending=null;completed=false;
    trail=new Float32Array(3*(total+1));
    trail.set(d.qpos.subarray(0,3));prior=pose();
    if(d.qpos[2]!==height/100)throw Error('Wrong initial height');
  }
  function integrate(){
    mj.mj_step(m,d);k++;
    const [, , ,w,x,y,z]=d.qpos;
    const a=Math.atan2(2*(w*y-x*z),1-2*(y*y+z*z));
    let delta=a-theta;
    if(delta>Math.PI)delta-=tau;
    if(delta< -Math.PI)delta+=tau;
    turns+=delta/tau;theta=a;contacts+=d.ncon;
    trail.set(d.qpos.subarray(0,3),3*k);
    if(k%300===0){
      const tilt=Math.acos(Math.min(1,Math.max(-1,1-2*(x*x+y*y))))*360/tau;
      cycles.push({turns,tilt,z:d.qpos[2],speed:Math.hypot(...d.qvel.slice(0,3)),contacts});
    }
    return [d.time,...d.actuator_force];
  }
  function line(){
    if(k===total)return;
    if(!pending){
      ops=[];completed=false;prior=pose();
      pending=control(d,integrate);
    }
    const result=pending.next();
    ops.push(result.value);
    if(result.done){pending=null;completed=true}
  }
  function tick(){
    if(k<total)do{line()}while(pending);
  }
  function seek(n){
    const target=Math.min(total,Math.max(0,n|0));
    if(target<k||(target===k&&pending))reset();
    while(k<target)tick();
  }
  function snapshot(){
    return {start,k,prior,now:pose(),ops,completed,cycles,trail:trail.slice(0,3*(k+1)),done:k===total};
  }
  const destroy=()=>{d.delete();m.delete()};
  return {reset,line,tick,seek,snapshot,shape,d,destroy};
}
