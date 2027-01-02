import {verified} from '../upstream.js';

async function unpack(data){
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
function unavailable(){throw Error('Unexpected WASI service request')}
const wasi={fd_close:()=>0,fd_seek:()=>0,fd_write:unavailable,fd_prestat_get:()=>8,
  fd_prestat_dir_name:()=>8,poll_oneoff:()=>8,proc_exit:unavailable,environ_get:()=>0,
  environ_sizes_get:()=>0,random_get:unavailable,clock_time_get:unavailable};

async function run(){
  const {sha,digests,ticks,writes,episodes}=await (await fetch('./manifest.json')).json();
  async function load(name){
    const r=await fetch(name);
    if(!r.ok)throw Error(name+' '+r.status);
    return verified(await r.arrayBuffer(),digests[name]);
  }
  const [binary,compressed,cpp]=await Promise.all(['wbc.bin','input.bin','controller.cpp.txt'].map(load));
  const rows=new Float32Array(await unpack(compressed));
  if(rows.length!==93*ticks)throw Error('Input size');
  const {instance}=await WebAssembly.instantiate(binary,{wasi_snapshot_preview1:wasi});
  const a=instance.exports;
  a._initialize();
  const out=new Float32Array(ticks*81),state=new Float32Array(ticks*96),paths=new Uint32Array(ticks*24);
  let input,rescues=0;
  for(let i=0;i<ticks;i++){
    if(!input?.length)input=new Float32Array(a.memory.buffer,a.wbc_input(),86);
    input.set(rows.subarray(93*i,93*i+86));
    if(a.wbc_run(+(i===0))!==81)throw Error('Controller stopped at tick '+i);
    const memory=a.memory.buffer;
    out.set(new Float32Array(memory,a.wbc_output(),81),81*i);
    state.set(new Float32Array(memory,a.wbc_state(),96),96*i);
    const trace=new Uint32Array(memory,a.wbc_trace(),24);
    if(!trace[0]||trace[0]>=24||trace[trace[0]]!==469)throw Error('Invalid trace '+i);
    paths.set(trace,24*i);
    rescues+=out[81*i+71];
    if(i%2000===0)postMessage({progress:i});
  }
  // Fetch both reference streams only after every output has been computed.
  postMessage({progress:ticks});
  const reference=await unpack(await load('references.bin'));
  if(reference.byteLength!==4*(ticks*15+writes*16))throw Error('Reference size');
  const policy=new Float32Array(reference,0,15*ticks),index=new Int32Array(reference,60*ticks,writes);
  const written=new Float32Array(reference,60*ticks+4*writes),counts=new Uint16Array(ticks);
  function compare(ref,i,tick){
    let peak=0;
    for(let j=0;j<15;j++)peak=Math.max(peak,Math.abs(out[81*tick+j]-ref[15*i+j]));
    if(!Number.isFinite(peak))throw Error('Invalid comparison at tick '+tick);
    return peak;
  }
  let policyError=0,writeError=0;
  for(let i=0;i<ticks;i++)policyError=Math.max(policyError,compare(policy,i,i));
  for(let i=0;i<writes;i++){
    const tick=index[i];
    writeError=Math.max(writeError,compare(written,i,tick));
    counts[tick]++;
  }
  const stats={policyError,writeError,rescues,ticks,writes,unwritten:counts.filter(n=>!n).length};
  postMessage({sha,cpp:new TextDecoder().decode(cpp),episodes,stats,rows,out,state,paths,counts},
    [rows,out,state,paths,counts].map(arr=>arr.buffer));
}
run().catch(error=>postMessage({error:String(error)}));
