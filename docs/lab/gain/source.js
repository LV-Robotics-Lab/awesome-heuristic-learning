import {runtime} from '../jepa2265/source.js';
import {pinned,exact,fixed} from '../jepa2265/simulation.js';
import {compile} from '../kori/world.js';
import {fixtures} from '../kori/fixtures.js';
import {entered} from '../calls.js';
import {sensor} from './optics.js';

const repo='HHFBM/jepa-hl',rev='090defc19af493f9e28f71e0b68d6b7ea2cd863d';
export const base=`https://github.com/${repo}/blob/${rev}/`;
export const releases={
  seed:['seed.py',4955,'4997454dcd717783b85370a2f399d76c5e6bc543a020f863460d2a7dbd4612b1'],
  w:['round1/winner.py',4913,'058a49224e768909a8d18188c23ae74365da2b699c20ff16c199e382e343b9f2'],
  final:['heldout/policy.py',4856,'c9a5e9f574d2e28f282012ba5824153257cf784be04782c5ba9ff224e469e530']
};
const arena=['arena.py',6685,'8b68609860c578137115165f59d2744263d046396c33cacce5474e3f4f036cce'];
const manifest=['heldout/manifest.json',122086,'ea7cf98da3cdcc5cbdd5da4088bf45ac539e7274ba29c89e658d0abca956dcdd'];
const adapter='8151a32c5c037d3c21358146351b1544973d12ded526ce63fba812ccaa96ddf4';
const xmlSize={jepa:25369,pen:27195,cube:30793,airpods:25303};
const decode=x=>new TextDecoder('utf-8',{fatal:true}).decode(x);

async function meshes(signal){
  const r=await fetch(new URL('../kori/lod.bin',import.meta.url),{signal});
  if(!r.ok)throw Error('PiPER meshes HTTP '+r.status);
  return exact(r.body.pipeThrough(new DecompressionStream('gzip')),fixtures.meshes[0],fixtures.meshes[1]);
}

export async function prepare(mj,options,signal){
  const {task,layout,revision,shift}=options;
  const scene=task==='push'?'jepa':task;
  if(!Object.hasOwn(xmlSize,scene)||!Object.hasOwn(releases,revision)||!Number.isInteger(layout)||
     layout<1||layout>1000||!['unit','heldout'].includes(shift))throw Error('Unknown JEPA-HL trial');
  const fetchFile=([path,size,sha])=>pinned({repo,rev,path,local:'gain/'+path,size,sha},signal);
  const xml=name=>pinned({repo:'rippuzzle/11M-ACT',rev:fixtures.upstream,path:'sim/'+name+'.xml',
    local:'kori/'+name+'.xml',size:xmlSize[name],sha:fixtures.tasks[name].xml},signal);
  const release=releases[revision];
  const [py,program,scoring,seeds,bridge,stl,world,cube]=await Promise.all([
    runtime(),fetchFile(release),fetchFile(arena),fetchFile(manifest),
    fixed(new URL('bridge.py',import.meta.url),adapter,signal),meshes(signal),
    xml(scene),scene==='cube'?null:xml('cube')
  ]);
  signal.throwIfAborted();
  py.FS.writeFile('/policy.py',program);
  py.FS.writeFile('/arena.py',scoring);
  py.FS.writeFile('/manifest.json',seeds);
  const m=compile(mj,{stl,xml:decode(world)}),ik=cube?compile(mj,{stl,xml:decode(cube)}):m;
  if(m.nu!==16||m.opt.timestep!==.0025||mj.mj_versionString()!=='4.2.0')throw Error('Expected 400 Hz PiPER world');
  const d=new mj.MjData(m);
  const cameras=sensor(m,d,['cube','airpods'].includes(scene)?720:480);
  const file=release[0],source=base+file,raw='# '+file+'\n'+decode(program)+'\n# arena.py\n'+decode(scoring);
  const driver=bind(mj,m,d,ik,cameras,py,bridge,options);
  function dispose(){
    driver.dispose();cameras.dispose();d.delete();
    if(m!==ik)ik.delete();
    m.delete();
  }
  return {model:m,data:d,file,source,raw,driver,dispose};
}

function describe(mj,m){
  function map(kind,n,entry=i=>i){
    const out={};
    for(let i=0;i<n;i++){
      const name=mj.mj_id2name(m,mj.mjtObj[kind].value,i);
      if(name)out[name]=entry(i);
    }
    return out;
  }
  return {nv:m.nv,qpos:Array.from(m.qpos0),bounds:Array.from(m.actuator_ctrlrange),range:Array.from(m.jnt_range),
    bodies:map('mjOBJ_BODY',m.nbody),sites:map('mjOBJ_SITE',m.nsite),pos:Array.from(m.body_pos),
    cams:map('mjOBJ_CAMERA',m.ncam),joints:map('mjOBJ_JOINT',m.njnt,i=>[m.jnt_qposadr[i],m.jnt_qposadr[i+1]??m.nq])};
}

function bind(mj,m,d,ik,cameras,py,bridge,options){
  const live=describe(mj,m),cube=describe(mj,ik);
  const scratch=new mj.MjData(ik);
  const xyz=new mj.DoubleBuffer(3*ik.nv),rot=new mj.DoubleBuffer(3*ik.nv);
  const jac=new Float64Array(6*ik.nv),links=new Float64Array(24);
  const q=new mj.DoubleBuffer(4),v=new mj.DoubleBuffer(3);
  const data=new Float64Array(m.nq+m.nv+12*m.nbody+3*m.nsite);
  let shot=null,serial=0,unscaled=null;
  function sync(){
    let i=0;
    for(const field of [d.qpos,d.qvel,d.xpos,d.xmat,d.site_xpos]){
      data.set(field,i);i+=field.length;
    }
    return data;
  }
  const api={
    hg_enter:entered,
    hg_reset(...a){
      mj.mj_resetData(m,d);
      d.qpos.set(a.slice(0,m.nq));
      d.ctrl.set(a.slice(m.nq,m.nq+m.nu));
      m.body_pos.set(a.slice(m.nq+m.nu));
      mj.mj_forward(m,d);
      return sync();
    },
    hg_step(id,x,y,...ctrl){
      d.ctrl.set(ctrl);
      d.xfrc_applied[6*id]=x;
      d.xfrc_applied[6*id+1]=y;
      for(let k=0;k<4;k++)mj.mj_step(m,d);
      d.xfrc_applied[6*id]=d.xfrc_applied[6*id+1]=0;
    },
    hg_refresh(){mj.mj_fwdPosition(m,d);return sync()},
    hg_rgb(name){
      if(!Object.hasOwn(live.cams,name))throw Error('Unknown camera '+name);
      const bytes=cameras.frame(live.cams[name]);
      unscaled=bytes.slice(); // preserve this exposure for the expanded camera view
      return bytes;
    },
    hg_exposed(k,name,image){
      // Called by arena.py *after* photometry, on the very same pixel values
      // that the Python policy receives. Never use the spectator's view.
      const b=image.getBuffer('u8');
      try{shot={at:k,name,rgb:b.data.slice(),before:unscaled,serial:++serial};unscaled=null}
      finally{b.release()}
    },
    hg_kin(...a){
      scratch.qpos.set(a);
      mj.mj_kinematics(ik,scratch);
      for(const [i,id] of [cube.bodies.Ltool,cube.bodies.Rtool].entries()){
        links.set(scratch.xpos.subarray(3*id,3*id+3),i*12);
        links.set(scratch.xmat.subarray(9*id,9*id+9),i*12+3);
      }
      return links;
    },
    hg_com(){mj.mj_comPos(ik,scratch)},
    hg_jac(id,x,y,z){
      mj.mj_jac(ik,scratch,xyz,rot,Float64Array.of(x,y,z),id);
      jac.set(xyz.GetView());jac.set(rot.GetView(),3*ik.nv);
      return jac;
    },
    hg_quat(...a){mj.mju_mat2Quat(q,Float64Array.from(a));return q.GetView().slice()},
    hg_vel(dt,...a){mj.mju_quat2Vel(v,Float64Array.from(a),dt);return v.GetView().slice()}
  };
  Object.assign(globalThis,api);
  py.runPython(bridge);
  const [build,reset,resume]=['build','reset','resume'].map(k=>py.globals.get(k));
  build(JSON.stringify({...options,live,cube}));
  return {
    live,reset(layout){shot=null;unscaled=null;serial=0;return JSON.parse(reset(layout))},
    next(){return JSON.parse(resume())},
    shot:()=>shot,
    dispose(){
      for(const x of [build,reset,resume])x.destroy();
      for(const x of [q,v,xyz,rot,scratch])x.delete();
      for(const key of Object.keys(api))delete globalThis[key];
    }
  };
}
