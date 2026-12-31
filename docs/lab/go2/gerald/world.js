// Only this worker owns the trial. The renderer reads post-step kinematics
// from a second MjData. It never calls forward on the scored MjData.
import init from '../../vendor/mj42/init.js';

export async function createWorld(signal){
  const response=await fetch(new URL('../../vendor/mj42/mujoco.bin',import.meta.url),{signal});
  if(!response.ok)throw Error('MuJoCo '+response.status);
  const wasmBinary=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='4.2.0')throw Error('MuJoCo 4.2.0 required');
  const vfs=new mj.MjVFS();
  let m,d,visual,params,names,offset,steps=0,field;
  let observer=null,originalXml;
  const dispose=()=>{visual?.delete();d?.delete();m?.delete();visual=d=m=null};
  const namesOf=(n,type)=>Array.from({length:n},(_,i)=>mj.mj_id2name(m,mj.mjtObj[type].value,i)||'');
  function compile(xml){
    dispose();
    steps=0;
    originalXml=xml;
    m=mj.MjModel.from_xml_string(xml,vfs);
    if(m.nq!==19||m.nv!==18||m.nu!==12||![14,18].includes(m.nbody))throw Error('Unknown Go2');
    d=new mj.MjData(m);visual=new mj.MjData(m);
    names=namesOf(m.nbody,'mjOBJ_BODY');
    offset={xfrc:50,xmat:50+6*m.nbody,sensor:50+15*m.nbody,contact:50+15*m.nbody+m.nsensordata};
    const data={
      offset,bodies:names,geoms:namesOf(m.ngeom,'mjOBJ_GEOM'),sensors:namesOf(m.nsensor,'mjOBJ_SENSOR'),
      addresses:[...m.sensor_adr],nfield:m.nhfielddata,nsensordata:m.nsensordata,
      dt:m.opt.timestep,gravity:[...m.opt.gravity],impratio:m.opt.impratio,
      fields:Object.fromEntries(['body_mass','body_inertia','body_ipos','geom_friction','dof_damping',
        'dof_frictionloss','hfield_size'].map(k=>[k,[...m[k]]]))
    };
    return JSON.stringify(data);
  }
  function bind(text,heights){
    params=JSON.parse(text);
    for(const [key,value] of Object.entries(params.fields))m[key].set(value);
    if(m.nhfielddata){
      const h=heights.getBuffer('f32');
      try{m.hfield_data.set(h.data);field=h.data.slice()}finally{h.release()}
    }else field=null;
    // Keep the original model's compiled constants. The exam mutates the
    // live arrays without calling mj_setConst, including on the slip test.
    m.opt.timestep=params.dt;m.opt.impratio=params.impratio;
    m.opt.gravity.set(params.gravity);
    if(params.pyramid)m.opt.cone=0;
    if(m.opt.timestep!==params.dt||m.opt.impratio!==params.impratio||
       params.pyramid&&Number(m.opt.cone)!==0)throw Error('Go2 options did not apply');
    mj.mj_resetData(m,d);
  }
  function step(buffer){
    const view=buffer.getBuffer('f64');
    try{
      const a=view.data;
      if(!steps){
        d.qpos.set(a.subarray(0,19));d.qvel.set(a.subarray(19,37));
      }
      d.ctrl.set(a.subarray(37,49));
      d.xfrc_applied.set(a.subarray(offset.xfrc,offset.xmat));
      mj.mj_step(m,d);steps++;
      a.set(d.qpos);a.set(d.qvel,19);a[49]=d.time;
      a.set(d.xmat,offset.xmat);a.set(d.sensordata,offset.sensor);
      const n=d.ncon;
      if(offset.contact+1+n*2>a.length)throw Error('Contact buffer exceeded');
      a[offset.contact]=n;
      if(n){
        const list=d.contact;
        try{
          for(let i=0;i<n;i++){
            const c=list.get(i),j=offset.contact+1+2*i;
            a[j]=c.geom1;a[j+1]=c.geom2;c.delete();
          }
        }finally{list.delete()}
      }
      if(observer)observer(steps,m,d);
    }finally{view.release()}
  }
  function pose(q){
    visual.qpos.set(q);
    mj.mj_kinematics(m,visual);
    const a=new Float32Array(7*m.nbody);
    a.set(visual.xpos);a.set(visual.xquat,3*m.nbody);
    return a;
  }
  function model(){
    return {names:[...names],dt:m.opt.timestep,field,scale:m.nhfielddata?m.hfield_size[2]:0,
      shape:m.nhfielddata?[m.hfield_nrow[0],m.hfield_ncol[0],m.hfield_size[0],m.hfield_size[1]]:null,
      gravity:[...m.opt.gravity],pyramid:params.pyramid,impratio:m.opt.impratio};
  }
  return {compile,bind,step,pose,model,xml:()=>originalXml,steps:()=>steps,observe:f=>observer=f,dispose};
}
