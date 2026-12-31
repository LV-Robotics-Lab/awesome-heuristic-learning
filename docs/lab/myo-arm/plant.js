import {runtime} from '../jepa2265/source.js';
import {exact} from '../jepa2265/simulation.js';
import {engine} from '../elf3/physics.js';
import spec from './assets.js';

const decode=data=>new TextDecoder('utf-8',{fatal:true}).decode(data);
import {checked,anatomy as meshData,readName} from '../myo-body/plant.js';
const fileNames={T:'track.py',M:'motor.py',A:'arm.py',P:'paths.py',F:'arm_fixed.py'};
export const source='https://github.com/'+spec.repo+'/tree/'+spec.commit+'/myo_reach_hl/tracking';

export function anatomy(m,zh){
  const result=meshData(m,zh,'arm');
  result.anatomy.parts=result.anatomy.parts.filter(p=>p.name!=='logo'&&p.name!=='meshscene');
  return result;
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
    if(!name.endsWith('.txt')&&!name.endsWith('.npy'))continue;
    py.FS.writeFile('/policy/'+name.replace(/\.txt$/,''),b);
  }
  py.runPython(decode(files['bridge.py']));
  const [prepare,restart,advance,same]=['prepare','restart','advance','same_input'].map(k=>py.globals.get(k));
  let config;
  try{config=JSON.parse(prepare(check))}finally{prepare.destroy()}
  function array(proxy){
    try{return proxy.toJs()}finally{proxy.destroy()}
  }
  const controller={source,raw,config,
    restart(path,index,policy,sigma){return array(restart(path,index,policy,sigma))},
    where(key){
      const [first,last]=config.spans[key],tag=key[0];
      return {src:first+offsets[tag],end:last+offsets[tag],file:fileNames[tag],line:first};
    },
    next(){const msg=advance();return msg?JSON.parse(msg):null},
    sameInput(tip,z){
      if(!check)throw Error('Comparison mode only');
      return array(same(tip,z));
    },
    destroy(){[restart,advance,same].forEach(p=>p.destroy())}
  };
  for(const [key,offset] of Object.entries(config.addresses)){
    const size=key==='fault'?1:key==='qpos'||key==='qvel'?18:['goal','point'].includes(key)?3:50;
    const Type=key==='fault'?Int32Array:['action','provisional'].includes(key)?Float32Array:Float64Array;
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
    return mj.MjModel.from_xml_path('/muscle/arm.xml',vfs);
  }finally{vfs.delete();for(const p of paths)mj.FS.unlink(p)}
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
     readName(m,'site',cfg.tip)!=='IFtip'||readName(m,'site',cfg.goal)!=='IFtip_target'||
     cfg.muscles.some((k,i)=>readName(m,'actuator',i)!==k))
    throw Error('Unexpected MyoArm layout');
  const code=adapt(py,check,files),warnings=d.warning;
  function snapshot(){
    code.point.set(d.site_xpos.subarray(3*cfg.tip,3*cfg.tip+3));
    code.qpos.set(d.qpos);code.qvel.set(d.qvel);
    code.activation.set(d.act);code.fault[0]=0;
    for(let i=0;i<warnings.size();i++){
      const w=warnings.get(i);
      try{if(w.number)code.fault[0]=1}finally{w.delete()}
    }
  }
  function reset(){
    mj.mj_resetData(m,d);m.site_pos.set(code.goal,cfg.goal*3);
    mj.mj_forward(m,d);
    snapshot();
  }
  // The WASM bindings expose integration state. Also retain the exact last
  // site and drawing buffers. Calling forward after restore would resample the
  // fingertip at a different time from arm.Arm.reset.
  const bits=mj.mjtState.mjSTATE_INTEGRATION.value;
  const anchor=new mj.MjData(m);
  const visual=['site_xpos','geom_xpos','geom_xmat','ten_wrapadr','ten_wrapnum','wrap_xpos'];
  let buffers;
  function save(){
    mj.mj_copyState(m,d,anchor,bits);
    if(anchor.time!==d.time)throw Error("Arm snapshot mismatch");
    buffers=visual.map(k=>d[k].slice());
  }
  function restore(){
    mj.mj_copyState(m,anchor,d,bits);
    buffers.forEach((v,i)=>d[visual[i]].set(v));snapshot();
  }
  return {mj,m,d,cfg,code,snapshot,reset,save,restore};
}
