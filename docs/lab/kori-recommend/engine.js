export const policies=['Freeze','Work','Open','Cycle','Random','Burst','CycleBlind','RandomBlind','Ask','Ask2','Other','VarCycle','VarRandom','Quota','Follow','Posterior','Guard'];
export const worlds=['stable','visible','hidden'];
export async function file(path){
  const r=await fetch(new URL(path,import.meta.url));
  if(!r.ok)throw Error(path+' '+r.status);
  return r;
}
export async function engine(){
  const unused=()=>{throw Error('Unexpected WASI call')};
  const raw=await (await file('feed.wasm')).arrayBuffer();
  const {instance:{exports:x}}=await WebAssembly.instantiate(raw,{wasi_snapshot_preview1:{fd_close:unused,fd_write:unused,fd_seek:unused,poll_oneoff:unused}});
  x._initialize();
  const packed=new Uint8Array(await (await file('worlds.bin')).arrayBuffer());
  if(packed.length!==512*4804)throw Error('Incomplete streams');
  function begin({seed,world,policy,cold=false}){
    const offset=(seed-61000)*4804;
    if(!Number.isInteger(seed)||seed<61000||seed>61511||!worlds.includes(world)||!policies.includes(policy))throw Error('Invalid stream');
    new Uint8Array(x.memory.buffer,x.input(),4804).set(packed.subarray(offset,offset+4804));
    x.unpack();
    const first=x.begin(seed,worlds.indexOf(world),policies.indexOf(policy),+cold);
    return {first,change:packed[offset]+256*packed[offset+1],old:packed[offset+2],up:packed[offset+3]};
  }
  function tick(flip=false){
    const ptr=x.tick(+flip);
    return new Float64Array(x.memory.buffer,ptr,64);
  }
  function full(){
    const ptr=x.full();
    return new Uint8Array(x.memory.buffer,ptr,3073).slice();
  }
  return {begin,tick,full};
}
