import {runtime} from '../jepa2265/source.js';
import {boot} from './engine.js';

let current,engine;
async function handle({type,seq,payload,count}){
  if(type==='boot'){
    engine=await boot(await runtime([]));
    postMessage({type:'ready',info:engine.files});
    return;
  }
  if(type==='start'){
    current=seq;
    engine.start(payload.wiring);
  }
  if(seq!==current)return;
  const batch=[];
  for(let i=0;i<count;i++){
    const e=engine.step();
    batch.push(e);
    if(e.last)break;
  }
  postMessage({type:'batch',seq,batch});
}
let chain=Promise.resolve();
self.onmessage=({data})=>{
  chain=chain.then(()=>handle(data)).catch(e=>postMessage({type:'error',seq:data.seq,why:String(e.message||e).slice(-500)}));
};
