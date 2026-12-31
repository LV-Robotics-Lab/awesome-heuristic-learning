// The starts are source-generated MuJoCo models, randomization and initial
// state only. No demonstration paths, action records or labels are loaded.
import {verified} from '../upstream.js';
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
export async function exact(stream,count,sha){
  const reader=stream.getReader(),bytes=new Uint8Array(count);
  let offset=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    if(offset+value.length>count){
      await reader.cancel();throw Error('Oversize input');
    }
    bytes.set(value,offset);offset+=value.length;
  }
  if(offset!==count)throw Error('Truncated input');
  return verified(bytes,sha);
}
export async function pinned({repo,rev,path,local,size,sha},signal){
  const routes=['https://raw.githubusercontent.com/'+repo+'/'+rev+'/'+path,
    'https://cdn.jsdelivr.net/gh/'+repo+'@'+rev+'/'+path];
  if(['localhost','127.0.0.1','[::1]'].includes(location.hostname))
    routes.unshift(new URL('../../media/sources/'+local,import.meta.url));
  let error;
  for(const url of routes){
    signal.throwIfAborted();
    try{
      const stop=AbortSignal.any([signal,AbortSignal.timeout(10000)]);
      const r=await fetch(url,{signal:stop,credentials:'omit',referrerPolicy:'no-referrer'});
      if(!r.ok||!r.body)throw Error('Source HTTP '+r.status);
      return await exact(r.body,size,sha);
    }catch(e){error=e}
  }
  throw error;
}
export async function fixed(url,sha,signal){
  const r=await fetch(url,{signal});
  if(!r.ok)throw Error('Resource HTTP '+r.status);
  return decode(await verified(new Uint8Array(await r.arrayBuffer()),sha));
}
export async function physics(mj,base,layout,hash,signal){
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  const files=JSON.parse(await fixed(new URL('files.json',base),hash,signal));
  const trial=files[String(layout)];
  if(!trial||trial===files.mesh)throw Error('Unknown start');
  async function inflate({name,sha,size}){
    const r=await fetch(new URL(name,base),{signal});
    if(!r.ok||!r.body)throw Error(name+' HTTP '+r.status);
    return exact(r.body.pipeThrough(new DecompressionStream('gzip')),size,sha);
  }
  const [state,triangles]=await Promise.all([inflate(trial),inflate(files.mesh)]);
  const meshes={};
  let at=0;
  for(const [key,n,k] of files.mesh.parts){
    const v=new Float32Array(triangles.buffer,at,n*3);at+=12*n;
    const f=new Uint32Array(triangles.buffer,at,k*3);at+=12*k;
    meshes[key]={v,f};
  }
  if(at!==triangles.byteLength)throw Error('Mesh layout');
  const end=new DataView(state.buffer).getUint32(0,true)+4;
  const meta=JSON.parse(decode(state.subarray(4,end)));
  if(trial.seed!==meta.seed||trial.task!==meta.task)throw Error('Start mismatch');
  const path='/start.mjb',fs=new mj.MjVFS();
  let m;
  mj.FS.writeFile(path,state.subarray(end));
  try{m=mj.MjModel.from_binary_path(path,fs)}
  finally{mj.FS.unlink(path);fs.delete()}
  if(!m||m.nq!==meta.qpos.length||m.nu!==meta.ctrl.length)throw Error('Model mismatch');
  const d=new mj.MjData(m),view=new mj.MjData(m);
  function reset(){
    mj.mj_resetData(m,d);
    d.qpos.set(meta.qpos);d.ctrl.set(meta.ctrl);
    if(meta.mocap.length){d.mocap_pos.set(meta.mocap);d.mocap_quat.set(meta.mocap_q)}
    mj.mj_forward(m,d);
  }
  // Rendering must have zero effect on the state used by the next image.
  // A disturbance can change qpos or mocap at the same instant as the last
  // step. Invalidating the spectator clock forces a refresh at that line.
  const renderState={time:-1,
    get qpos(){return view.qpos},get xpos(){return view.geom_xpos},get xmat(){return view.geom_xmat}};
  const renderer={renderState,mj_fwdPosition(){
    if(meta.mocap.length){
      view.mocap_pos.set(d.mocap_pos);view.mocap_quat.set(d.mocap_quat);
    }
    mj.mj_fwdPosition(m,view);
  }};
  function contacts(){
    const vec=d.contact,pairs=[];
    // In this build d.contact returns a new vector of current contacts.
    // Release both temporary wrappers and the vector, even on an early exit.
    try{
      for(let i=0,n=vec.size();i<n;i++){
        const c=vec.get(i);
        try{pairs.push([c.geom[0],c.geom[1]])}finally{c.delete()}
      }
    }finally{vec.delete()}
    return pairs;
  }
  function warnings(){
    // In contrast, d.warning is a view owned by the data object.
    const vec=d.warning;
    for(let i=0;i<vec.size();i++){
      const w=vec.get(i);
      try{if(w.number>0)return true}finally{w.delete()}
    }
    return false;
  }
  const visual={meshes,shapes:meta.shapes.map(o=>o.type===0?
    {...o,type:6,size:[o.size[0]||1,o.size[1]||1,.000001]}:o)};
  return {mj,model:m,data:d,meta,trial,visual,renderer,contacts,warnings,reset,
    refresh(){renderState.time=-1},
    dispose(){view.delete();d.delete();m.delete()}};
}
