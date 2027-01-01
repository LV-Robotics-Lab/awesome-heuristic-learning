import {solver,world} from '../vendor/mj315/index.js?v=contacts';
import {decode} from '../vendor/mj315/compact.js';
import {verified} from '../upstream.js';
import {asset,manifest} from './sources.js';

const pixels=2*540*960*3;

export function bridge(base,plan,extra){
  const result=new Uint8Array(plan.size);
  let i=0;
  for(const [at,n] of plan.ops){
    const src=at<0?extra.subarray(-at-1,-at-1+n):base.subarray(at,at+n);
    if(src.length!==n)throw Error('Invalid single-box block');
    result.set(src,i);i+=n;
  }
  if(i!==result.length)throw Error('Incomplete single-box model');
  return result;
}
export function patch(target,bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  for(let i=0;i<bytes.length;){
    const at=v.getUint32(i,true),n=v.getUint32(i+4,true);
    if(i+n+8>bytes.length||at+n>target.length)throw Error('Malformed model constants');
    target.set(bytes.subarray(i+8,i+8+n),at);i+=8+n;
  }
}
export function shape(m,props){
  const parts=[],proxies=[],names=props.bodies;
  for(let i=0;i<m.ngeom;i++){
    const g=props.geoms[i],type=m.geom_type[i],proxy=g.name.startsWith('wp_');
    if(m.geomName(i)!==g.name||m.geom_bodyid[i]!==g.body)throw Error('Inconsistent geom metadata');
    if(!proxy&&m.geom_group[i]>=3)continue;
    const mat=m.geom_matid[i],id=mat<0?i:mat,rgba=(mat<0?m.geom_rgba:m.mat_rgba).slice(id*4,id*4+4);
    const item={...g,rgba,id:i,mesh:m.geom_dataid[i]};
    if(type!==6&&type!==7)throw Error('Unexpected visible shape '+type);
    if(proxy)proxies.push(item);
    else parts.push(item);
  }
  const meshes=[];
  for(let i=0;i<m.nmesh;i++){
    const a=m.mesh_vertadr[i]*3,b=m.mesh_faceadr[i]*3;
    meshes.push({
      vertices:m.mesh_vert.slice(a,a+3*m.mesh_vertnum[i]),
      faces:Uint32Array.from(m.mesh_face.subarray(b,b+3*m.mesh_facenum[i]))
    });
  }
  return {names,meshes,parts,proxies};
}
export function buffer(proxy,fn,kind='f64'){
  const b=proxy.getBuffer(kind);
  try{return fn(b.data)}finally{b.release()}
}

export async function physics(signal,{mesh=true,armDot=true,fast=true}={}){
  const [spec,e,anchor]=await Promise.all([manifest('models',signal),solver(signal,fast),
    asset('inputs/camera.bin',signal)]);
  if(armDot)e.arm64_dot();
  const {compact,payload}=spec.v2;
  const base=decode(await asset('robot.bin',signal,payload),compact);
  await verified(base,compact.model);
  await verified(anchor,spec.v2['300'].rgb);
  const plan=spec.v1.conversion;
  let extra,sim,selected,pair,mask,params,controlCount,contacts;
  let bits,lastHash;
  function capture(dst){
    const d=sim.data;
    dst.set(d.qpos,6);dst.set(d.qvel,19);
    dst.set(d.xpos,31);dst.set(d.xmat,31+d.xpos.length);
    const n=e.ncon(),off=31+d.xpos.length+d.xmat.length;
    if(off+1+2*n>dst.length)throw Error('Contact list overflow');
    dst[off]=n;bits=0;contacts=[];
    for(let i=0;i<n;i++){
      const a=e.contact_geom(i,0),b=e.contact_geom(i,1);
      dst[off+1+2*i]=a;dst[off+2+2*i]=b;
      const x=params.geoms[a].name,y=params.geoms[b].name;
      if(x.startsWith('wp_')||y.startsWith('wp_')){
        const [object,peer]=x.startsWith('wp_')?[x,y]:[y,x];
        if(peer==='finger')bits|=1;
        if(peer==='jaw')bits|=2;
        if(peer==='target_pad_geom')bits|=4;
        contacts.push([object,peer,e.contact_dist(i)]);
      }
    }
  }
  async function prepare(c){
    const v=c.geometry,layout=String(c.seed)+(c.flip?'r':'');
    if(!['v1','v2'].includes(v)||!['v1','v2'].includes(c.program)||
       !Number.isSafeInteger(c.seed)||!Object.hasOwn(spec[v],layout))throw Error('Invalid SO-101 layout');
    const group=spec[v][layout];
    params=spec[v];
    const bytes=group.file?await asset(group.file,signal):new Uint8Array();
    if(lastHash!==group.model){
      sim?.model.delete();sim=null;
      if(v==='v1'&&!extra)extra=await asset('bridge.bin',signal,plan.digest);
      const model=v==='v2'?base.slice():bridge(base,plan,extra);
      patch(model,bytes.subarray(0,group.delta));
      await verified(model,group.model);
      sim=world(e,model);lastHash=group.model;
    }
    sim.mj_resetData();
    if(sim.model.opt.timestep!==.002||sim.model.nu!==6||sim.model.nq!==13||
       sim.model.nv!==12||sim.model.nbody!==params.bodies.length||
       sim.model.ngeom!==params.geoms.length)throw Error('Unexpected MuJoCo model');
    const ref=group.reuse?spec.v2[layout]:group;
    const diff=group.reuse?(ref.file?await asset(ref.file,signal):new Uint8Array()):bytes;
    const xor=diff.subarray(ref.delta);
    if(xor.length&&xor.length!==pixels)throw Error('Incomplete RGB pair');
    pair=anchor.slice();
    for(let i=0;i<xor.length;i++)pair[i]^=xor[i];
    await verified(pair,group.rgb);
    controlCount=0;selected=group;mask=null;contacts=[];
    return JSON.stringify({before:params.before,settings:group.settings,limits:params.limits,xml:group.xml,
      geoms:params.geoms,names:params.bodies});
  }
  const host={
    step(array,count){
      const d=sim.data;
      if(count!==(controlCount?10:150))throw Error('Unexpected time step');
      buffer(array,buf=>{
        if(!controlCount)d.qpos.set(buf.subarray(6,19));
        d.ctrl.set(buf.subarray(0,6));
        for(let i=0;i<count;i++)sim.mj_step();
        capture(buf);
      });
      controlCount++;
      if(e.warning())throw Error('MuJoCo solver warning');
    },
    initial(array){buffer(array,b=>{b.set(sim.data.qpos,6);b.set(sim.data.qvel,19)})},
    frame(i){
      if(i<0||i>1||controlCount!==1||Math.abs(sim.data.time-.3)>1e-12)throw Error('Invalid reset photograph');
      return pair.subarray(pixels/2*i,pixels/2*(i+1));
    },
    sendMask(array){mask=buffer(array,a=>a.slice(),'u8')}
  };
  function observe(event,record){
    const d=sim.data;
    event.time=d.time;
    event.yieldFrame=!['command','step','peak'].includes(event.kind);
    if(event.kind==='setup'||event.kind==='step'){
      if(mesh){
        event.pose={pos:d.xpos.slice(),rot:d.xmat.slice(),q:d.qpos.slice(),speed:d.qvel.slice()};
        if(event.kind==='setup')event.scene=shape(sim.model,params);
      }
      if(record){
        const p=params.bodies.indexOf('white_part');
        record([...d.ctrl,...d.qpos,...d.qvel,...d.xpos.subarray(p*3,p*3+3),...d.xmat.subarray(p*9,p*9+9),bits,d.time]);
      }
      event.contacts=contacts;
      event.bits=bits;
      event.ctrl=Array.from(d.ctrl);
      event.z=d.xpos[params.bodies.indexOf('white_part')*3+2]*1000;
    }
    if(event.kind==='images'){
      if(event.rgb!==selected.rgb||event.digests.length!==2||
          event.digests.some((hash,i)=>hash!==selected.pair[i]))throw Error('Python RGB input mismatch');
      if(mesh)event.pixels=pair;
    }
    if(event.kind==='mask'){
      if(mesh)event.mask=mask;
      mask=null;
    }
    return event;
  }
  return {host,observe,prepare,accelerated:!!e.probe};
}
