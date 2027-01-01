// Transport NumPy arrays between Pyodide and MuJoCo 4.1.0's WebAssembly heap.
// There is one independent MjData for each walk. Drawing uses a third, read-only copy.
export function world(mj){
  const slots=[];
  const constants=['body_mass','body_inertia','dof_armature','jnt_range','geom_solref',
    'geom_priority','geom_solimp','geom_friction','body_ipos','qpos0'];
  const friction=['dof_frictionloss','dof_damping'];
  const state=['qpos','qvel','ctrl','qfrc_bias','qfrc_constraint','qfrc_actuator','site_xpos'];
  const out4=new mj.DoubleBuffer(4),out9=new mj.DoubleBuffer(9),J=new mj.DoubleBuffer(63);
  function compile(scene,robot){
    if(slots.length>2)throw Error('Unexpected third simulation');
    mj.FS.writeFile('/duck/robot_allcollisions.xml',robot);
    mj.FS.writeFile('/duck/scene_allcollisions.xml',scene);
    const m=mj.MjModel.from_xml_path('/duck/scene_allcollisions.xml');
    if(!m||m.nq!==22||m.nv!==21||m.nu!==15||m.nbody!==17||m.nmesh!==39||m.ngeom!==(slots.length===2?123:124))
      throw Error('Unexpected MicroDuck MJCF');
    const d=new mj.MjData(m),draw=slots.length===2?null:new mj.MjData(m);
    const names=(type,length)=>Array.from({length},(_,i)=>mj.mj_id2name(m,mj.mjtObj['mjOBJ_'+type].value,i)||'');
    const labels={body:names('BODY',m.nbody),site:names('SITE',m.nsite),geom:names('GEOM',m.ngeom),
      key:names('KEY',m.nkey),actuator:names('ACTUATOR',m.nu)};
    const fixed={};
    for(const n of ['geom_bodyid','actuator_trnid','jnt_qposadr','jnt_dofadr','dof_jntid'])fixed[n]=Array.from(m[n]);
    const initial={},size={};
    for(const key of [...constants,...friction]){
      initial[key]=Array.from(m[key]);
      size[key]=m[key].length;
    }
    for(const key of state)size[key]=d[key].length;
    Object.assign(size,{time:1,contact:6*256,ncon:1,efc_id:2048,efc_type:2048,efc_force:2048,nefc:1,
      point:3,jac:63,arg:1});
    let count=0;
    const offsets={};
    for(const [field,n] of Object.entries(size)){offsets[field]=count;count+=n}
    const id=slots.length;
    slots.push({m,d,draw,size,offsets,labels,initial});
    return JSON.stringify({id,count,offsets,size,initial,fixed,labels,timestep:m.opt.timestep});
  }
  function call(id,op,buffer,arg=0){
    const {m,d,offsets:o,size}=slots[id];
    const v=buffer.getBuffer('f64'),a=v.data;
    const field=key=>a.subarray(o[key],o[key]+size[key]);
    try{
      if(op==='jac'){
        mj.mj_jac(m,d,J,null,field('point'),arg);a.set(J.GetView(),o.jac);
        return;
      }
      if(op==='constants'){
        for(const key of constants)m[key].set(field(key));
        m.opt.timestep=a[o.arg];
        if(m.opt.timestep!==.005)throw Error('Expected a 5 ms physics step');
      }
      for(const key of friction)m[key].set(field(key));
      if(op==='reset')mj.mj_resetDataKeyframe(m,d,arg);
      else{
        for(const key of ['qpos','qvel','ctrl'])d[key].set(field(key));
        if(op==='step')mj.mj_step(m,d);
        else if(op==='forward')mj.mj_forward(m,d);
        else if(op==='constants')mj.mj_setConst(m,d);
        else throw Error('Unexpected dynamics call '+op);
      }
      for(const key of state)a.set(d[key],o[key]);
      a[o.time]=d.time;
      const n=d.efc_id.length;
      if(n>size.efc_id||n!==d.efc_type.length||n!==d.efc_force.length)throw Error('Constraint buffer');
      a[o.nefc]=n;
      for(const key of ['efc_id','efc_force','efc_type'])a.set(d[key],o[key]);
      const list=d.contact;
      try{
        const count=list.size();
        if(count*6>size.contact)throw Error('Contact buffer');
        a[o.ncon]=count;
        for(let i=0;i<count;i++){
          const hit=list.get(i);
          try{
            const j=o.contact+i*6;
            a[j]=hit.geom1;a[j+1]=hit.geom2;a[j+2]=hit.dist;
            a.set(hit.pos,j+3);
          }finally{hit.delete()}
        }
      }finally{list.delete()}
    }finally{v.release()}
  }
  function rotate(op,buffer){
    const view=buffer.getBuffer('f64'),p=view.data;
    try{
      if(op==='multiply')mj.mju_mulQuat(out4,p.subarray(0,4),p.subarray(4,8));
      else if(op==='matrix')mj.mju_quat2Mat(out9,p.subarray(0,4));
      else{
        out4.GetView().set(p.subarray(0,4));
        if(op==='integrate')mj.mju_quatIntegrate(out4,p.subarray(4,7),p[8]);
        else if(op==='normalize')mj.mju_normalize4(out4);
        else throw Error('Unexpected rotation');
      }
      p.set((op==='matrix'?out9:out4).GetView(),9);
    }finally{view.release()}
  }
  function pose(id){
    const {m,d,draw}=slots[id];
    draw.qpos.set(d.qpos);
    mj.mj_kinematics(m,draw);
    return {p:Float32Array.from(draw.xpos),q:Float32Array.from(draw.xquat)};
  }
  function artwork(){
    const {m,labels}=slots[0];
    const meshes={},items=[],materials=m.mat_rgba;
    for(let i=2;i<m.ngeom;i++){
      if(m.geom_group[i]!==2||m.geom_type[i]!==mj.mjtGeom.mjGEOM_MESH.value)continue;
      const id=m.geom_dataid[i];
      if(!meshes[id]){
        const a=m.mesh_vertadr[id],b=m.mesh_faceadr[id];
        meshes[id]={v:m.mesh_vert.slice(3*a,3*(a+m.mesh_vertnum[id])),
          f:m.mesh_face.slice(3*b,3*(b+m.mesh_facenum[id]))};
      }
      const mid=m.geom_matid[i],rgba=mid===-1?m.geom_rgba.subarray(4*i,4*i+4):materials.subarray(4*mid,4*mid+4);
      items.push({mesh:id,body:m.geom_bodyid[i],p:Array.from(m.geom_pos.subarray(3*i,3*i+3)),
        q:Array.from(m.geom_quat.subarray(4*i,4*i+4)),rgba:Array.from(rgba)});
    }
    if(!items.length)throw Error('MicroDuck has no visual geoms');
    return {meshes,items,labels};
  }
  function reset(id){
    const {m,d}=slots[id];mj.mj_resetData(m,d);
  }
  const frictionId=mj.mjtConstraint.mjCNSTR_FRICTION_DOF.value;
  return {bindings:{compile,call,frictionId,rotate,reset,version:mj.mj_versionString()},artwork,pose,slots};
}
