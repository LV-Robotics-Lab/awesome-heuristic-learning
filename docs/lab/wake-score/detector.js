import {detector} from './c99/manifest.js';

const root='ww_xiaozhi_push_frame';
const window=root+' › ww_xiaozhi_score_window';
const fast=window+' › wwx_score_fastfood';
const owners={503:'ww_xiaozhi_init',569:window,545:fast,562:fast};
const blockAt=new Set([545,562,569]);
const returns=new Set([577,596,601,603]);

// Mirrors the host-side 600 ms pads in test_wake_word_cn.cc, including
// ignoring the last incomplete hop. Feeding continues through cooldown.
export function padded(samples){
  const x=new Int16Array(samples.length+19200);
  x.set(samples,9600);
  return x;
}
export function weight(bytes,i){
  return (bytes[i>>1]>>((i&1)*4)&15)-8;
}
export function blockDot(bytes,block,values){
  const start=block*1024,groups=[];
  for(let g=0;g<8;g++){
    const scale=bytes[4608+block*8+g];
    let dot=0;
    for(let i=g*128;i<(g+1)*128;i++)dot+=values[i]*weight(bytes,start+i);
    groups.push({scale,dot,value:Math.floor(dot*scale/64)});
  }
  return {groups,sum:groups.reduce((s,g)=>s+g.value,0)};
}

// Binaryen suspends and restores the real C stack at each probe. Neither
// resuming nor seeking into the retained UI history re-runs an earlier hop.
function instantiate(module,bytes,trace){
  if(bytes.length!==4680)throw Error('Expected 4,680 model bytes');
  const api=new WebAssembly.Instance(module,{env:{halt(){
    if(api.asyncify_get_state()===2)api.asyncify_stop_rewind();
    else api.asyncify_start_unwind(ctx);
  }}}).exports;
  const ctx=api.context(),buffer=api.memory.buffer;
  const audio=new Int16Array(buffer,api.pcm(),320);
  const vector=new Int16Array(buffer,api.vector(),1024);
  const spec=new Uint8Array(buffer,api.spec(),1024);
  const counts=new Int32Array(buffer,api.counters(),detector.paths.length);
  const order=new Uint32Array(buffer,api.order(),detector.paths.length);
  new Uint8Array(buffer,api.weights(),4680).set(bytes);
  api.init(trace?1:0);
  const values=new Int32Array(buffer,api.snapshot(),22);
  if(values[21]!==1460)throw Error('Unexpected state layout');
  function push(resume){
    if(resume)api.asyncify_start_rewind(ctx);
    api.push();
    const suspended=api.asyncify_get_state()===1;
    if(suspended)api.asyncify_stop_unwind();
    api.snapshot();
    return suspended;
  }
  return {audio,vector,spec,counts,order,values,push};
}

export function* detect(module,bytes,samples){
  const {audio,vector,spec,counts,order,values,push}=instantiate(module,bytes,true);
  const x=padded(samples),frames=Math.floor(x.length/320);
  let lastTotal=0;
  function measure(frame){
    const [pos,b,total,evaluated,raw,smooth,cooldown,hit,head,filled,hop,histIndex,histCount]=values;
    const calls=[];
    for(let i=0;i<counts.length;i++){
      if(counts[i])calls.push({path:detector.paths[i],n:counts[i],order:order[i]});
    }
    // Group by observed path, ordered by each path’s most recent invocation.
    calls.sort((a,b)=>a.order-b.order);
    counts.fill(0);
    const complete=returns.has(pos);
    const e={pos,calls,owner:owners[pos]||root,frame,frames,head,filled,hop,histIndex,histCount,
      threshold:values[18],smoothHops:values[19],cooldownHops:values[20],
      evaluated:!!evaluated,cooldown,hit:!!hit,complete,history:values.slice(13,18),
      raw:pos===580?total:raw,smooth,mel:spec.slice(),last:complete&&frame===frames,
      delay:complete?34:pos===562?42:74};
    if(blockAt.has(pos)){
      e.block=b;e.vector=vector.slice();
      if(pos===569)lastTotal=0;
      else{
        e.acc=total;e.delta=total-lastTotal;lastTotal=total;
        if(blockDot(bytes,b,e.vector).sum!==e.delta)throw Error('Observed int4 dot mismatch');
      }
    }
    return e;
  }
  yield measure(0);
  for(let frame=1;frame<=frames;frame++){
    audio.set(x.subarray((frame-1)*320,frame*320));
    let resume=false;
    do{
      resume=push(resume);
      const e=measure(frame);
      if(resume===e.complete)throw Error('Unexpected C pause');
      yield e;
    }while(resume);
  }
}

// A small verification adapter for all PCM16 hops, independent of UI history.
export function records(module,bytes,samples){
  const {audio,spec,values,push}=instantiate(module,bytes,false);
  const x=padded(samples),frames=Math.floor(x.length/320);
  const rows=new Int32Array(frames*26);
  for(let i=0;i<frames;i++){
    audio.set(x.subarray(i*320,i*320+320));
    if(push(false))throw Error('Unexpected pause');
    const j=((values[8]+63)&63)*16;
    rows.set(values.subarray(3,13),i*26);
    rows.set(spec.subarray(j,j+16),i*26+10);
  }
  return rows;
}
