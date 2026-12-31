// Single-world MuJoCo 3.15.0 adapter. The two builds differ only in how they
// evaluate a fused multiply-add. Dispatch only after checking the actual CPU.
import {hashes,probe} from './build.js?v=pelvis';
import {verified} from '../../upstream.js';

function fused(madd) {
  return madd(1+2**-27,1-2**-27,-1)===-(2**-54);
}
export function nativeFMA() {
  try {
    const code=Uint8Array.from(atob(probe),c=>c.charCodeAt(0));
    return fused(new WebAssembly.Instance(new WebAssembly.Module(code)).exports.probe);
  } catch {return false}
}
export async function solver(signal,accelerate=true) {
  const key=accelerate&&nativeFMA()?'fused':'scalar';
  const url=new URL(key+'.bin?v='+hashes[key].slice(0,12),import.meta.url);
  const res=await fetch(url,{signal});
  if(!res.ok)throw Error('MuJoCo HTTP '+res.status);
  const bytes=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mod=await WebAssembly.compile(await verified(bytes,hashes[key]));
  const imports={};
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    // No external files, threads or plugins are needed by the hand scene.
    const api=imports[module]??={};
    api[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unexpected MuJoCo import '+name)};
  }
  const e=new WebAssembly.Instance(mod,imports).exports;
  if(key==='fused'&&!fused(e.probe))return solver(signal,false);
  e._initialize();
  return e;
}
export function world(e,bytes,version=3015000) {
  const at=e.buffer(bytes.byteLength);
  if(!at)throw Error('Cannot allocate the MuJoCo model');
  new Uint8Array(e.memory.buffer,at,bytes.byteLength).set(bytes);
  if(e.open(at,bytes.byteLength)!==version)throw Error('Cannot open this model with the requested version of MuJoCo');
  const b=e.memory.buffer;
  const view=(key,n,type=Float64Array)=>new type(b,e[key](),n);
  const decoder=new TextDecoder();
  const string=ptr=>{
    if(!ptr)return '';
    const bytes=new Uint8Array(b,ptr,256),end=bytes.indexOf(0);
    return decoder.decode(end<0?bytes:bytes.subarray(0,end));
  };
  const nq=e.nq(),nv=e.nv(),nu=e.nu(),ng=e.ngeom(),nb=e.nbody();
  const model={
    nq,nv,nu,nbody:nb,nmesh:e.nmesh(),ngeom:ng,opt:{timestep:e.dt()},
    dof_frictionloss:view('dof_frictionloss',nv),
    geom_size:view('geom_size',ng*3),geom_rgba:view('geom_rgba',ng*4,Float32Array),
    mat_rgba:view('mat_rgba',e.nmat()*4,Float32Array),
    mesh_vert:view('mesh_vert',e.nmeshvert()*3,Float32Array),
    mesh_face:view('mesh_face',e.nmeshface()*3,Int32Array),
    geomName:i=>string(e.geom_name(i)),bodyName:i=>string(e.body_name(i)),
    delete:e.close,
  };
  for(const key of ['geom_type','geom_group','geom_dataid','geom_matid','geom_bodyid'])
    model[key]=view(key,ng,Int32Array);
  for(const key of ['mesh_vertadr','mesh_vertnum','mesh_faceadr','mesh_facenum'])
    model[key]=view(key,e.nmesh(),Int32Array);
  const data={
    qpos:view('qpos',nq),qvel:view('qvel',nv),qacc:view('qacc',nv),ctrl:view('ctrl',nu),
    xpos:view('xpos',nb*3),xmat:view('xmat',nb*9),time:0,
  };
  const renderState={
    time:NaN,qpos:view('draw_pos',nq),
    geom_xpos:view('geom_xpos',ng*3),geom_xmat:view('geom_xmat',ng*9),
  };
  if(e.xfrc_applied&&e.geom_friction&&e.nsensordata){
    model.geom_friction=view('geom_friction',3*ng);
    model.geom_priority=view('geom_priority',ng,Int32Array);
    data.xfrc_applied=view('xfrc_applied',6*nb);
    data.sensordata=view('sensordata',e.nsensordata());
  }
  if(version===3011000){
    model.body_mass=view('body_mass',nb);
    data.xipos=view('xipos',3*nb);
    data.qfrc_applied=view('qfrc_applied',nv);
    data.qfrc_constraint=view('qfrc_constraint',nv);
    data.cfrc_ext=view('cfrc_ext',6*nb);
    data.site_xpos=view('site_xpos',3*e.nsite());
    renderState.xanchor=view('xanchor',3*e.njnt());
  }
  return {
    mj_rnePostConstraint:e.post,
    model,data,renderState,accelerated:!!e.probe,contact:e.contact,warning:e.warning,decay:e.decay,
    mj_resetData(){e.reset();data.time=e.time()},
    mj_forward:e.forward,
    mj_step(){e.step();data.time=e.time()},
    mj_fwdPosition(){e.draw(renderState.time)},
  };
}
