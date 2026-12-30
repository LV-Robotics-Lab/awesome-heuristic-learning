// MuJoCo handles the dynamics. The original Python code generates every command.
import loadMujoco from './mujoco401/mujoco.js';
import {loadPyodide} from '../pybot/python/pyodide.mjs';
import {invoke,entered} from '../calls.js';

const samples=[20000,20001];
const modules=['policy.py','tri.json','a055.json','arm.py','pads.py','profiles.py','features.py','clouds.py','preview.py'];
const decode=b=>new TextDecoder().decode(b);
export async function unpack(data){
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function interdigit(m,meta){
  // simulation/rollout.py enable_interdigit. Regions use the URDF finger tree.
  const {regions,first}=meta;
  const mask=((1<<(Math.max(...regions)+1))-1)<<3;
  for(let g=0;g<m.ngeom;g++){
    const body=m.geom_bodyid[g],finger=regions[body-first];
    if(finger===undefined||finger<0)continue;
    const bit=8<<finger;
    m.geom_contype[g]|=bit;
    m.geom_conaffinity[g]|=mask^bit;
    m.body_contype[body]|=bit;
    m.body_conaffinity[body]|=mask^bit;
  }
  for(const [name,expected] of Object.entries(meta.masks)){
    if(m[name].length!==expected.length||m[name].some((v,i)=>v!==expected[i]))throw Error('Collision mask mismatch '+name);
  }
}
function warningCount(d){
  const warnings=d.warning;
  let count=0;
  // MjData owns this vector. Only the individual copies need releasing.
  for(let i=0;i<warnings.size();i++){
    const w=warnings.get(i);
    count+=w.number;
    w.delete();
  }
  return count;
}
function contact(mj,m,d,meta,force){
  const contacts=d.contact;
  try{
    for(let i=0;i<d.ncon;i++){
      const c=contacts.get(i),u=m.geom_bodyid[c.geom1],v=m.geom_bodyid[c.geom2];
      c.delete();
      if((u===meta.target&&v>=meta.first)||(v===meta.target&&u>=meta.first)){
        invoke('mj_contactForce',()=>mj.mj_contactForce(m,d,i,force));
        if(force.GetView()[0]>1e-5)return true;
      }
    }
    return false;
  }finally{contacts.delete()}
}

async function python(io){
  const quiet=()=>{};
  const py=await loadPyodide({
    indexURL:io.pyDir||new URL('../pybot/python/',import.meta.url).href,
    packageBaseUrl:io.wheelDir||new URL('../hlimage/wheels/',import.meta.url).href,
    stdout:quiet,stderr:quiet
  });
  await py.loadPackage(['numpy','scipy'],{checkIntegrity:true,messageCallback:quiet,
    errorCallback:message=>{throw Error(message)}});
  return py;
}
export async function createRun({readBytes,seed,io={},zh=false}){
  const started=performance.now();
  const paths=['bridge.py','criterion.py','inputs/manifest.json','inputs/robot.json','inputs/env.bin',
    ...modules.map(f=>'cloud_grasp/'+f),...samples.flatMap(i=>['inputs/local-'+i+'.bin','inputs/scene-'+i+'.bin'])];
  const [mj,py,files]=await Promise.all([
    readBytes('mujoco401/mujoco.bin').then(unpack).then(wasmBinary=>loadMujoco({wasmBinary})),
    python(io),
    Promise.all(paths.map(async p=>[p,await readBytes(p)])).then(Object.fromEntries)
  ]);
  const meta=JSON.parse(decode(files['inputs/manifest.json']));
  if(mj.mj_versionString()!==meta.version||meta.version!=='4.0.1')throw Error('Expected MuJoCo 4.0.1');
  const scenes=new Map();
  for(const index of samples){
    const xml=decode(await unpack(files['inputs/scene-'+index+'.bin']));
    const model=mj.MjModel.from_xml_string(xml);
    for(const dim of ['nu','nq','ngeom','nbody'])if(model[dim]!==meta[dim])throw Error('XML '+dim);
    if(Math.abs(model.opt.timestep*meta.rate*meta.substeps-1)>1e-12)throw Error('Step duration');
    interdigit(model,meta);
    scenes.set(index,{model,data:new mj.MjData(model)});
  }
  globalThis.grasp_enter=entered;
  py.FS.mkdirTree('/ag/cloud_grasp');
  for(const [path,bytes] of Object.entries(files)){
    if(!path.includes('scene-'))py.FS.writeFile('/ag/'+path.replace('inputs/',''),bytes);
  }
  py.runPython(decode(files['bridge.py']));
  const functions=['reset','project','evaluate','status','report','consecutive','current_cloud'];
  const api=Object.fromEntries(functions.map(k=>[k,py.globals.get(k)]));
  const {nu,addr,target,rate,steps}=meta;
  const q=new Float64Array(nu),force=new mj.DoubleBuffer(6);
  let t,count,best,z0,current,latest,control,model,data,cloudTick,cloudPose,verdict;
  function reset(index){
    current=scenes.has(index)?index:20000;
    ({model,data}=scenes.get(current));
    api.reset(current);
    mj.mj_resetData(model,data);
    for(let j=0;j<nu;j++)data.qpos[addr[j]]=data.ctrl[j]=meta.home[j]??0;
    for(let i=0;i<meta.settle;i++)mj.mj_step(model,data);
    mj.mj_forward(model,data);
    z0=data.xpos[3*target+2];
    if(!(z0>=-.01&&Math.hypot(...data.qvel.slice(-6,-3))<=.2))throw Error('Mug did not settle');
    t=count=best=0;
    latest=control=cloudPose=verdict=null;
    cloudTick=-1;
  }
  reset(seed);
  function* tick(){
    if(t>steps)return true;
    const pos=data.xpos.slice(3*target,3*target+3),rot=data.xmat.slice(9*target,9*target+9);
    const firstZ=invoke('world_object',()=>api.project(rot,pos));
    cloudTick=t;
    cloudPose={pos,rot};
    control=null;
    yield {line:0,value:'8192 × 3 · z[0] '+(firstZ*1000).toFixed(2)+' mm'};
    for(let j=0;j<nu;j++)q[j]=data.qpos[addr[j]];
    yield {line:1,value:'19 · q[0] '+q[0].toFixed(4)+' rad'};
    const u=invoke('Controller.step',()=>Float64Array.from(api.evaluate(t,q)));
    if(u.length!==nu||!u.every(Number.isFinite))throw Error('Invalid command');
    control=JSON.parse(api.status());
    yield {line:2,value:'t '+t+(zh?' · 增益 ':' · gain ')+control.gain.toFixed(4)};
    const lift=pos[2]-z0;
    yield {line:3,value:(1000*lift).toFixed(2)+' mm'};
    const touch=lift>=meta.threshold_m&&invoke('hand_contact',()=>contact(mj,model,data,meta,force));
    yield {line:4,value:touch?'True':'False'};
    count=invoke('consecutive',()=>api.consecutive(count,lift,touch));
    best=Math.max(best,count);
    latest={t,sec:data.time,pos:[...pos],rot:[...rot],lift_m:lift,touch,count,q:[...q],u:[...u],control};
    yield {line:5,value:count+' / '+meta.threshold_samples};
    if(t++<steps){
      invoke('ctrl.set',()=>data.ctrl.set(u));
      yield {line:6,value:(zh?'19 · 拇指 ':'19 · thumb ')+u[7].toFixed(4)+' rad'};
      for(let i=0;i<meta.substeps;i++)invoke('mj_step',()=>mj.mj_step(model,data));
      yield {line:7,value:t+' / '+steps};
      invoke('mj_forward',()=>mj.mj_forward(model,data));
      yield {line:8,value:(t/rate).toFixed(4)+' s'};
      return false;
    }
    if(warningCount(data)||Math.abs(data.time-6)>=1e-5)throw Error('MuJoCo solver');
    verdict=best>=meta.threshold_samples;
    yield {line:9,value:verdict?'True':'False'};
    return true;
  }
  return {
    mj,meta,tick,reset,
    get model(){return model},get data(){return data},get frame(){return latest},
    get index(){return current},get best(){return best},get z0(){return z0},
    get verdict(){return verdict},get cloudPose(){return cloudPose},
    get control(){return control},get cloudTick(){return cloudTick},
    cloud:()=>cloudTick<0?null:Float32Array.from(api.current_cloud()),
    local:Object.fromEntries(samples.map(i=>[i,new Float32Array(files['inputs/local-'+i+'.bin'].buffer)])),
    environment:new Float32Array(files['inputs/env.bin'].buffer),
    original:modules.map(file=>'# cloud_grasp/'+file+'\n'+decode(files['cloud_grasp/'+file])).join('\n\n')+
      '\n\n# simulation/criterion.py\n'+decode(files['criterion.py']),
    result(){
      if(verdict===null)throw Error('Rollout incomplete');
      return {best,success:verdict,elapsed:(performance.now()-started)/1e3,
        report:JSON.parse(api.report()),warnings:warningCount(data)};
    },
    dispose(){
      for(const f of Object.values(api))f.destroy();
      for(const s of scenes.values()){s.data.delete();s.model.delete()}
      force.delete();delete globalThis.grasp_enter;
    }
  };
}
