// Code2Control by Ropeway, browser adaptation. LICENSE and THIRD_PARTY.md apply.
// Each policy gets an independent nominal simulator. No actual engine state
// crosses into that simulator except via the program's own q, v and plan.
import {solver,world as engine} from '../vendor/mj315/index.js?v=contacts';
import {fixtures} from './fixtures.js';
import {runtime} from '../jepa2265/source.js';
import {exact,fixed} from '../jepa2265/simulation.js';
import {verified} from '../upstream.js';
import {entered,invoke} from '../calls.js';

const bridge='e7224c4ac19bccc946a1d184248bdf0d53f4a7debcf77306071f309cd37d46a7';
async function bundle(key,[n,sha],signal){
  const r=await fetch(new URL(key+'.bin',import.meta.url),{signal});
  if(!r.ok)throw Error('Code2Control HTTP '+r.status);
  return exact(r.body.pipeThrough(new DecompressionStream('gzip')),n,sha);
}
async function scene(skill,signal){
  const b=await bundle('pen',fixtures.base,signal);
  if(skill==='pen')return b;
  const spec=fixtures.scenes[skill],delta=await bundle(skill,spec.delta,signal);
  const data=new Uint8Array(spec.binary[0]),v=new DataView(delta.buffer);
  let i=0,j=0;
  while(i<delta.length){
    const off=v.getInt32(i,true),n=v.getUint32(i+4,true);i+=8;
    const a=off<0?delta.subarray(i,i+n):b.subarray(off,off+n);
    if(a.length!==n)throw Error('Incomplete compiled scene');
    data.set(a,j);j+=n;
    if(off<0)i+=n;
  }
  if(j!==data.length)throw Error('Invalid scene size');
  return verified(data,spec.binary[1]);
}
function models(mj,bytes){
  const path='/c2.mjb',fs=new mj.MjVFS();
  mj.FS.writeFile(path,bytes);
  try{
    return (()=>{
      const m=mj.MjModel.from_binary_path(path,fs);
      if(!m||m.nu!==44||m.opt.timestep!==.005)throw Error('Unexpected hand');
      return m;
    })();
  }finally{mj.FS.unlink(path);fs.delete()}
}
function views(args,fn){
  const buffers=args.map(x=>x.getBuffer('f64'));
  try{return fn(...buffers.map(x=>x.data))}finally{for(const b of buffers)b.release()}
}
export async function physics(mj,{skill,policy,world,seed},signal){
  if(mj.mj_versionString()!=='3.15.0')throw Error('Expected MuJoCo 3.15.0');
  const [bytes,program,shim,py]=await Promise.all([
    scene(skill,signal),bundle('controllers',fixtures.pack,signal),
    fixed(new URL('bridge.py',import.meta.url),bridge,signal),runtime()
  ]);
  signal.throwIfAborted();
  const tm=models(mj,bytes);
  const [env,look]=await Promise.all([solver(signal),policy==='closed_loop'?solver(signal):null]);
  env.arm64_dot();look?.arm64_dot();
  const outer=engine(env,bytes),{model:m,data:d}=outer;
  let inner,im,id;
  const balls=skill!=='pen';
  const scratch=new mj.MjData(tm);
  const base=tm.geom_friction.slice();
  let spec,plans,steps,goal;
  function drag(model,vel,fast){
    const {kinetic,extra,v0}=spec,loss=model.dof_frictionloss;
    const z=1/v0;
    for(let i=0;i<22;i++){
      const x=fast?vel[i]*z:vel[i]/v0;
      loss[i]=kinetic[i]+extra[i]*env.decay(-(x*x));
    }
  }
  function write(ctrl,u,k=0){
    for(let i=0;i<22;i++)ctrl[2*i]=u[k+i];
  }
  function simulate(q,v,u,f,out){
    plans++;
    inner.mj_resetData();
    const friction=im.geom_friction;
    for(let i=0;i<base.length;i++)friction[i]=base[i]*f;
    const x=id.qpos,w=id.qvel,ctrl=id.ctrl,n=im.nq;
    x.set(q);w.set(v);
    for(let i=0;i<u.length/22;i++){
      write(ctrl,u,i*22);
      for(let j=0;j<4;j++){
        drag(im,w,balls);
        inner.mj_step();
      }
      steps+=4;
      out.set(x,i*n);
      if(!(x[24]>=.06&&(balls?x[31]>=.06:x.every(Number.isFinite)))){
        for(let h=i+1;h<u.length/22;h++)out.set(x,h*n);
        v.set(w);return -(i+1);
      }
    }
    v.set(w);return u.length/22;
  }
  function contact(){
    const groups=m.geom_group;
    for(let i=0;i<env.ncon();i++){
      if(env.contact_dist(i)>=.0005)continue;
      const a=env.contact_geom(i,0),b=env.contact_geom(i,1);
      if(a&&b&&((groups[a]===2)!==(groups[b]===2)))return true;
    }
    return false;
  }
  // The 3.15 binding takes offsets into the MuJoCo heap. Never pass it
  // typed arrays from the CPython heap, even when the dtype matches.
  const buffers=[m.nq,m.nq,m.nv,4,3,9].map(n=>new mj.DoubleBuffer(n));
  function temp(i,a){
    const view=buffers[i].GetView();
    if(a)view.set(a);
    return view;
  }
  const hooks={
    c2enter:entered,
    c2roll(path,q,v,u,f,out){
      return invoke(path,()=>views([q,v,u,out],(x,w,plan,o)=>simulate(x,w,plan,f,o)))
    },
    c2diff(v,t,a,b){views([v,a,b],(w,x,y)=>{mj.mj_differentiatePos(tm,temp(2),t,temp(0,x),temp(1,y));w.set(temp(2))})},
    c2integrate(x,w,t){views([x,w],(a,b)=>{mj.mj_integratePos(tm,temp(0,a),temp(2,b),t);a.set(temp(0))})},
    c2quat(q,a,r){views([q,a],(x,y)=>{mj.mju_axisAngle2Quat(temp(3),temp(4,y),r);x.set(temp(3))})},
    c2rot(r,q){views([r,q],(x,y)=>{mj.mju_quat2Mat(temp(5),temp(3,y));x.set(temp(5))})},
    c2palm(q,p,r){views([q,p,r],(x,a,b)=>{
      scratch.qpos.set(x);mj.mj_forward(tm,scratch);
      a.set(scratch.xpos.subarray(0,6));b.set(scratch.xmat.subarray(0,18));
    })},
    c2target(u){views([u],x=>{goal=x.slice()})},
    c2command(u){views([u],x=>write(d.ctrl,x))},
    c2step(q){invoke('Plant.step',()=>{
      invoke('Dex5.before',()=>drag(m,d.qvel,false));
      invoke('mj_step',()=>outer.mj_step());
      views([q],x=>x.set(d.qpos));
    })},
    c2touch(){return invoke('Task.tick › Plant.touching',contact)}
  };
  Object.assign(globalThis,hooks);
  py.FS.writeFile('/c2.zip',program);
  py.runPython(shim);
  const begin=py.globals.get('begin'),resume=py.globals.get('resume');
  function reset(){
    spec=JSON.parse(begin(skill,policy,world,seed));
    outer.mj_resetData();
    d.qpos.set(spec.q);write(d.ctrl,spec.q);
    m.geom_friction.set(spec.friction.flat());
    if(!inner && policy==='closed_loop'){
      if(spec.types){
        // Sim.__init__ shortens the list of finger pairs for the internal
        // model only. Apply its actual arrays before loading that model.
        const binary=new DataView(bytes.buffer);
        const [types,mask]=fixtures.scenes[skill].offsets;
        for(let i=0;i<tm.ngeom;i++){
          if(binary.getInt32(types+i*4,true)!==tm.geom_contype[i]||
             binary.getInt32(mask+i*4,true)!==tm.geom_conaffinity[i])throw Error('Contact mask mismatch');
          binary.setInt32(types+i*4,spec.types[i],true);
          binary.setInt32(mask+i*4,spec.mask[i],true);
        }
      }
      inner=engine(look,bytes);im=inner.model;id=inner.data;
    }
    plans=steps=0;goal=null;
  }
  reset();
  return {mj:outer,model:m,data:d,spec,reset,next:()=>JSON.parse(resume()),
    get plans(){return plans},get steps(){return steps},get goal(){return goal},
    destroy(){
      buffers.forEach(x=>x.delete());begin.destroy();resume.destroy();scratch.delete();tm.delete();m.delete();im?.delete();
      for(const key in hooks)delete globalThis[key];
    }};
}
