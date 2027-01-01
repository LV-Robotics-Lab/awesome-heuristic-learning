// This module runs only inside a dedicated worker. The two lanes never share mjData.
import open from './mujoco.js';
import {runtime} from '../jepa2265/source.js';
import {exact} from '../jepa2265/simulation.js';
import {meta} from './manifest.js';
import {sources} from './source.js';

const local=file=>new URL(file,import.meta.url);
async function unpack([path,n,sha]){
  const r=await fetch(local(path));
  if(!r.ok||!r.body)throw Error(path+' HTTP '+r.status);
  return exact(r.body.pipeThrough(new DecompressionStream('gzip')),n,sha);
}

function modelMetadata(mj,m){
  const fields='jnt_type jnt_qposadr jnt_dofadr jnt_range actuator_trnid actuator_trntype actuator_gaintype actuator_gainprm actuator_biastype actuator_gear actuator_ctrllimited jnt_actfrclimited actuator_ctrlrange jnt_actfrcrange actuator_forcelimited actuator_forcerange geom_bodyid geom_contype'.split(' ');
  // 3.10.0 omits bool memory views. Read the actuator flags individually.
  // Joint accessors omit this flag too. prepare.py exports the corresponding
  // flags from the identical 3.10.0 native scene. Physics stays on the WASM model.
  function field(key){
    if(!key.endsWith('limited'))return Array.from(m[key]);
    if(key==='jnt_actfrclimited'){
      const flags=meta.jointFlags;
      if(flags.length!==m.njnt||flags.some((v,i)=>!!v!==(m.jnt_actfrcrange[2*i]<m.jnt_actfrcrange[2*i+1])))
        throw Error('G1 joint limits differ');
      return flags;
    }
    const [kind,flag]=key.split('_');
    return Array.from({length:kind==='jnt'?m.njnt:m.nu},(_,i)=>{
      const unit=m[kind](i);
      try{return Number(unit[flag])}finally{unit.delete()}
    });
  }
  const names={};
  for(const [type,n] of [['actuator',m.nu],['joint',m.njnt],['geom',m.ngeom],['body',m.nbody]]){
    const kind=mj.mjtObj['mjOBJ_'+type.toUpperCase()].value;
    const table=names[type]={};
    for(let i=0;i<n;i++){
      const s=mj.mj_id2name(m,kind,i);
      if(s)table[s]=i;
    }
  }
  return {timestep:m.opt.timestep,nq:m.nq,nv:m.nv,nu:m.nu,ngeom:m.ngeom,nbody:m.nbody,names,
    fields:Object.fromEntries(fields.map(key=>[key,field(key)]))};
}

class World {
  constructor(mj,m){
    this.mj=mj;this.m=m;
    this.pair=[new mj.MjData(m),new mj.MjData(m)];
    this.ghost=new mj.MjData(m);
    this.force=new mj.DoubleBuffer(6);
    this.buf=new Float64Array(2+m.nq+m.nv+12*m.nbody+11*m.nconmax+1024);
  }
  state(d){
    const k=d.ncon,m=this.m;
    const need=2+m.nq+m.nv+12*m.nbody+11*k;
    if(this.buf.length<need)this.buf=new Float64Array(need);
    const dst=this.buf;
    dst[0]=d.time;dst[1]=k;
    let off=2;
    for(const name of ['qpos','qvel','xpos','cvel','subtree_com']){
      const data=d[name];dst.set(data,off);off+=data.length;
    }
    if(k){
      const items=d.contact;
      for(let j=0;j<k;j++){
        const c=items.get(j);
        dst[off++]=c.geom1;dst[off++]=c.geom2;
        dst.set(c.pos,off);off+=3;c.delete();
        this.mj.mj_contactForce(m,d,j,this.force);
        dst.set(this.force.GetView(),off);off+=6;
      }
      items.delete();
    }
    if(off!==need)throw Error('MuJoCo state size mismatch');
    return dst.subarray(0,off);
  }
  move(lane,kind,input){
    const d=this.pair[lane],mj=this.mj,m=this.m;
    if(kind===0){
      mj.mj_resetData(m,d);
    }else{
      const v=input.getBuffer('f64');
      try{
        if(kind===1){
          d.qpos.set(v.data.subarray(0,m.nq));
          d.qvel.set(v.data.subarray(m.nq));
          mj.mj_forward(m,d);
        }else if(kind===2){
          d.ctrl.set(v.data);mj.mj_step(m,d);
        }else throw Error('Unknown operation');
      }finally{v.release()}
    }
    return this.state(d);
  }
  pose(lane){
    // mj_step leaves derived body arrays at the pre-integration pose.
    // Get the post-step picture without refreshing contacts used next by the policy.
    const {m,mj,ghost}=this,d=this.pair[lane];
    ghost.qpos.set(d.qpos);
    mj.mj_kinematics(m,ghost);
    const out=new Float32Array(7*m.nbody);
    out.set(ghost.xpos);out.set(ghost.xquat,3*m.nbody);
    return out;
  }
}

export async function engine(files,progress=()=>{}){
  if(typeof document!=='undefined')throw Error('Use a worker');
  progress('source');
  const original=await sources(files);
  progress('runtime');
  const [py,mj,banks,bridge]=await Promise.all([
    runtime(['numpy','scipy']),
    unpack(meta.wasm).then(wasmBinary=>open({wasmBinary})),
    Promise.all(meta.units.map(unpack)),
    fetch(local('bridge.py')).then(r=>{if(!r.ok)throw Error('Missing bridge');return r.text()})
  ]);
  if(mj.mj_versionString()!=='3.10.0')throw Error('Expected MuJoCo 3.10.0');
  progress('model');
  const root='/unitree_robots/g1/',cwd='/cem/'+meta.folder,fs=mj.FS;
  fs.mkdirTree(root+'meshes');
  py.FS.mkdirTree('/cem'+root);py.FS.mkdirTree(cwd+'artifacts');
  const vfs=new mj.MjVFS();
  let m;
  try{
    for(const [name,[bank,at,len]] of Object.entries(meta.scene)){
      const bytes=banks[bank].subarray(at,at+len);
      if(bytes.length!==len)throw Error('Truncated G1 asset');
      fs.writeFile(root+name,bytes);
      if(name.endsWith('.xml'))py.FS.writeFile('/cem'+root+name,bytes);
    }
    m=mj.MjModel.from_xml_path(root+'scene.xml',vfs);
  }finally{
    for(const name of Object.keys(meta.scene))fs.unlink(root+name);
    vfs.delete();
  }
  if(!m||m.nq!==36||m.nv!==35||m.nu!==29||m.opt.timestep!==.002)throw Error('Unexpected G1 model');
  const world=new World(mj,m);
  py.registerJsModule('cem_io',{move:(...args)=>world.move(...args)});
  py.FS.writeFile('/cem/model.json',JSON.stringify(modelMetadata(mj,m)));
  const text={};
  for(const [name,bytes] of Object.entries(original)){
    py.FS.writeFile(cwd+name,bytes);
    text[name]=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  }
  py.runPython(bridge,{filename:'/bridge.py'});
  const reset=py.globals.get('reset'),advance=py.globals.get('advance');
  const get=p=>{try{return p.toJs({dict_converter:Object.fromEntries})}finally{p.destroy()}};
  const intro=JSON.parse(py.runPython('introduction()'));
  let tick=0;
  return {world,intro:{...intro,text,bridge},
    start(index){
      if(!Number.isInteger(index)||index<0||index>3)throw Error('Unexpected G1 start');
      tick=0;
      const lanes=get(reset(index));
      for(const [i,state] of lanes.entries())state.pose=world.pose(i);
      return lanes;
    },
    next(){
      if(tick>=5000)throw Error('Complete');
      const lanes=get(advance(++tick));
      for(const [i,state] of lanes.entries())if(state)state.pose=world.pose(i);
      return lanes;
    }
  };
}
