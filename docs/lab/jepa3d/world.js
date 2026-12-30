import {invoke} from '../calls.js';

// A narrow Python MuJoCo binding. The full solver and its memory live in mj42.
// The observation camera uses the solver's own derived transforms, exactly as
// returned by mj_step. The separate spectator may refresh at the final qpos.
export function world(mj,lens,textures){
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  for(const [name,bytes] of Object.entries(textures))mj.FS.writeFile('/'+name,bytes);
  let m,d,sources='',fresh=false;

  const read=['qpos','qvel','actuator_force','site_xpos','xpos','xmat','cvel'];
  function reset(source){
    // A reset reuses this model only when all 4 block starts agree.
    const xml=source.replace(/file="[^"]*\/(color_[JEPA]\.png)"/g,'file="/$1"');
    if(m&&sources!==xml){d.delete();m.delete();m=d=null}
    if(!m){
      m=invoke('MjModel.from_xml_string',()=>mj.MjModel.from_xml_string(xml));
      if(m.nq!==44||m.nv!==40||m.nu!==14||m.nmocap!==1||m.opt.timestep!==.002)
        throw Error('Unexpected 14-actuator model');
      d=new mj.MjData(m);sources=xml;
      lens.bind(m);
    }
    mj.mj_resetData(m,d);
    const body={},joint={},site={};
    for(const [i,out] of [body,joint,site].entries()){
      const kind=mj.mjtObj[['mjOBJ_BODY','mjOBJ_JOINT','mjOBJ_SITE'][i]].value;
      for(let k=0;k<[m.nbody,m.njnt,m.nsite][i];k++)out[mj.mj_id2name(m,kind,k)]=k;
    }
    const obj={body,joint,site,nbody:m.nbody,nsite:m.nsite};
    for(const key of ['jnt_qposadr','jnt_dofadr','body_mocapid','actuator_ctrlrange','qpos0'])obj[key]=[...m[key]];
    return JSON.stringify(obj);
  }
  function step(data,forward){
    const buf=data.getBuffer('f64');
    try{
      const f=buf.data;
      d.ctrl.set(f.subarray(0,14));d.mocap_pos.set(f.subarray(14,17));
      let i=17+6*m.nbody;
      d.xfrc_applied.set(f.subarray(17,i));
      if(forward){
        d.qpos.set(f.subarray(i,i+m.nq));mj.mj_forward(m,d);
      }else mj.mj_step(m,d);
      for(const k of read){const a=d[k];f.set(a,i);i+=a.length}
      if(i!==f.length)throw Error('Invalid state length');
    }finally{buf.release()}
  }
  function camera(name){
    if(name==='overhead'){
      invoke('three RGB projections',()=>lens.render(d));fresh=true;
    }
    return lens.view(name);
  }
  function frame(){
    if(!fresh)return null;
    fresh=false;
    return lens.colors.slice();
  }
  return {reset,step,camera,frame,get model(){return m},get data(){return d},
    renderExtras(s){
      if(d.mocap_pos[2]!==s.mocap_pos[2]||d.mocap_pos[0]!==s.mocap_pos[0]||d.mocap_pos[1]!==s.mocap_pos[1]){
        s.mocap_pos.set(d.mocap_pos);mj.mj_fwdPosition(m,s);
      }
    },
    dispose(){
      d?.delete();m?.delete();
      for(const name of Object.keys(textures))mj.FS.unlink('/'+name);
    }};
}
