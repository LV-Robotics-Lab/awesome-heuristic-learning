import open from '../q4flight/mj.js';
import {verified} from '../upstream.js';
import {release} from '../so101/release.js';

async function file(name){
  const r=await fetch(new URL(name,import.meta.url));
  if(!r.ok)throw Error(name+' HTTP '+r.status);
  return r;
}

async function model(mj,xml){
  const r=await file('../so101/meshes.bin?v='+release.meshesSha.slice(0,10));
  const body=r.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes=await verified(new Uint8Array(await new Response(body).arrayBuffer()),release.meshesSha);
  const vfs=new mj.MjVFS();
  let i=0;
  for(const [path,n] of Object.entries(release.meshes)){
    vfs.addBuffer('assets/'+path.split('/').at(-1),bytes.slice(i,i+n));i+=n;
  }
  vfs.addBuffer('so101_new_calib.xml',new TextEncoder().encode(xml['so101_new_calib.xml']));
  try{return mj.MjModel.from_xml_string(xml['so101_pick_place.xml'],vfs)}
  finally{vfs.delete()}
}

function describe(m){
  const parts=[],meshes=[];
  for(let i=0;i<m.ngeom;i++){
    if(m.geom_group[i]>=3)continue;
    const mat=m.geom_matid[i],id=mat<0?i:mat;
    parts.push({type:m.geom_type[i],mesh:m.geom_dataid[i],body:m.geom_bodyid[i],
      size:m.geom_size.slice(3*i,3*i+3),p:m.geom_pos.slice(3*i,3*i+3),q:m.geom_quat.slice(4*i,4*i+4),
      rgba:(mat<0?m.geom_rgba:m.mat_rgba).slice(4*id,4*id+4)});
  }
  for(let i=0;i<m.nmesh;i++){
    const a=3*m.mesh_vertadr[i],b=3*m.mesh_faceadr[i];
    meshes.push({p:m.mesh_vert.slice(a,a+3*m.mesh_vertnum[i]),faces:m.mesh_face.slice(b,b+3*m.mesh_facenum[i])});
  }
  return {n:m.nbody,parts,meshes};
}
const text=['so101_policy.cpp','so101_mujoco_sim.cpp','autonomy_core.hpp','so101_sim.hpp','so101_pick_place.xml','so101_new_calib.xml'];
export async function load(){
  const [mj,binary,pairs]=await Promise.all([open(),file('episode.wasm').then(r=>r.arrayBuffer()),
    Promise.all(text.map(async name=>[name,await (await file('source/'+name+(name.endsWith('.xml')?'':'.txt'))).text()]))]);
  const files=Object.fromEntries(pairs);
  if(mj.mj_versionString()!=='4.2.0')throw Error('MuJoCo 4.2 required');
  const m=await model(mj,files);
  const d=new mj.MjData(m),jp=new mj.DoubleBuffer(36),jr=new mj.DoubleBuffer(36);
  const idx=(type,name)=>mj.mj_name2id(m,mj.mjtObj['mjOBJ_'+type].value,name);
  const cube=idx('BODY','cube'),gid=idx('GEOM','cube_geom'),ee=idx('SITE','gripperframe');
  if(m.nq!==13||m.nv!==12||m.nu!==6||Math.min(ee,gid,cube)<0)throw Error('Wrong model');
  const area=(p,n)=>new Float64Array(wasm.memory.buffer,p,n);
  const put=(p,off,array,start,n)=>area(p+8*off,n).set(array.subarray(start,start+n));
  let events,pose,pick,cycle,steps;
  function state(p){
    put(p,0,d.qpos,0,13);put(p,13,d.qvel,0,12);
    put(p,25,d.site_xpos,3*ee,3);put(p,28,d.site_xmat,9*ee,9);put(p,37,d.xpos,3*cube,3);
  }
  function snapshot(){
    return {xyz:d.xpos.slice(),quat:d.xquat.slice(),ctrl:d.ctrl.slice(),
      obj:d.xpos.slice(3*cube,3*cube+3),tip:d.site_xpos.slice(3*ee,3*ee+3),
      time:d.time,jaw:d.qpos[5]};
  }
  const unavailable=()=>{throw Error('Unexpected WASI call')};
  const {instance:{exports:wasm}}=await WebAssembly.instantiate(binary,{
    wasi_snapshot_preview1:{fd_close:unavailable,fd_write:unavailable,fd_seek:unavailable,poll_oneoff:unavailable},
    env:{
      init(p){mj.mj_resetData(m,d);area(p,12).set(m.actuator_ctrlrange)},
      forward(q,c,mass,friction,out){
        m.body_mass[cube]=mass;m.geom_friction[3*gid]=friction;
        d.qpos.set(area(q,13));d.ctrl.set(area(c,6));
        mj.mj_forward(m,d);state(out);pose=snapshot();
      },
      jac(p,r){mj.mj_jacSite(m,d,jp,jr,ee);area(p,36).set(jp.GetView());area(r,36).set(jr.GetView())},
      step(c,out){
        d.ctrl.set(area(c,6));
        mj.mj_step(m,d);steps++;
        if(steps===20)state(out);
      },
      event(pos,a,b,c,e){
        if(pos===1)pick={mass:a,friction:b,target:[c,e]};
        if(pos===2)events[0].pose=pose;
        if(pos===23)pose=snapshot();
        events.push({pos,v:[a,b,c,e],pose,pick,cycle});
      }
    }});
  wasm._initialize();
  function begin(seed,randomize=true){
    cycle=0;pose=null;wasm.begin(seed,randomize);
  }
  function tick(){
    steps=0;events=[];cycle++;
    const done=wasm.tick();
    if(steps!==20&&!(done&&steps===0))throw Error('Invalid control period');
    const last=events.at(-1);
    last.cycleEnd=true;last.last=!!done;
    return events;
  }
  const packet=()=>new Uint8Array(wasm.memory.buffer,wasm.packet(),288);
  return {begin,tick,packet,files,scene:()=>describe(m)};
}
