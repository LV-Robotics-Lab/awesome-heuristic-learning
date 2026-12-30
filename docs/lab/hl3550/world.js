// The original Python Arena owns episode logic and writes joint locks and
// controls before every substep. WASM owns MuJoCo's solver and contact state.
import {rgba} from './sensor.js';

const config=['body_mass','body_inertia','geom_friction','dof_damping','dof_frictionloss'];
const fields=['qpos','qvel','ctrl','site_xpos','site_xmat','xpos','xmat'];
export function world(mj,lens){
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  let m,d,spec='',record='',fresh=false;
  let ram=-1,block=-1,touch=null;
  function model(xml){
    if(spec===xml)return record;
    d?.delete();m?.delete();
    m=mj.MjModel.from_xml_string(xml);d=new mj.MjData(m);
    if(m.opt.timestep!==.002||m.nsite!==1||![7,8].includes(m.nu))
      throw Error('Unexpected actuator or camera model');
    const info={nbody:m.nbody,nsite:m.nsite,nq:m.nq,nv:m.nv,nu:m.nu};
    for(const [k,name,n] of [['site','mjOBJ_SITE',m.nsite],['body','mjOBJ_BODY',m.nbody],['joint','mjOBJ_JOINT',m.njnt]]){
      const ids={};info[k]=ids;
      for(let i=0;i<n;i++)ids[mj.mj_id2name(m,mj.mjtObj[name].value,i)]=i;
    }
    for(const k of ['body_geomadr','body_geomnum','jnt_qposadr','jnt_dofadr',...config])info[k]=[...m[k]];
    ram=mj.mj_name2id(m,mj.mjtObj.mjOBJ_GEOM.value,'striker_head');
    block=info.body.perturb_block??-1;
    lens.bind(m);spec=xml;record=JSON.stringify(info);return record;
  }
  function read(a){
    let i=0;
    for(const k of fields){const v=d[k];a.set(v,i);i+=v.length}
    if(i!==a.length)throw Error('State shape');
  }
  function reset(data){
    const buf=data.getBuffer('f64');
    try{touch=null;mj.mj_resetData(m,d);read(buf.data)}
    finally{buf.release()}
  }
  function constants(params,data){
    const p=params.getBuffer('f64'),q=data.getBuffer('f64');
    try{
      let i=0;
      for(const k of config){const v=m[k];v.set(p.data.subarray(i,i+v.length));i+=v.length}
      if(i!==p.data.length)throw Error('Parameter shape');
      mj.mj_setConst(m,d);read(q.data);
    }finally{q.release();p.release()}
  }
  function solve(data){
    const buf=data.getBuffer('f64');
    try{
      const f=buf.data;
      let i=0;
      for(const k of ['qpos','qvel','ctrl']){const a=d[k];a.set(f.subarray(i,i+a.length));i+=a.length}
      mj.mj_step(m,d);read(f);
      // Contact is a measurement for the spectator only. A trigger pulse
      // alone does not imply that the ram touched the loose block.
      if(!touch&&ram>=0&&d.ctrl[7]>0){
        const contacts=d.contact;
        for(let j=0;j<d.ncon;j++){
          const c=contacts.get(j);
          const other=c.geom1===ram?c.geom2:c.geom2===ram?c.geom1:-1;
          if(other>=0&&m.geom_bodyid[other]===block&&c.efc_address>=0&&c.dist<=0){
            const n=Math.round(d.time/.002)-12;
            touch={cycle:Math.ceil(n/8),sub:(n-1)%8+1};
            break;
          }
        }
      }
    }finally{buf.release()}
  }
  function camera(){
    fresh=true;return lens.render(d);
  }
  function frame(){
    if(!fresh)return null;
    fresh=false;return lens.colors.slice();
  }
  function appearance(){
    return Array.from({length:m.ngeom},(_,i)=>[...rgba(m,i)]);
  }
  return {model,solve,reset,constants,camera,frame,appearance,
    get touch(){return touch},get m(){return m},get d(){return d},
    dispose(){d?.delete();m?.delete()}};
}
