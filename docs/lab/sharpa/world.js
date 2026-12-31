import {verified} from '../upstream.js';
import {nativeFMA} from '../vendor/fma.js';
import {invoke} from '../calls.js';

const digests={
  'scene.bin':'4a673713b10c00869a7b63678e05cb81491a4a7bf931ad570812e92380716bdb',
  'geometry.json':'034509df119c0e5685f2f3a823af1ad73b4f6e5bd7c200deb319047781733024',
  'scalar.bin':'36f607c3bd8b66a47a234908d48db0d53582c4dbbf47ff8832e606d051102fc3',
  'fused.bin':'64556a07481c1f06e851589eaaadcc7628f1603102beb51bfdd4ed191488481d',
  '479.py.txt':'d032105cdf81405aecd5577a44559372207bcfbaa1eff39561b2b2ded9f5e3f4',
  '201.py.txt':'8067620a4f3b8561e098a769cc3f4ab7ed38a61c65336685c94395fce5f651ae'
};
export async function loadFile(file,signal,digest=digests[file]){
  if(!digest)throw Error('Missing asset checksum');
  const response=await fetch(new URL(file+'?v='+digest.slice(0,12),import.meta.url),{signal});
  if(!response.ok)throw Error(file+' HTTP '+response.status);
  const raw=file.endsWith('.bin')?new Response(response.body.pipeThrough(new DecompressionStream('gzip'))):response;
  const data=await verified(await raw.arrayBuffer(),digest);
  return file.endsWith('.bin')?data:new TextDecoder('utf-8',{fatal:true}).decode(data);
}
export function createWorld(code,model,meta,fast){
  const mod=new WebAssembly.Module(code),imports={};
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    const ns=imports[module]??={};
    ns[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unsupported engine import '+name)};
  }
  const e=new WebAssembly.Instance(mod,imports).exports;
  if(fast&&!nativeFMA(e.probe))throw Error('FMA is unavailable');
  e._initialize();
  const size=model.byteLength,start=e.buffer(size);
  if(!start)throw Error('No memory for Sharpa model');
  new Uint8Array(e.memory.buffer,start,size).set(new Uint8Array(model));
  if(e.open(start,size)!==3006000||!e.restart())throw Error('Invalid MuJoCo model or version');
  const data=(key,n)=>new Float64Array(e.memory.buffer,e[key](),n);
  const links=data('geom_pos',3*e.ngeom()),rotations=data('geom_mat',9*e.ngeom());
  const command=data('command',28),ctrl=data('ctrl',22),contact=data('contacts',128*12);
  const qpos=data('qpos',36),qvel=data('qvel',34);
  const applied=data('applied',34),ref=data('ref',7),twist=data('twist',6);
  let integrated=false,fresh=true;
  let n,contacts,h,table,fz,status,steps,missing,firstTouch,off,unloaded,airMin;
  function measure(){
    fresh=true;integrated=false;
    n=e.measure(steps);
    if(n<0)throw Error('MuJoCo validation failed at '+steps+' ms');
    h=e.height();table=Boolean(e.table());fz=e.fz();contacts=[];
    for(let i=0;i<n;i++){
      const k=12*i,a=contact[k],b=contact[k+1];
      if(a!==meta.cube&&b!==meta.cube||a===meta.table||b===meta.table)continue;
      const other=a===meta.cube?b:a,sign=a===meta.cube?-1:1;
      contacts.push({geom:other,body:meta.hands[other],xyz:Array.from(contact.subarray(k+3,k+6)),
        force:[sign*contact[k+6],sign*contact[k+7],sign*contact[k+8]]});
    }
    if(firstTouch==null&&contacts.length)firstTouch=steps;
    if(!table){
      off??=steps;
      if(!contacts.length){missing++;unloaded??=steps}
      airMin=airMin===null?fz:Math.min(airMin,fz);
    }
    status=h>=.2&&!table&&fz>0?'review':steps>=15000?'timeout':'running';
  }
  function reset(){
    if(!e.restart())throw Error('Sharpa reset failed');
    steps=missing=0;off=firstTouch=unloaded=airMin=null;measure();
  }
  function accept(row){
    if(row.length!==28)throw Error('Expected 28 controls');
    command.set(row);
    if(!invoke('validate',e.validate))throw Error('Out of range Sharpa command');
    ctrl.set(command.subarray(6));
  }
  function wrist(){e.wrist()}
  function integrate(){
    invoke('mj_step',()=>e.step(1));
    ++steps;
    integrated=true;fresh=false;
  }
  // The upstream evaluator refreshes contacts at the integrated pose.
  function forward(){invoke('mj_forward',e.forward);integrated=false}
  function update(){invoke('measure',measure)}
  function advance(){integrate();forward();update()}
  function state(){
    return {steps,h,table,fz,contacts,status,missing,firstTouch,off,unloaded,airMin};
  }
  function shapes(){
    const meshes={};
    for(const [key,[nv,nf]] of Object.entries(meta.meshes))meshes[key]={
      v:new Float32Array(e.memory.buffer,e.verts(+key),nv*3).slice(),
      f:new Uint32Array(e.memory.buffer,e.faces(+key),nf*3).slice()
    };
    return {shapes:meta.shapes,meshes,cube:meta.cube};
  }
  function sample(){
    return {qpos,qvel,ctrl,qfrc_applied:applied,wrist_pose:ref,wrist_twist:twist,
      metrics:[e.time(),h,fz,+table],contacts:contact.subarray(0,12*n),command};
  }
  function frame(){
    return {pos:Float32Array.from(links),rot:Float32Array.from(rotations),xy:[0,0]};
  }
  reset();
  return {accept,wrist,advance,integrate,forward,update,cube:meta.cube,
    integrated:()=>integrated,fresh:()=>fresh,reset,frame,state,shapes,sample,steps:()=>steps,status:()=>status,
    time:()=>e.time(),qpos,ctrl,command,ref,twist,applied,fast};
}

export async function world(signal,accelerate=true){
  const fast=accelerate&&nativeFMA();
  const [scene,meta,code]=await Promise.all([
    loadFile('scene.bin',signal),loadFile('geometry.json',signal),loadFile(fast?'fused.bin':'scalar.bin',signal)
  ]);
  return createWorld(code,scene,JSON.parse(meta),fast);
}
