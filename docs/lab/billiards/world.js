// The Python program owns the planner and controller. The MuJoCo 4.2 WASM
// instance owns all solver state, including the mass matrix and warm start.
import init from '../vendor/mj42/init.js';

export async function engine(){
  const r=await fetch(new URL('../vendor/mj42/mujoco.bin',import.meta.url));
  if(!r.ok)throw Error('MuJoCo '+r.status);
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  return mj;
}

export function world(mj,bytes,meshes,validation=false){
  const vfs=new mj.MjVFS();
  for(const [name,[offset,n]] of Object.entries(meshes)){
    const file='/game/env/panda/assets/'+name;
    vfs.addBuffer(file,bytes.subarray(offset,offset+n));
  }
  let m,d,preview,scalar,matrix,spec,info,scene,nv,nq,steps,series,layout;
  const calls=new Map();
  function mark(k){calls.set(k,(calls.get(k)||0)+1)}
  function release(){
    for(const o of [scalar,matrix,d,preview,m])o?.delete();
    m=d=preview=scalar=matrix=undefined;
  }
  function geometry(){
    const bodies=Array.from({length:m.nbody},(_,i)=>mj.mj_id2name(m,mj.mjtObj.mjOBJ_BODY.value,i)||'');
    const geoms=Array.from({length:m.ngeom},(_,i)=>mj.mj_id2name(m,mj.mjtObj.mjOBJ_GEOM.value,i)||'');
    const items=[];
    const vec=(k,i,n)=>Array.from(m[k].subarray(i*n,i*n+n));
    for(let i=0;i<m.ngeom;i++){
      // The visual-only Panda geometry lives in the gallery's Apache pack.
      if(m.geom_group[i]===3||m.geom_group[i]===2&&bodies[m.geom_bodyid[i]]!=='cue')continue;
      items.push({name:geoms[i],body:m.geom_bodyid[i],type:m.geom_type[i],
        size:vec('geom_size',i,3),pos:vec('geom_pos',i,3),quat:vec('geom_quat',i,4),
        rgba:vec('geom_rgba',i,4)});
    }
    scene={items,bodies};
    return {bodies,geoms};
  }
  function model(xml){
    mark('MjModel.from_xml_string');
    if(spec===xml)return info;
    release();
    m=mj.MjModel.from_xml_string(xml,vfs);
    d=new mj.MjData(m);
    // A separate data object keeps viewer kinematics out of the solver.
    preview=new mj.MjData(m);
    nv=m.nv;nq=m.nq;
    if(m.opt.timestep!==.0005||m.nu!==8||![37,58].includes(nq))throw Error('Unexpected Panda model');
    scalar=new mj.DoubleBuffer(nv);matrix=new mj.DoubleBuffer(3*nv);
    const meta={nq,nv,nu:m.nu,ngeom:m.ngeom,...geometry()};
    for(const k of ['qpos0','jnt_range','actuator_ctrlrange','dof_damping','body_geomadr','geom_bodyid'])
      meta[k]=Array.from(m[k]);
    layout={};let offset=0;
    for(const [name,n] of Object.entries({qpos:nq,qvel:nv,ctrl:m.nu,qfrc_bias:nv,qfrc_passive:nv,
      qacc:nv,x:3*nv,y:3*nv,time:1,pairs:512})){
      layout[name]=offset;offset+=n;
    }
    spec=xml;info=JSON.stringify(meta);
    return info;
  }
  function reset(){
    mj.mj_resetData(m,d);steps=0;
    if(validation)series=new Float64Array(1880*nq);
    mark('MjData');
  }
  function body(id){
    return JSON.stringify({xpos:[...d.xpos.slice(id*3,id*3+3)],xmat:[...d.xmat.slice(id*9,id*9+9)]});
  }
  function command(name,buf=null,id=0){
    mark(name);
    if(!buf){mj[name](m,d);return}
    const view=buf.getBuffer('f64'),a=view.data,l=layout;
    try{
      if(name==='mj_mulM'){
        mj.mj_mulM(m,d,scalar,a.subarray(l.x,l.x+nv));a.set(scalar.GetView(),l.y);return;
      }
      if(name==='mj_rne'){
        mj.mj_rne(m,d,0,scalar);a.set(scalar.GetView(),l.y);return;
      }
      if(name==='mj_jac'){
        mj.mj_jac(m,d,matrix,null,a.subarray(l.x,l.x+3),id);a.set(matrix.GetView(),l.y);return;
      }
      if(name==='mj_solveM'){
        for(let i=0;i<3*nv;i+=nv){
          mj.mj_solveM(m,d,scalar,a.subarray(l.x+i,l.x+i+nv));a.set(scalar.GetView(),l.y+i);
        }
        return;
      }
      if(name==='mj_step'){
        d.ctrl.set(a.subarray(l.ctrl,l.ctrl+m.nu));
        mj.mj_step(m,d);
        if(validation&&steps%10===0)series.set(d.qpos,steps/10*nq);
        steps++;
      }else{
        d.qpos.set(a.subarray(l.qpos,l.qpos+nq));
        if(name==='mj_fwdPosition'){
          mj.mj_fwdPosition(m,d);
        }else{
          d.qvel.set(a.subarray(l.qvel,l.qvel+nv));
          if(name==='mj_kinematics'){mj.mj_kinematics(m,d);return}
          if(name!=='mj_forward')throw Error('Unknown MuJoCo operation '+name);
          d.ctrl.set(a.subarray(l.ctrl,l.ctrl+m.nu));
          mj.mj_forward(m,d);
        }
      }
      if(name!=='mj_fwdPosition'){
        a.set(d.qpos,l.qpos);a.set(d.qvel,l.qvel);a.set(d.qfrc_bias,l.qfrc_bias);
        a.set(d.qfrc_passive,l.qfrc_passive);a[l.time]=d.time;
      }
      const count=d.ncon;
      if(count>256)throw Error('Contact buffer capacity exceeded');
      if(count){
        const contacts=d.contact;
        try{
          for(let i=0;i<count;i++){
            const c=contacts.get(i);
            try{a[l.pairs+2*i]=c.geom1;a[l.pairs+2*i+1]=c.geom2}
            finally{c.delete()}
          }
        }finally{contacts.delete()}
      }
      return count;
    }finally{view.release()}
  }
  function pose(){
    preview.qpos.set(d.qpos);
    mj.mj_kinematics(m,preview);
    return {xyz:preview.xpos.slice(),quat:preview.xquat.slice(),time:d.time,steps};
  }
  function log(){
    const list=Array.from(calls,([op,n])=>[op,n]);calls.clear();return list;
  }
  return {model,reset,body,command,pose,log,
    get scene(){return scene},get series(){return series},
    close(){release();vfs.delete()}};
}
