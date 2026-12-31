// Expose the MuJoCo 3.3.1 calls used by the verified modules. State stays
// inside one live mjData, independent of the IK / drawing mjData.
const enc = new TextEncoder();
const CMAX = 16384;
const ints = {
  geom_bodyid:1,geom_contype:1,geom_type:1,geom_matid:1,geom_group:1,geom_dataid:1,
  jnt_type:1,jnt_bodyid:1,jnt_qposadr:1,actuator_trnid:2,mesh_vertadr:1,mesh_vertnum:1,
  mesh_faceadr:1,mesh_facenum:1,mesh_face:3
};
function access(arr, fn){
  const buf=arr.getBuffer('f64');
  try { return fn(buf.data) } finally { buf.release() }
}

export function bridge(module){
  const {world:w,heap,FS,UTF8ToString}=module;
  const view=(at,n,T=Float64Array)=>new T(heap().buffer,at,n);
  const pull=(at,arr,n)=>access(arr,a=>a.set(view(at,n??a.length)));
  const push=(at,arr)=>access(arr,a=>view(at,a.length).set(a));
  const field=(key,n,T=Float64Array)=>view(w[key](),n,T).slice();
  const names=(key,n)=>Array.from({length:n},(_,i)=>UTF8ToString(w[key](i))||'');
  const v=w.buffer(8*4096), out=w.buffer(8*4096), rows=w.buffer(8*CMAX*8);
  let compiled='', metadata;
  function compile(xml){
    if(compiled===xml){w.reset(); return JSON.stringify(metadata)}
    if(compiled){w.close();compiled=''}
    const file='/world.xml';
    FS.writeFile(file,xml);
    const bytes=enc.encode(file+'\0'),ptr=w.buffer(bytes.length);
    heap().set(bytes,ptr);
    const code=w.xml(ptr);
    if(code!==331)throw Error('MuJoCo compiler '+code+' '+UTF8ToString(w.diagnosis()));
    if(w.nv()*3>4096)throw Error('Unexpected model dimensions');
    compiled=xml;
    const info={};
    for (const k of ['nq','nv','nu','ngeom','njnt','nbody','nmesh','nmeshface','nmeshvert','nmat',
                     'neq','ntendon','nplugin','nmocap','dt'])info[k]=w[k]();
    info.joints=names('name_joint',info.njnt);
    info.bodies=names('body_name',info.nbody);
    info.geoms=names('geom_name',info.ngeom);
    for (const [name,count] of Object.entries({qpos0:w.nq(),jnt_type:w.njnt(),jnt_bodyid:w.njnt(),
      jnt_qposadr:w.njnt(),jnt_range:2*w.njnt(),actuator_trnid:2*w.nu(),actuator_ctrlrange:2*w.nu(),
      geom_bodyid:w.ngeom(),geom_contype:w.ngeom()}))
      info[name]=Array.from(field(name,count,ints[name]?Int32Array:Float64Array));
    metadata=info;
    return JSON.stringify(info);
  }
  function scene(){
    const spec={...metadata};
    for(const [name,width] of Object.entries(ints)){
      if(name in spec)continue;
      const count=name==='mesh_face'?w.nmeshface():name.startsWith('mesh_')?w.nmesh():w.ngeom();
      spec[name]=field(name,count*width,Int32Array);
    }
    for (const [name,n] of Object.entries({geom_pos:w.ngeom()*3,geom_quat:w.ngeom()*4,geom_size:w.ngeom()*3}))
      spec[name]=field(name,n);
    spec.geom_rgba=field('geom_rgba',w.ngeom()*4,Float32Array);
    spec.mat_rgba=field('mat_rgba',w.nmat()*4,Float32Array);
    spec.mesh_vert=field('mesh_vert',w.nmeshvert()*3,Float32Array);
    return spec;
  }
  function pose(){
    w.view();
    return {q:field('qpos',w.nq()),xyz:field('draw_xpos',3*w.nbody()),mat:field('draw_xmat',9*w.nbody())};
  }
  const api={
    compile,
    fk(kind,q,dq,x,R){
      if(kind!==1){
        push(w.draw_pos(),q);
        push(w.planner_velocity(),dq);
      }
      w.planner_fk(kind);
      if(kind!==1){
        pull(w.draw_xpos(),x);
        pull(w.draw_xmat(),R);
      }
    },
    start(q,dq,x,R){
      w.reset();
      push(w.qpos(),q);
      push(w.qvel(),dq);
      w.forward();
      pull(w.xpos(),x);
      pull(w.xmat(),R);
    },
    mul(dst,src){push(v,src); w.mul(out,v); pull(out,dst)},
    jac(live,dst,point,bid){push(v,point); w.jac(live?1:0,out,v,bid); pull(out,dst)},
    first(bias,x,R){
      w.step1();
      pull(w.qfrc_bias(),bias);
      pull(w.xpos(),x);
      pull(w.xmat(),R);
    },
    second(ctrl,q,dq,contacts,efc){
      push(w.ctrl(),ctrl);
      w.step2();
      if(w.warning() || w.passive()!==0)throw Error('Physics warning or unauthorized object force');
      pull(w.qpos(),q);
      pull(w.qvel(),dq);
      const count=w.contacts(rows,CMAX);
      if(count<0 || w.nefc()>CMAX*6)throw Error('Contact capacity exceeded');
      pull(rows,contacts,count*8);
      pull(w.efc_force(),efc,w.nefc());
      return count;
    }
  };
  return {api,scene,pose,raw:()=>({q:field('qpos',w.nq()),v:field('qvel',w.nv()),ctrl:field('ctrl',w.nu())})};
}
