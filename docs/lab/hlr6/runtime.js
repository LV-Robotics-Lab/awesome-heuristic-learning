// The arena never shares a model or MjData with camera.py. The Python side
// has a dedicated predictor and a kinematics scratch data set. Handle -1
// permits only an RGB read through the calibrated camera of the live arena.
import {entered} from '../calls.js';
import {runtime} from '../jepa2265/source.js';
import {verified} from '../upstream.js';
import {optics} from './optics.js';
import manifest from './manifest.js';
import {earlier} from './pilot.js';

const root='https://github.com/Liu123215/HL-R6-RGB/blob/'+manifest.commit+'/';
export const source=root+'source/camera.py';
export const repo=root.replace('/blob/','/tree/');
const local=p=>new URL(p,import.meta.url);
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
async function assets(signal,beta){
  const files={};
  await Promise.all([...Object.keys(manifest.files),'bindings.py','instrument.py'].map(async name=>{
    const previous=beta&&name==='p.zip';
    const [size,sha]=previous?earlier.archive:manifest.files[name]??[];
    const response=await fetch(local((previous?'r6b.zip':name)+(sha?'?v='+sha.slice(0,12):'')),{signal});
    if(!response.ok)throw Error('R6 · '+name+' '+response.status);
    const b=new Uint8Array(await response.arrayBuffer());
    if(sha){
      if(b.byteLength!==size)throw Error('R6 · '+name+' size');
      await verified(b,sha);
    }
    files[name]=b;
  }));
  return files;
}
function transfers(mj,camera){
  const models=[],data=[];
  let session,active;
  const api={
    build(xml){
      const m=mj.MjModel.from_xml_string(xml);
      const id=mj.mj_name2id(m,mj.mjtObj.mjOBJ_BODY.value,'case');
      if(!m||m.nu!==14||m.opt.timestep!==.002)throw Error('Unexpected predictor model');
      const key=models.push({m,id})-1;
      const socket=id<0?[]:[...m.body_pos.slice(id*3,id*3+3),...m.body_quat.slice(id*4,id*4+4)];
      return JSON.stringify({key,socket,dim:[m.nq,m.nv,m.nu,m.nbody],bounds:Array.from(m.jnt_range)});
    },
    fixture(key,pose){
      const {m,id}=models[key],src=pose.getBuffer();
      try{
        if(id<0||src.data.length!==7)throw Error('Unknown socket pose');
        m.body_pos.set(src.data.subarray(0,3),3*id);
        m.body_quat.set(src.data.subarray(3),4*id);
      }finally{src.release()}
    },
    allocate(key){
      const entry=models[key];
      const ref={model:entry,d:new mj.MjData(entry.m)};
      if(!entry.main)active=entry.main=ref;
      return data.push(ref)-1;
    },
    sync(idx,mode,values){
      if(mode===3)entered('brain › mj_step');
      const {model:{m},d}=data[idx],mem=values.getBuffer();
      try{
        const b=mem.data,{nq,nv}=m,p=nq+nv,q=p+m.nu;
        if(mode){
          d.qpos.set(b.subarray(0,nq));
          if(mode===1)mj.mj_kinematics(m,d);
          else{
            d.qvel.set(b.subarray(nq,p));d.ctrl.set(b.subarray(p,q));
            if(mode===2)mj.mj_forward(m,d);
            else if(mode===3)mj.mj_step(m,d);
            else throw Error('Illegal dynamics request');
          }
        }
        if(mode!==1){
          b.set(d.qpos);b.set(d.qvel,nq);b.set(d.ctrl,p);
        }
        b.set(d.xpos,q);b.set(d.xmat,q+3*m.nbody);
      }finally{mem.release()}
    },
    image(idx,x,y,z){
      entered(idx===-1?'Policy.view › shot › render':'brain › fit › shot › render');
      if(idx===-1)return session.expose(x,y,z);
      const {model,d}=data[idx];
      model.optics??=camera.prepare(model.m);
      const rgb=model.optics(d,x,y,z);
      session.synth?.(rgb,x,y,z);
      return rgb;
    },
    pause(line,path,payload){
      session.probe(line,path,JSON.parse(payload));
    },
    mask(values){
      const mem=values.getBuffer();
      try{
        if(mem.data.length!==384*384)throw Error('Malformed mask');
        session.maskImage=Uint8Array.from(mem.data);
        session.maskIndex++;
      }finally{mem.release()}
    },
    action(values,phase,item,index,size){
      const mem=values.getBuffer();
      try{
        if(mem.data.length!==14)throw Error('Malformed command');
        session.accept(mem.data,phase,item,index,size);
      }finally{mem.release()}
    },
  };
  function reset(next){
    for(const {d} of data)d.delete();
    for(const {m} of models)m.delete();
    data.length=models.length=0;
    active=null;session=next;
  }
  return {api,reset,get active(){return active}};
}

export async function engine(mj,signal,revision='r6'){
  if(!['r6b','r6'].includes(revision))throw Error('Unknown R6 program');
  const beta=revision==='r6b';
  if(mj.mj_versionString()!=='4.2.0')throw Error('R6 · MuJoCo 4.2.0 required');
  const [py,files]=await Promise.all([runtime(['numpy','scipy']),assets(signal,beta)]);
  signal?.throwIfAborted();
  const camera=optics(),world=transfers(mj,camera);
  py.registerJsModule('hlr6_engine',world.api);
  const fs=py.FS;
  fs.mkdirTree('/study/sim');
  fs.mkdirTree('/study/assets/agilex_piper');
  fs.writeFile('/study/assets/agilex_piper/piper.xml',files['piper.xml.txt']);
  for(const key of ['env','letters'])fs.writeFile('/study/sim/'+key+'.py',files[key+'.py.txt']);
  fs.writeFile('/study/sim/p.zip',files['p.zip']);
  for(const name of ['bindings.py','instrument.py'])py.runPython(decode(files[name]),{filename:'/study/'+name});
  const raw=py.runPython('load()');
  await verified(new TextEncoder().encode(raw),beta?earlier.source:manifest.source);
  const [configure,initialize,advance]=['arena_xml','initialize','advance'].map(n=>py.globals.get(n));
  const versions=JSON.parse(py.runPython("json.dumps(dict(python=sys.version.split()[0],numpy=np.__version__,scipy=scipy.__version__))"));
  return {
    py,camera,world,raw,revision,versions,advance,
    source:beta?root+'tests/r6b/source/camera.py':source,
    views:JSON.parse(py.runPython("json.dumps(_camera['V'])")),
    scene(index,seed,offset){return JSON.parse(configure(index,seed,offset))},
    add(session){
      world.reset(session);
      return JSON.parse(initialize());
    },
    dispose(){
      world.reset(null);
      for(const f of [configure,initialize,advance])f.destroy();
      camera.dispose();
    }
  };
}
