import init from '../vendor/mj42/init.js';

export async function world(data){
  const {wasmBinary,xml,vfs:files,z,spec,states}=data;
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='4.2.0')throw Error('MuJoCo 4.2.0 required');
  const vfs=new mj.MjVFS();
  let m;
  try{
    for(const [name,bytes] of files)vfs.addBuffer(name,bytes);
    m=mj.MjModel.from_xml_string(xml,vfs);
  }finally{vfs.delete();files.clear()}
  if(m.nq!==35||m.nu!==24||m.nbody!==77||m.ngeom!==1516||m.nmesh!==1676||
     mj.mj_stateSize(m,z.sig)!==z.nstate||states.length!==spec.stride*spec.count)throw Error('Unexpected flat60 model');
  const d=new mj.MjData(m),updates=new Map(z.patches),params={};
  const original={};
  for(const [,fields] of z.patches)for(const field of Object.keys(fields)){
    if(!(field in original))original[field]=m[field].slice();
  }
  function reset(){
    mj.mj_resetData(m,d);
    for(const [k,x] of Object.entries(original))m[k].set(x);
  }
  function restore(i){
    if(i===0)reset();
    // Apply only the scenario's contact/drive calibration, DT switches and
    // stiction settings. Full robot kinematics come from the author archive.
    for(const [field,[j,v]] of Object.entries(updates.get(i)||{})){
      const dst=m[field];
      for(let k=0;k<j.length;k++)dst[j[k]]=v[k];
    }
    const x=states.subarray(i*spec.stride,(i+1)*spec.stride);
    m.opt.timestep=x[1];m.opt.noslip_iterations=x[2];
    mj.mj_setState(m,d,x.subarray(103),z.sig);
    if(d.time!==x[0])throw Error('Bad checkpoint');
    if(!i){
      const range=k=>z.act.map(a=>Array.from(m[k].subarray(2*a,2*a+2)));
      params.range=range('actuator_ctrlrange');params.flim=range('actuator_forcerange');
    }
    return {q:d.qpos.slice(),input:x.subarray(0,103)};
  }
  function poses(){
    mj.mj_kinematics(m,d);
    const a=new Float32Array(7*m.nbody);
    a.set(d.xpos);a.set(d.xquat,3*m.nbody);
    return a;
  }
  function step(target){
    if(target.length!==20||!target.every(Number.isFinite))throw Error('Invalid servo output');
    const ctrl=d.ctrl;
    for(let k=0;k<target.length;k++)ctrl[z.act[k]]=target[k];
    mj.mj_step(m,d);
    return {t:d.time,ncon:d.ncon,pose:poses()};
  }
  function geometry(){
    const copy={};
    for(const key of ['geom_group','geom_matid','geom_rgba','geom_bodyid','geom_pos','geom_quat','geom_size',
      'geom_dataid','geom_type','mat_rgba','mesh_vertadr','mesh_vertnum','mesh_faceadr','mesh_facenum',
      'mesh_vert','mesh_face']){
      copy[key]=m[key].slice();
    }
    const names=(k,n)=>Array.from({length:n},(_,i)=>mj.mj_id2name(m,mj.mjtObj['mjOBJ_'+k].value,i)||'');
    copy.bodies=names('BODY',m.nbody);copy.names=names('GEOM',m.ngeom);
    // Transport only the three UV atlases used on the robot shell. GitHub
    // supplies all source textures and meshes at runtime.
    copy.finish={};
    for(const [j,name] of copy.names.entries())if(name.startsWith('finish_')){
      const k=m.geom_dataid[j],f=3*m.mesh_faceadr[k],v=2*m.mesh_texcoordadr[k];
      const a=m.mat_texid[10*m.geom_matid[j]+1],start=Number(m.tex_adr[a]);
      const width=m.tex_width[a],height=m.tex_height[a];
      if(a<0||m.tex_nchannel[a]!==3)throw Error('Unexpected shell material');
      copy.finish[j]={width,height};
      copy['uv'+j]=m.mesh_texcoord.slice(v,v+2*m.mesh_texcoordnum[k]);
      copy['faces'+j]=m.mesh_facetexcoord.slice(f,f+3*m.mesh_facenum[k]);
      copy['rgb'+j]=m.tex_data.slice(start,start+3*width*height);
    }
    return copy;
  }
  return {step,poses,params,restore,geometry,m,d};
}
