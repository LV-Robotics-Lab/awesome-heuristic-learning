// Only C fields used by the two published experiments cross this boundary.
const floats=Float64Array,ints=Int32Array;
function buf(a,fn){
  const b=a.getBuffer('f64');
  try{return fn(b.data)}finally{b.release()}
}
export function bridge(module){
  const {world:w,heap,FS,UTF8ToString}=module;
  const view=(at,n,T=floats)=>new T(heap().buffer,at,n);
  const pull=(at,a,n)=>buf(a,b=>b.set(view(at,n??b.length)));
  const push=(at,a)=>buf(a,b=>view(at,b.length).set(b));
  const field=(name,count,type)=>view(w[name](),count,type).slice();
  const names=(fn,n)=>Array.from({length:n},(_,i)=>UTF8ToString(w[fn](i))||'');
  const xyz=w.buffer(8*4096),rot=w.buffer(8*4096),point=w.buffer(24);
  const cap=4096,table=w.buffer(cap*14*8);
  let compiled='',meta;
  function compile(xml){
    if(compiled!==xml){
      if(compiled){w.recycle();w.close();compiled=''}
      FS.writeFile('/model.xml',xml);
      const path=new TextEncoder().encode('/model.xml\0'),p=w.buffer(path.length);
      heap().set(path,p);
      const status=w.xml(p);
      if(status!==332)throw Error('MuJoCo compiler · '+status+' · '+UTF8ToString(w.diagnosis()));
      if(w.nv()*3>4096)throw Error('Unexpected Jacobian size');
      const m={};
      for(const k of ['nq','nv','nu','nbody','njnt','ngeom','nmesh','nmeshface','nmeshvert',
        'neq','nsensor','nsensordata','nmat','dt'])m[k]=w[k]();
      for(const key of ['body','actuator','joint','mesh','sensor','geom']){
        const n=key==='actuator'?m.nu:key==='joint'?m.njnt:m['n'+key];
        m[key+'_names']=names(key==='joint'?'name_joint':key+'_name',n);
      }
      const arrays=(a,t)=>{for(const [name,n] of Object.entries(a))m[name]=Array.from(field(name,n,t))};
      arrays({jnt_type:m.njnt,body_jntadr:m.nbody,sensor_adr:m.nsensor,sensor_dim:m.nsensor,
        jnt_qposadr:m.njnt,geom_bodyid:m.ngeom,geom_type:m.ngeom,geom_group:m.ngeom,
        geom_dataid:m.ngeom,geom_matid:m.ngeom,actuator_trnid:2*m.nu},ints);
      arrays({body_mass:m.nbody,body_gravcomp:m.nbody,body_subtreemass:m.nbody,
        qpos0:m.nq,jnt_range:2*m.njnt,actuator_forcerange:2*m.nu,
        actuator_gainprm:10*m.nu,actuator_biasprm:10*m.nu,
        geom_pos:3*m.ngeom,geom_quat:4*m.ngeom,geom_size:3*m.ngeom},floats);
      arrays({geom_rgba:4*m.ngeom,mat_rgba:4*m.nmat},Float32Array);
      compiled=xml;meta=m;
    }
    w.initialize(meta.nsensor>0?1:0);
    return JSON.stringify(meta)
  }
  function scene(withMesh=true){
    const m={...meta};
    if(withMesh){
      for(const k of ['mesh_faceadr','mesh_facenum','mesh_vertadr','mesh_vertnum'])m[k]=field(k,m.nmesh,ints);
      m.mesh_face=field('mesh_face',m.nmeshface*3,ints);
      m.mesh_vert=field('mesh_vert',m.nmeshvert*3,Float32Array);
    }
    return m;
  }
  function pose(){
    // The archive stores the measured transforms. Never advance the solver for a draw.
    return {xyz:field('xpos',w.nbody()*3),R:field('xmat',w.nbody()*9)};
  }
  const api={
    compile,
    fk(s,q,v,x,r,o){
      push(w.field(s,0),q);push(w.field(s,1),v);w.eval_state(s,0,1);
      pull(w.field(s,2),x);pull(w.field(s,3),r);pull(w.field(s,4),o)
    },
    com(s,c){w.eval_state(s,1,1);pull(w.field(s,5),c)},
    vel(s){w.eval_state(s,2,1)},
    rne(s,out){w.eval_state(s,3,1);pull(w.field(s,6),out)},
    jac(s,lin,angular,p,id){
      if(p)push(point,p);
      w.jac(s,xyz,angular?rot:0,p?point:0,id);
      pull(xyz,lin);if(angular)pull(rot,angular)
    },
    live(op,n,q,v,u,x,r,o,com,sensors,torques,qforce,external){
      push(w.qpos(),q);push(w.qvel(),v);push(w.ctrl(),u);
      w.eval_state(0,op,n);
      if(w.warning())throw Error('MuJoCo warning at '+w.time());
      pull(w.qpos(),q);pull(w.qvel(),v);
      if(meta.nsensor||op===4){
        pull(w.xpos(),x);pull(w.xmat(),r);pull(w.xquat(),o);
        pull(w.subtree_com(),com);
        if(meta.nsensordata)pull(w.sensordata(),sensors);
      }
      pull(w.actuator_force(),torques);
      pull(w.qfrc_applied(),qforce);pull(w.xfrc_applied(),external);
      return w.time()
    },
    contacts(rows){
      const n=w.contacts(table,cap);
      if(n<0)throw Error('Contact buffer exceeded');
      if(n)pull(table,rows,n*14);
      return n
    }
  };
  return {api,scene,pose};
}
