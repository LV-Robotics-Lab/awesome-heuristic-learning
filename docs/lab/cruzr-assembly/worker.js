import {init} from './runtime.js';

let program;
async function message(r){
  if(r.type==='boot'){
    program=await init(r.payload,v=>postMessage({type:'check',value:v}));
    const geometry=program.w.geometry();
    postMessage({type:'ready',info:{geometry,files:program.files,count:program.count,phases:program.phases}},
      Object.values(geometry).filter(v=>ArrayBuffer.isView(v)).map(v=>v.buffer));
    return;
  }
  if(r.type==='start')program.start();
  const batch=program.next(r.count,r.untilCycle?r.cyclesPerFrame:0);
  postMessage({type:'batch',seq:r.seq,batch});
}
let chain=Promise.resolve();
self.onmessage=({data:r})=>{
  chain=chain.then(()=>message(r)).catch(e=>{
    postMessage({type:'error',seq:r.seq,why:String(e.message||e).slice(-340)});
  });
};
