import {loadFile} from '../world.js';
import {verified} from '../../upstream.js';
import {nativeFMA} from '../../vendor/fma.js';
import {invoke} from '../../calls.js';
import {hashes} from './digests.js';

const names=['thumb','index','middle','ring','pinky'];
export const asset=(name,signal)=>loadFile('walk/'+name,signal,hashes[name]);

// Reassemble this model's own MJB from the byte ranges it shares with the
// cube-lift model. The reconstructed model is checked before parsing.
async function scene(meta,signal){
  const [base,changes]=await Promise.all([loadFile('scene.bin',signal),asset('ground.bin',signal)]);
  const parent=new Uint8Array(base),delta=new Uint8Array(changes);
  const {size,sha256,spans}=meta.shared;
  const data=new Uint8Array(size);
  let p=0,q=0;
  for(const [start,index,n] of spans){
    data.set(delta.subarray(q,q+start-p),p);
    q+=start-p;
    data.set(parent.subarray(index,index+n),start);
    p=start+n;
  }
  if(delta.length-q!==size-p)throw Error('Sharpa model data truncated');
  data.set(delta.subarray(q),p);
  return verified(data.buffer,sha256);
}

export async function world(signal,fast=nativeFMA()){
  const [geom,wasm]=await Promise.all([asset('geometry.json',signal),asset(fast?'fused.bin':'scalar.bin',signal)]);
  const meta=JSON.parse(geom);
  const mod=new WebAssembly.Module(wasm),imports={};
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    const ns=imports[module]??={};
    ns[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unsupported MuJoCo import '+name)};
  }
  const e=new WebAssembly.Instance(mod,imports).exports;
  if(fast&&!nativeFMA(e.probe))throw Error('Fused math unavailable');
  e._initialize();
  const model=await scene(meta,signal);
  const start=e.buffer(model.byteLength);
  if(!start)throw Error('Sharpa scene exceeds available memory');
  new Uint8Array(e.memory.buffer,start,model.byteLength).set(new Uint8Array(model));
  if(e.open(start,model.byteLength)!==3006000||!e.init_walk())throw Error('Unexpected MuJoCo model');
  const view=(key,n)=>new Float64Array(e.memory.buffer,e[key](),n);
  const position=view('geom_pos',3*e.ngeom()),rotation=view('geom_mat',9*e.ngeom());
  const ctrl=view('ctrl',22),command=view('command',22),qpos=view('qpos',29),qvel=view('qvel',28);
  const point=view('point',6),com=view('com',3);
  const visual=()=>{
    const meshes={};
    for(const [key,[nv,nf]] of Object.entries(meta.meshes))meshes[key]={
      v:new Float32Array(e.memory.buffer,e.verts(+key),nv*3).slice(),
      f:new Uint32Array(e.memory.buffer,e.faces(+key),nf*3).slice()
    };
    return {shapes:meta.shapes,meshes};
  };

  let tick,origin,previous,stats;
  function support(){
    const loads={thumb:0,index:0,middle:0,ring:0,pinky:0},slip=[0,0,0,0,0],contacts=[];
    for(let i=0;i<e.ncon();i++){
      const link=e.ground_link(i);
      if(link<0)continue;
      const finger=invoke('mj_contactForce',()=>e.normal(i,link));
      const name=names[finger]??meta.names[link];
      loads[name]=(loads[name]??0)+point[3];
      // The archive stores the last tangential speed for each distal link.
      if(finger>=0)slip[finger]=invoke('mj_jac',()=>e.slide(i,link));
      contacts.push({finger,link,xyz:Array.from(point.subarray(0,3)),normal:point[3],vx:point[4],vy:point[5]});
    }
    return {loads,slip,contacts,force:names.map(k=>loads[k])};
  }
  function measure(){
    const supportData=invoke('support',support),z=invoke('clearance',e.clearance);
    const fault=['','warning','nonfinite','time','palm'][e.fault(z,tick)];
    const x=com[0]-origin[0],dy=com[1]-origin[1];
    const minZ=Math.min(z,previous?.minZ??Infinity);
    const y=Math.max(Math.abs(dy),previous?.y??0);
    const first=tick===500?x:previous?.first??null;
    const second=first===null?null:x-first;
    stats={tick,x,dy,y,z,minZ,first,second,fault,result:'running',com:Array.from(com),origin,...supportData};
    previous=stats;
    return stats;
  }
  function verdict(){
    const {fault,tick,x,first,second,y}=stats;
    stats.result=fault||(tick!==1000?'running':
      x<.10?'short':Math.min(first,second)<.03?'half':y>.05?'drift':'review');
    return stats.result;
  }
  function reset(mu){
    if(!e.start_trial(mu))throw Error('Use a ground friction from 0.8 to 1.2');
    tick=0;previous=null;origin=Array.from(com);measure();
  }
  function accept(values){
    if(values.length!==22)throw Error('Expected 22 servo targets');
    command.set(values);
    if(!e.apply())throw Error('Invalid finger target');
  }
  function advance(){
    invoke('mj_step',()=>e.step(10));
    invoke('mj_forward',e.forward);
    tick++;
    return {com:Array.from(com),tick,origin};
  }
  function observe(){
    return {time:e.time(),qpos:Array.from(qpos),qvel:Array.from(qvel),ctrl:Array.from(ctrl),support:stats.loads};
  }
  function frame(){
    return {pos:Float32Array.from(position),rot:Float32Array.from(rotation),angles:[0,7,11,15,20].map(i=>ctrl[i]),xy:[0,0]};
  }
  return {fast,reset,accept,advance,measure,verdict,observe,frame,visual,time:e.time,stats:()=>stats,
    sample:()=>({time:e.time(),...stats,qpos,qvel,ctrl})};
}
