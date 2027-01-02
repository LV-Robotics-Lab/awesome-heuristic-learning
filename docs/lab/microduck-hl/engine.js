import open from '../q4flight/mj.js';
import {verified} from '../upstream.js';
import {world} from './pin.js';
import {sha} from './policy.js';
import {local,size} from './archive.js';

export async function build(bytes){
  const [mj,source,binary]=await Promise.all([open(),local('world.bin',world),
    fetch(new URL('policy.wasm?v='+sha.slice(0,12),import.meta.url)).then(r=>r.arrayBuffer()).then(b=>verified(b,sha))]);
  const info=JSON.parse(new TextDecoder().decode(source));
  const solids=await local('solids.bin',info.collision);
  const vfs=new mj.MjVFS();
  let offset=0;
  for(const [path,n] of Object.entries(info.stl)){
    vfs.addBuffer(path,solids.slice(offset,offset+n));offset+=n;
  }
  const m=mj.MjModel.from_xml_string(info.scene,vfs);
  vfs.delete();
  if(m.nbody!==16||m.nu!==14||m.nv!==34||m.nq!==35||m.ngeom>512)throw Error('Wrong robot');
  const d=new mj.MjData(m),force=new mj.DoubleBuffer(6);
  const lines=info.files['policies/night01_main/controller.c'].split('\n');
  const names=lines.map(l=>l.match(/^(?:static|API) \w+ (\w+)\(/)?.[1]);
  const stack=['rollout'];
  let calls=new Map(),regions=[],tick,nsteps,length,forces;
  const {instance:{exports:wasm}}=await WebAssembly.instantiate(binary,{env:{
    enter(n){
      stack.push(names[n-1]);
      const path=stack.join(' › ');
      calls.set(path,(calls.get(path)||0)+1);
    },
    pop(){stack.pop()},
    region(walk,i,count){regions.push([walk,i,count])},
    advance(){
      for(const [a,key] of send)a[key].set(buf[key]);
      mj.mj_step(m,d);
      nsteps++;sync(nsteps===4);
    },
    touch(i){
      const contacts=d.contact,c=contacts.get(i);
      temp.set([c.geom1,c.geom2,c.efc_address,c.friction[0],...c.pos]);
      c.delete();contacts.delete();
    },
    normal(i,ptr){
      mj.mj_contactForce(m,d,i,force);
      new Float64Array(mem,ptr,6).set(force.GetView());
      forces++;
    }
  }});
  const mem=wasm.memory.buffer,ptr=new Uint32Array(mem,wasm.base(),21);
  new Uint8Array(mem,ptr[0],size).set(bytes);
  const count=wasm.check();
  if(!count)throw Error('duck_check failed');
  const temp=new Float64Array(mem,ptr[4],16);
  const keys=['geom_friction','geom_solref','dof_frictionloss','qpos','qvel','xmat','ctrl','xfrc_applied',
    'qfrc_constraint','qfrc_actuator','qfrc_bias','geom_xpos','geom_xmat','efc_force','efc_type','efc_id'];
  const buf={},send=[];
  for(const [i,key] of keys.entries()){
    const a=i<3?m:d;
    buf[key]=new (i>13?Int32Array:Float64Array)(mem,ptr[5+i],i>=13?4096:a[key].length);
    if(i<3||key==='ctrl'||key==='xfrc_applied')send.push([a,key]);
  }
  const essential=['qpos','qvel','qfrc_constraint','qfrc_actuator','qfrc_bias'];
  function sync(all){
    if(d.nefc>4096||d.ncon>256)throw Error('Contact capacity exceeded');
    temp[0]=d.nefc;temp[1]=d.ncon;
    for(const key of essential)buf[key].set(d[key]);
    if(d.nefc)for(const key of ['efc_id','efc_type','efc_force'])buf[key].set(d[key].subarray(0,d.nefc));
    if(all){
      for(const key of ['xmat','geom_xpos','geom_xmat'])buf[key].set(d[key]);
      const warn=d.warning;
      for(let i=0;i<7;i++){const w=warn.get(i);temp[2+i]=w.number;w.delete()}
    }
  }
  function pose(){
    const p=new Float32Array(112);
    p.set(d.xpos);p.set(d.xquat,48);
    return p;
  }
  async function reset(id,push=0){
    const c=info.cases[id];
    if(!c||c.config.length!==count)throw Error('Invalid case');
    const x=await local(id+'.bin',c.drive);
    length=x.length/(44*8);
    if(length!==350&&length!==6150)throw Error('Invalid duration');
    new Uint8Array(mem,ptr[2],x.length).set(x);
    if(push){
      const drive=new Float64Array(mem,ptr[2],length*44);
      for(let k=125;k<130;k++)drive[44*k+8]+=push;
    }
    new Float64Array(mem,ptr[1],count).set(c.config);
    for(const [key,arr] of Object.entries(c.params)){
      if(!m[key]||m[key].length!==arr.length)throw Error('Unexpected model array '+key);
      m[key].set(arr);
    }
    const opt=m.opt;
    opt.timestep=.005;opt.integrator=mj.mjtIntegrator.mjINT_IMPLICITFAST.value;opt.iterations=30;opt.ls_iterations=50;
    opt.cone=mj.mjtCone.mjCONE_PYRAMIDAL.value;opt.impratio=1;
    mj.mj_setConst(m,d);mj.mj_resetData(m,d);
    d.qpos.set([0,0,.12,1,0,0,0]);
    for(let i=0;i<14;i++)d.qpos[7+i*2]=c.config[i];
    mj.mj_forward(m,d);
    for(const [a,key] of send)buf[key].set(a[key]);
    sync(true);wasm.reset();tick=0;
    return pose();
  }
  function next(){
    nsteps=0;forces=0;calls=new Map();regions=[];
    const stop=wasm.next(length);
    if(stop<0||nsteps!==4||stack.length!==1||stack[0]!=='rollout')throw Error('Controller or sensor failure');
    const row=new Float64Array(mem,ptr[3]+768*tick,96);
    if(!row.every(Number.isFinite))throw Error('Non-finite rollout');
    tick++;
    return {tick,row,stop,forces,nsteps,regions,pose:pose(),calls:Array.from(calls,([path,n])=>({path,n}))};
  }
  return {info,reset,next};
}
