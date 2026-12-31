// Two separate MuJoCo instances. A projected move never steps the live hand.
import {world,nativeFMA} from '../../vendor/mj315/index.js?v=contacts';
import {verified} from '../../upstream.js';
import {hashes} from './engine/build.js';
import {plant} from '../inputs.js?v=dex';
import {sceneBytes} from '../index.js?v=traffic1';

export async function unpack(url,digest,signal){
  const response=await fetch(new URL(url+'?v='+digest.slice(0,12),import.meta.url),{signal});
  if(!response.ok)throw Error('Rulf data HTTP '+response.status);
  const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return verified(bytes,digest);
}

export async function create(wide,signal,accelerate=true){
  const backend=accelerate&&nativeFMA()?'fused':'scalar';
  const [mod,bytes]=await Promise.all([
    unpack('./engine/'+backend+'.bin',hashes[backend],signal).then(b=>WebAssembly.compile(b)),
    sceneBytes(signal,wide)
  ]);
  const imports={};
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    (imports[module]??={})[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unexpected MuJoCo import '+name)};
  }
  const {kinetic,span,speed}=plant;
  let targets=null;
  function instance(){
    const e=new WebAssembly.Instance(mod,imports).exports;
    if(e.probe&&e.probe(1+2**-27,1-2**-27,-1)!==-(2**-54))throw Error('FMA probe failed');
    e._initialize();
    const mj=world(e,bytes),{model:m,data:d}=mj;
    const radius=m.geom_size[144],half=m.geom_size[145];
    if(m.nq!==29||m.nu!==44||m.ngeom!==49||m.opt.timestep!==.005||
      Math.abs(radius*2000-(wide?17.6:16))>1e-5)throw Error('Rulf model mismatch');
    const size=8*e.state_size(),ptr=e.buffer(size);
    if(!ptr)throw Error('State allocation failed');
    const raw=new Uint8Array(e.memory.buffer,ptr,size);
    let previewSteps=0,writes=0;
    function reset(q){
      previewSteps=writes=0;
      mj.mj_resetData(m,d);
      for(let j=0;j<22;j++)m.dof_frictionloss[j]=kinetic[j]+span[j];
      d.qpos.fill(0,0,22);
      d.qpos.set(q,22);
      mj.mj_forward(m,d);
    }
    function snapshot(){
      e.snapshot(ptr);return raw.slice();
    }
    function restore(py){
      const input=py.toJs();
      if(input.byteLength!==size)throw Error('State length mismatch');
      raw.set(input);e.restore(ptr);d.time=e.time();
      e.snapshot(ptr);
      if(!raw.every((x,i)=>x===input[i]))throw Error('State was not restored');
    }
    function write(k,phase,pulse){
      const row=targets[(k+phase)%48];
      for(let j=0;j<22;j++)d.ctrl[2*j]=row[j];
      if(pulse)d.ctrl[34]+=pulse*.014;
      writes++;
    }
    function step(){
      for(let j=0;j<22;j++){
        const ratio=d.qvel[j]/speed;
        m.dof_frictionloss[j]=kinetic[j]+span[j]*mj.decay(-ratio*ratio);
      }
      mj.mj_step(m,d);previewSteps++;
      if(mj.warning())throw Error('MuJoCo warning');
      return !!mj.contact(48);
    }
    let first=0;
    function preview(start,n,phase,delay,pulse){
      const q=new Float64Array((4*n+1)*29);
      q.set(d.qpos);first=0;
      for(let i=0;i<n;i++){
        write(start+i,phase,i>=delay&&i<delay+6?pulse:0);
        for(let j=1;j<=4;j++){
          const k=4*i+j;
          if(step()&&!first)first=4*start+k;
          q.set(d.qpos,k*29);
        }
      }
      return q;
    }
    return {mj,radius,half,reset,snapshot,restore,write,step,preview,
      contact:()=>first,position:()=>d.qpos.slice(),steps:()=>previewSteps,writes:()=>writes};
  }
  const live=instance(),branch=instance();
  return {
    live,branch,backend,
    reset(q){live.reset(q);branch.reset(q);targets=null},
    setTargets(rows){
      targets=JSON.parse(rows);
      if(targets.length!==48||!targets.every(row=>row.length===22&&row.every(Number.isFinite)))
        throw Error('Invalid starting motion');
    },
    destroy(){live.mj.model.delete();branch.mj.model.delete()}
  };
}
