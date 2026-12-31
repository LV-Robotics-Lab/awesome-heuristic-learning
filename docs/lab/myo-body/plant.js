import {runtime} from '../jepa2265/source.js';
import {exact} from '../jepa2265/simulation.js';
import {engine} from '../elf3/physics.js';
import spec from './assets.js';

const decode=data=>new TextDecoder('utf-8',{fatal:true}).decode(data);
const fileNames={B:'bench.py',P:'plan.py',W:'whole_body.py',F:'feedback.py',T:'tasks.py',I:'__init__.py'};
export const source='https://github.com/'+spec.repo+'/tree/'+spec.commit+'/myo_reach_hl';

export async function checked(url,{bytes,sha},signal){
  const r=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok||!r.body)throw Error(url+' HTTP '+r.status);
  return exact(r.body,bytes,sha);
}

export function adapt(py,check,files){
  let raw='',line=1;
  const offsets={};
  for(const [key,name] of Object.entries(fileNames)){
    const text=decode(files[name+'.txt']);
    offsets[key]=line;
    raw+='# ── '+name+' ──\n'+text+'\n';
    line+=2+text.split('\n').length-1;
  }
  py.FS.mkdirTree('/policy');
  for(const [name,b] of Object.entries(files)){
    if(!name.endsWith('.txt')&&!name.endsWith('.npz'))continue;
    py.FS.writeFile('/policy/'+name.replace(/\.txt$/,''),b);
  }
  py.runPython(decode(files['bridge.py']));
  const [prepare,restart,advance,same]=['prepare','restart','advance','same_input'].map(k=>py.globals.get(k));
  let config;
  try{config=JSON.parse(prepare(check))}finally{prepare.destroy()}
  const controller={source,raw,config,restart,
    where(key){
      const [first,last]=config.spans[key],tag=key[0];
      return {src:first+offsets[tag],end:last+offsets[tag],file:fileNames[tag],line:first};
    },
    next(){const msg=advance();return msg?JSON.parse(msg):null},
    sameInput(obs){
      if(!check)throw Error('Comparison mode only');
      this.obs.set(obs);
      const proxy=same();
      try{return proxy.toJs()}finally{proxy.destroy()}
    },
    destroy(){[restart,advance,same].forEach(p=>p.destroy())}
  };
  for(const [key,offset] of Object.entries(config.addresses)){
    const size=key==='fault'?1:key==='obs'?360:['goal','point','root','head'].includes(key)?3:354;
    const Type=key==='fault'?Int32Array:['action','obs'].includes(key)?Float32Array:Float64Array;
    Object.defineProperty(controller,key,{get:()=>new Type(py._module.HEAPU8.buffer,offset,size)});
  }
  return controller;
}

function assemble(mj,py,model,files){
  py.FS.writeFile('/models.whl',model);
  py.FS.writeFile('/settings.json',files['settings.json']);
  py.runPython(decode(files['model.py']));
  const entries=JSON.parse(py.runPython('stage()'));
  py.FS.unlink('/models.whl');
  const vfs=new mj.MjVFS(),paths=[];
  try{
    for(const name of entries){
      const path='/muscle/'+name;
      mj.FS.mkdirTree(path.slice(0,path.lastIndexOf('/')));
      mj.FS.writeFile(path,py.FS.readFile(path));py.FS.unlink(path);
      paths.push(path);
    }
    return mj.MjModel.from_xml_path('/muscle/body/myofullbody.xml',vfs);
  }finally{vfs.delete();for(const p of paths)mj.FS.unlink(p)}
}

const f32=v=>Float32Array.from(v);
export function readName(m,kind,i){
  const off=m['name_'+kind+'adr'][i];
  return off<0?'':decode(m.names.subarray(off,m.names.indexOf(0,off)));
}
export function anatomy(m,zh,group='body'){
  const parts=[];
  for(let id=0;id<m.ngeom;id++){
    if(m.geom_type[id]!==7)continue;
    const mesh=m.geom_dataid[id];
    const v=3*m.mesh_vertadr[mesh],f=3*m.mesh_faceadr[mesh];
    parts.push({id,body:readName(m,'body',m.geom_bodyid[id]),name:readName(m,'mesh',mesh),
      vertex:f32(m.mesh_vert.subarray(v,v+3*m.mesh_vertnum[mesh])),
      faces:Uint32Array.from(m.mesh_face.subarray(f,f+3*m.mesh_facenum[mesh]))});
  }
  const muscles=Array.from({length:m.nu},(_,i)=>readName(m,'actuator',i));
  const tendons=Array.from({length:m.nu},(_,i)=>m.actuator_trnid[2*i]);
  return {anatomy:{group,parts,zh,muscles,tendons}};
}

export async function world(signal,check){
  const inputs=Object.entries(spec.files).map(async([file,meta])=>[file,await checked(new URL(file,import.meta.url),meta,signal)]);
  const [mj,py,wheel,assets]=await Promise.all([
    engine(signal),runtime(),checked(spec.model.url,spec.model,signal),Promise.all(inputs)]);
  signal.throwIfAborted();
  const files=Object.fromEntries(assets);
  const cfg=JSON.parse(decode(files['settings.json']));
  const m=assemble(mj,py,wheel,files);
  const d=new mj.MjData(m);
  if(!m||Object.entries(cfg.size).some(([k,v])=>m[k]!==v)||m.opt.timestep!==.002||
     readName(m,'site',cfg.tip)!=='IFtip'||readName(m,'body',cfg.head)!=='head'||
     readName(m,'actuator',210)!=='DELT1'||readName(m,'actuator',274)!=='addbrev_r')
    throw Error('Unexpected MyoFullBody layout');
  const code=adapt(py,check,files),warnings=d.warning;
  function snapshot(){
    code.point.set(d.site_xpos.subarray(3*cfg.tip,3*cfg.tip+3));
    code.root.set(d.qpos.subarray(0,3));
    code.head.set(d.xpos.subarray(3*cfg.head,3*cfg.head+3));
    code.activation.set(d.act);
    code.fault[0]=0;
    for(let i=0;i<warnings.size();i++){
      const w=warnings.get(i);
      try{if(w.number)code.fault[0]=1}finally{w.delete()}
    }
  }
  function reset(mode,seed,policy){
    mj.mj_resetData(m,d);
    for(const k of ['qpos','qvel','ctrl','act','qacc_warmstart'])if(cfg[k].length)d[k].set(cfg[k]);
    mj.mj_forward(m,d);
    snapshot();
    code.restart('body-'+mode,seed,policy);
  }
  return {mj,m,d,cfg,code,snapshot,reset};
}
