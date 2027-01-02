import {assets} from '../boneseed/source.js';
import {init} from './runtime.js';

const signal=new AbortController().signal;
const paths=new Map();
let reset,tick,n,frame,queue=[],primed=false;

function report(stage){postMessage({type:'check',value:stage})}
async function read(path,format){
  const response=await fetch(new URL(path,import.meta.url),{signal});
  if(!response.ok)throw Error('Cannot read '+path);
  return response[format]();
}

async function boot(){
  const [{py,files},{scene,buf},trace]=await Promise.all([
    init(signal,report),assets(signal),read('./trace.py.txt','text')
  ]);
  py.runPython(trace);
  reset=py.globals.get('reset');
  tick=py.globals.get('tick');
  const info=JSON.parse(reset(0));
  if(info.names.length!==31||info.joints.length!==29||
     scene.joints.some((x,i)=>x!==info.joints[i]))throw Error('Unexpected G1 joint order');
  frame=info.initial;n=info.n;primed=true;
  postMessage({type:'ready',info:{...info,files,scene,buf}},[buf]);
}

function step(){
  const {events,frame:next,last,kick}=JSON.parse(tick());
  let prevCost=null,newCost=null,command=frame.u,gain=null;
  for(const [pos,owner,invocations,raw] of events){
    // The left pane only sees values available at this checkpoint.
    if(pos===13)prevCost=raw[0];
    if(pos===15)newCost=raw[0];
    if(pos===16)gain=raw[0];
    if(pos===17)command=raw[0];
    const cycleEnd=pos===18,key=JSON.stringify(invocations);
    if(!paths.has(key))paths.set(key,invocations.map(([s,n])=>({path:s.replaceAll(' → ',' › '),n})));
    const calls=paths.get(key);
    const full=calls.find(c=>c.path.endsWith(' › '+owner))?.path||owner;
    queue.push({cycle:next.i,pos,owner:full,raw,calls,kick,cycleEnd,
      frame:cycleEnd?next:frame,command,prevCost,newCost,gain,
      last:last&&cycleEnd});
  }
  frame=next;
}

async function message(r){
  if(r.type==='boot')return boot();
  if(r.type==='start'){
    queue=[];
    const kick=r.payload.kick === true ? .15 : 0;
    if(!primed||kick)frame=JSON.parse(reset(kick)).initial;
    primed=false;
  }
  const batch=[];
  let cycles=0;
  while(batch.length<r.count){
    if(!queue.length){
      if(frame.i>=n)break;
      step();
    }
    const e=queue.shift();
    batch.push(e);
    if(e.last||(r.untilCycle&&e.cycleEnd&&++cycles>=r.cyclesPerFrame))break;
  }
  postMessage({type:'batch',seq:r.seq,batch});
}

let chain=Promise.resolve();
self.onmessage=({data:r})=>{
  chain=chain.then(()=>message(r)).catch(e=>{
    postMessage({type:'error',seq:r.seq,why:String(e.message||e).slice(-420)});
  });
};
