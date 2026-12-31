// Gymnasium v5 uses one MuJoCo MJB per task. In addition to the shared 3.6.0
// binding, read out the pendulum's tip, constraint forces and visible poses.
import {asset} from './assets.js';
async function unpack(path,signal){
  const b=await asset(path,signal);
  return new Response(new Response(b).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export async function create(meta,signal){
  const [wasm,mjb]=await Promise.all([unpack('solver.bin',signal),unpack('gym/'+meta.key+'.bin',signal)]);
  const mod=new WebAssembly.Module(wasm),imports={};
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    const imp=imports[module]??={};
    imp[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unexpected MuJoCo import '+name)};
  }
  const e=new WebAssembly.Instance(mod,imports).exports;
  e._initialize();
  const at=e.buffer(mjb.byteLength);
  if(!at)throw Error('Cannot allocate MJB');
  new Uint8Array(e.memory.buffer,at,mjb.byteLength).set(new Uint8Array(mjb));
  if(e.open(at,mjb.byteLength)!==3006000)throw Error('Expected MuJoCo 3.6.0');
  for(const k of ['nq','nv','nu','nbody','ngeom','nsite','njnt'])if(e[k]()!==meta[k])throw Error('Incorrect '+k);
  e.wide_angles(Number(meta.arm&&meta.key==='cheetah'));
  const view=(k,n)=>new Float64Array(e.memory.buffer,e[k](),n);
  const qpos=view('qpos',meta.nq),qvel=view('qvel',meta.nv),ctrl=view('ctrl',meta.nu);
  const xpos=view('xpos',3*meta.nbody),cfrc=view('cfrc_ext',6*meta.nbody);
  const sites=view('site_xpos',3*meta.nsite),constraint=view('qfrc_constraint',meta.nv);
  const pos=view('geom_xpos',3*meta.ngeom),mat=view('geom_xmat',9*meta.ngeom);
  const anchors=view('xanchor',3*meta.njnt);
  const channels=[qpos,qvel,xpos,sites,constraint,cfrc];
  const bytes=new Float64Array(channels.reduce((n,v)=>n+v.length,0));
  const sensors=new Uint8Array(bytes.buffer);
  const exposed={
    phase_sin:e.phase_sin,phase_cos:e.phase_cos,
    reset:e.reset,
    forward(p,v){
      const a=p.getBuffer('f64'),b=v.getBuffer('f64');
      try{qpos.set(a.data);qvel.set(b.data)}finally{a.release();b.release()}
      e.forward();
    },
    step(u,n){
      const a=u.getBuffer('f64');
      try{ctrl.set(a.data)}finally{a.release()}
      if(n!==meta.skip)throw Error('Inconsistent frame skip');
      e.step(n);
    },
    post:e.post,
    read(){
      let i=0;
      for(const v of channels){bytes.set(v,i);i+=v.length}
      return sensors;
    }
  };
  function pose(){
    // Read exactly the arrays displayed by a Gym renderer. No second mj_forward.
    const p=new Float64Array(pos.length+mat.length+anchors.length);
    p.set(pos);p.set(mat,pos.length);p.set(anchors,pos.length+mat.length);
    return p;
  }
  return {exposed,pose,get time(){return e.time()},get contacts(){return e.ncon()}};
}
