import init from '../vendor/mujoco.js';

export async function unpack(url,signal){
  const r=await fetch(url,{signal});
  if(!r.ok)throw Error('Missing asset '+url.pathname);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export async function world(meshes,metadata,signal){
  const wasmBinary=await unpack(new URL('../vendor/mujoco.bin',import.meta.url),signal);
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='3.15.0')throw Error('Expected MuJoCo 3.15.0');
  const vfs=new mj.MjVFS(),force=new mj.DoubleBuffer(6);
  const names=Object.entries(metadata.meshes);
  if(names.length!==59)throw Error('Missing Unitree mesh');
  for(const [key,[off,n]] of names)
    vfs.addBuffer('/snow/assets/'+key,meshes.subarray(off,off+n));
  let m,d,display,spec,info;
  function model(xml){
    if(xml===spec)return info;
    for(const v of [display,d,m])v?.delete();
    m=d=display=spec=null;
    m=mj.MjModel.from_xml_string(xml,vfs);
    if(m.nq!==43||m.nv!==41||m.nu!==29||m.nbody!==61||m.ngeom!==115||m.npair!==16||
       m.nmesh!==59||m.opt.timestep!==.001)throw Error('Unexpected G1 or course model');
    d=new mj.MjData(m);
    display=new mj.MjData(m);
    const names=(k,n)=>Array.from({length:n},(_,i)=>mj.mj_id2name(m,mj.mjtObj['mjOBJ_'+k].value,i)||'');
    info=JSON.stringify({geoms:names('GEOM',m.ngeom),bodies:names('BODY',m.nbody),dt:m.opt.timestep,
      g1:[...m.pair_geom1],g2:[...m.pair_geom2],friction:[...m.pair_friction]});
    spec=xml;
    return info;
  }
  function sync(a){
    a.set(d.qpos);a.set(d.qvel,43);a.set(d.ctrl,84);
    a.set(d.xpos,113);a.set(d.xmat,296);
    if(d.ncon>128)throw Error('Contact capacity exceeded');
    a[845]=d.ncon;
    if(d.ncon){
      const contacts=d.contact;
      try{
        for(let i=0;i<d.ncon;i++){
          const c=contacts.get(i),at=846+11*i;
          try{
            a.set(c.geom,at);a.set(c.pos,at+2);
            mj.mj_contactForce(m,d,i,force);
            a.set(force.GetView(),at+5);
          }finally{c.delete()}
        }
      }finally{contacts.delete()}
    }
    return d.time;
  }
  function reset(xml,friction,memory){
    model(xml);
    const cf=friction.getBuffer('f64'),buf=memory.getBuffer('f64');
    try{
      m.pair_friction.set(cf.data);
      mj.mj_resetData(m,d);
      return sync(buf.data);
    }finally{cf.release();buf.release()}
  }
  function advance(memory,step){
    const buf=memory.getBuffer('f64'),a=buf.data;
    try{
      d.ctrl.set(a.subarray(84,113));
      if(step)mj.mj_step(m,d);
      else{
        d.qpos.set(a.subarray(0,43));d.qvel.set(a.subarray(43,84));
        mj.mj_forward(m,d);
      }
      return sync(a);
    }finally{buf.release()}
  }
  function pose(){
    // A second MjData lets the viewer use the just-integrated qpos without
    // changing xmat or contact data that verify.run reads after mj_step.
    display.qpos.set(d.qpos);
    mj.mj_kinematics(m,display);
    const values=new Float32Array(7*m.nbody);
    values.set(display.xpos);values.set(display.xquat,m.nbody*3);
    return values;
  }
  function geometry(){
    const {geoms,bodies}=JSON.parse(info);
    const entries=[];
    const vec=(k,i,n)=>Array.from(m[k].subarray(i*n,(i+1)*n));
    for(let i=0;i<m.ngeom;i++){
      if(m.geom_group[i]===3||!m.geom_bodyid[i])continue;
      const mesh=m.geom_dataid[i],mat=m.geom_matid[i];
      const item={name:geoms[i],body:m.geom_bodyid[i],type:m.geom_type[i],pos:vec('geom_pos',i,3),
        quat:vec('geom_quat',i,4),size:vec('geom_size',i,3),rgba:mat>=0?vec('mat_rgba',mat,4):vec('geom_rgba',i,4)};
      if(mesh>=0){
        const va=3*m.mesh_vertadr[mesh],fa=3*m.mesh_faceadr[mesh];
        item.vertices=new Float32Array(m.mesh_vert.subarray(va,va+3*m.mesh_vertnum[mesh]));
        item.faces=new Uint32Array(m.mesh_face.subarray(fa,fa+3*m.mesh_facenum[mesh]));
      }
      entries.push(item);
    }
    return {entries,bodies,parents:[...m.body_parentid],jointBodies:[...m.jnt_bodyid].slice(1,30),joints:Array.from({length:29},(_,i)=>
      mj.mj_id2name(m,mj.mjtObj.mjOBJ_JOINT.value,1+i)),limits:[...m.actuator_ctrlrange]};
  }
  Object.assign(globalThis,{snowVersion:mj.mj_versionString(),snowModel:model,snowReset:reset,snowAdvance:advance});
  return {pose,geometry};
}
