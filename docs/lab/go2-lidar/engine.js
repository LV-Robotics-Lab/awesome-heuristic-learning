import open from '../g1-cem-walk/mujoco.js';
import {meta} from '../g1-cem-walk/manifest.js';
import {verified} from '../upstream.js';
import {digest} from './pin.js';

async function read(name,sha,gzip=true){
  const r=await fetch(new URL(name,import.meta.url));
  if(!r.ok)throw Error(name+' '+r.status);
  const body=gzip?new Response(r.body.pipeThrough(new DecompressionStream('gzip'))):r;
  return verified(await body.arrayBuffer(),sha);
}

async function loadMuJoCo(){
  const [name,,sha]=meta.wasm;
  const wasmBinary=await read('../g1-cem-walk/'+name,sha);
  const mj=await open({wasmBinary});
  if(mj.mj_versionString()!=='3.10.0')throw Error('Expected MuJoCo 3.10.0');
  return mj;
}

import {judge} from './criteria.js';
export {judge};

function check(m,d){
  const list=d.contact;
  try{
    for(let j=0;j<d.ncon;j++){
      const c=list.get(j);
      try{if(m.geom_group[c.geom[0]]===4||m.geom_group[c.geom[1]]===4)return true}
      finally{c.delete()}
    }
  }finally{list.delete()}
  return false;
}

export async function engine(){
  const [mj,archive]=await Promise.all([loadMuJoCo(),read('arena.bin',digest)]);
  const cfg=JSON.parse(new TextDecoder().decode(archive));
  const p=JSON.parse(cfg.files['configs/reflex.json']);
  const binary=await read('avoid.bin',cfg.binary,false);
  let m,d,view,c,tick,total,ops,scan,rays,peak,lateral,contact,halt,hx,hy,overshoot;
  const vfs=new mj.MjVFS(),groups=Uint8Array.of(0,0,0,0,1,1),id=new mj.IntBuffer(1);
  const host={
    ray(o,v,idx){
      rays++;
      const r=mj.mj_ray(m,d,array(o,3),array(v,3),groups,true,1,id,null);
      new Int32Array(api.memory.buffer,idx,1)[0]=id.GetView()[0];
      return r;
    },
    points(ptr,len,yaw){
      scan={tick,yaw,x:d.qpos[0],y:d.qpos[1],pts:Float32Array.from(array(ptr,2*len)),options:[]};
    },
    event(pos,a,b,z){
      if(pos===211)scan.options.push([a,b,z]);
      if(ops)ops.push({pos,a,b,z});
    }
  };
  const unavailable=()=>{throw Error('Unexpected WASI I/O')};
  const {instance}=await WebAssembly.instantiate(binary,{sim:host,wasi_snapshot_preview1:{
    fd_close:unavailable,fd_seek:unavailable,fd_write:unavailable,poll_oneoff:unavailable}});
  const api=instance.exports;
  api._initialize();
  const array=(address,n)=>new Float64Array(api.memory.buffer,address,n);
  const base=api.physics(),out=api.io();
  function pose(){
    // Re-evaluate only visual kinematics. Never refresh simulated sensors.
    view.qpos.set(d.qpos);mj.mj_kinematics(m,view);
    const body=new Float32Array(7*m.nbody);
    body.set(view.xpos);body.set(view.xquat,3*m.nbody);
    return body;
  }
  function reset(k){
    if(m){view.delete();d.delete();m.delete()}
    c=cfg.cases[k];tick=0;rays=0;total=(c.deadline+1)*500;
    peak=lateral=overshoot=0;halt=-1;contact=false;scan=null;
    const boxes=c.boxes.map(([x,y,w,l,h])=>'<geom type="box" group="4" size="'+[w/2,l/2,h/2].join(' ')+'" pos="'+[x,y,h/2].join(' ')+'"/>').join('');
    m=mj.MjModel.from_xml_string(cfg.xml.replace('</worldbody>',boxes+'</worldbody>'),vfs);
    if(m.nu!==12||m.nbody!==18||m.nq!==19||m.nv!==18||m.sensor_adr[3]!==9||
       m.sensor_adr[1]!==3||m.opt.timestep!==.002)throw Error('Unexpected model');
    d=new mj.MjData(m);view=new mj.MjData(m);
    mj.mj_resetDataKeyframe(m,d,mj.mj_name2id(m,mj.mjtObj.mjOBJ_KEY.value,'home'));
    for(let j=0;j<m.ngeom;j++)m.geom_friction[3*j]=m.geom_bodyid[j]?Math.min(.6,c.mu):c.mu;
    mj.mj_forward(m,d);
    array(out,21).set([...p,c.seed,c.delay,c.loss,c.manual,c.blind,c.deadline]);
    array(api.limits(),24).set(m.actuator_ctrlrange);api.reset();
    return pose();
  }
  function step(record=true){
    const now=tick*.002;
    const buf=array(base,44);
    buf.set(d.qpos);buf.set(d.qvel,19);buf.set(d.sensordata.subarray(9,13),37);buf.set(d.sensordata.subarray(3,6),41);
    const startRays=rays;
    const start=record?pose():null;
    ops=record?[]:null;
    api.act(tick,record?1:0);
    const u=array(out,23);
    d.ctrl.set(array(base+44*8,12));
    const [x,y]=d.qpos;
    if(u[7]&&halt<0){halt=now;hx=x;hy=y}
    if(halt>=0)overshoot=Math.max(overshoot,Math.hypot(x-hx,y-hy));
    if(!contact&&d.ncon)contact=check(m,d);
    peak=Math.max(peak,u[9]);lateral=Math.max(lateral,Math.abs(y));
    mj.mj_step(m,d);tick++;
    const last=tick===total;
    if(!record&&!last)return;
    const data={tick,now,start,end:record?pose():null,ops,u:u.slice(),scan,rays:rays-startRays,contact,last};
    if(last){
      const result=[d.qpos[0],d.qpos[1],peak,lateral,+contact,u[1],halt,overshoot,Math.hypot(d.qvel[0],d.qvel[1])];
      if(!result.every(Number.isFinite))throw Error('Nonfinite result');
      Object.assign(data,{result,pass:judge(c,result),totalRays:rays});
    }
    return data;
  }
  const home=reset(0);
  const bodies=Array.from({length:m.nbody},(_,i)=>mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY.value,i));
  return {info:{...cfg,bodies,home},reset,step,get tick(){return tick},get total(){return total}};
}
