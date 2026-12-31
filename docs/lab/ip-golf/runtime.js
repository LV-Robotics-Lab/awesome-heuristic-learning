// Only the binding layer is new. The course XML, task, base Gymnasium class,
// TimeLimit, board rule and 25-byte controller are checked before execution.
import {verified} from '../upstream.js';
import {solver} from '../vendor/mj330/index.js';
import {loadPy312} from '../py312.js';

const label='d0776eee65433b3922f8d5c0eb72eb25010b480d15d7c36ce42d870724d5b242';
const base='/deps/gymnasium/envs/mujoco/';
const path='inverted_pendulum.xml';
const utf8=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
async function file(name,stamp){
  const r=await fetch(new URL(name,import.meta.url),{credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error(name+' · HTTP '+r.status);
  const b=await r.arrayBuffer();
  if(stamp){
    if(b.byteLength!==stamp[0])throw Error(name+' · unexpected length');
    await verified(b,stamp[1]);
  }
  return new Uint8Array(b);
}

async function compile(xml){
  const lib=await solver();
  lib.FS.writeFile('/'+path,xml);
  const w=lib.load('/'+path),m=w.model;
  if(m.nq!==2||m.nv!==2||m.nu!==1||m.na!==0||m.ngeom!==3||m.opt.timestep!==.02||
     m.geomName(2)!=='cpole'||m.jointName(0)!=='slider'||m.jointName(1)!=='hinge'||
     w.data.sensordata.length||m.actuator_ctrlrange.join()!=='-3,3')throw Error('Unexpected model');
  return w;
}

// The real and hypothetical runs occupy different WASM instances. No future
// starts, actions or observations are passed to either simulator.
function binding(primary){
  let w=primary;
  const read=()=>{
    const d=w.data;
    return new Float64Array([d.qpos[0],d.qpos[1],d.qvel[0],d.qvel[1],d.time,d.actuator_force[0]]);
  };
  return {
    select(other){w=other||primary},
    module:{
      info(){const m=w.model;return new Float64Array([m.opt.timestep,...m.actuator_ctrlrange])},
      reset(){w.mj_resetData();return read()},
      forward(x,angle,v,rate){
        w.data.qpos.set([x,angle]);w.data.qvel.set([v,rate]);w.mj_forward();
        return read();
      },
      tick(a){
        if(!Number.isFinite(a)||Math.abs(a)>3)throw Error('Invalid motor command');
        w.data.ctrl[0]=a;
        w.mj_step();
        if(w.warning())throw Error('MuJoCo numerical warning');
        return read();
      }
    }
  };
}

export async function open(progress=()=>{}){
  const release=JSON.parse(utf8(await file('release.json',[1268,label])));
  const items=await Promise.all(Object.entries(release.files).filter(([n])=>!n.startsWith('LICENSE'))
    .map(async ([name,stamp])=>[name.split('/').at(-1),await file(name,stamp)]));
  const input=Object.fromEntries(items);
  const [bridge,adapter]=await Promise.all([file('bridge.py'),file('mujoco.py')]);
  progress('physics');
  const physics=binding(await compile(input[path]));
  const py=await loadPy312({progress:(loaded,total)=>progress({loaded,total})});
  progress('gymnasium');
  py.registerJsModule('physical',physics.module);
  py.FS.writeFile('/gym.zip',input['gym.bin']);
  py.FS.writeFile('/tantansir.py',input['tantansir.py.txt']);
  py.FS.writeFile('/common.py',input['common.py.txt']);
  py.FS.writeFile('/bridge.py',bridge);
  py.FS.writeFile('/mujoco.py',adapter);
  py.FS.mkdirTree(base+'assets');
  for(const name of ['__init__','mujoco_env','inverted_pendulum_v5'])
    py.FS.writeFile(base+name+'.py',input[name+'.py.txt']);
  py.FS.writeFile(base+'assets/'+path,input[path]);
  py.runPython("import sys,zipfile\nsys.path[:0]=['/', '/deps']\nwith zipfile.ZipFile('/gym.zip') as z: z.extractall('/deps')\nfrom bridge import request");
  const request=py.globals.get('request');
  let second;
  return async cmd=>{
    try{
      if(cmd.kind==='branch'||cmd.trial){
        second??=await compile(input[path]);
        physics.select(second);
      }
      return JSON.parse(request(JSON.stringify(cmd)));
    }finally{physics.select(null)}
  };
}
