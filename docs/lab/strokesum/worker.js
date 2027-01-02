import {run,setup,code,positions} from './engine.mjs';
import {verified} from '../upstream.js';

let config,images,lines,stream;
async function boot(){
  const [src,data]=await Promise.all(['engine.mjs','images.bin'].map(file=>fetch(new URL(file,import.meta.url))));
  if(!src.ok||!data.ok)throw Error('StrokeSum assets unavailable');
  const source=await src.text();
  lines=positions(source);
  images=new Uint8Array(await verified(await data.arrayBuffer(),'d1b19c29ce91239e95ebf936d426ae0b4066fc309a4229bc1408c86f138209c3'));
  config=setup();
  postMessage({type:'ready',info:{source,images,lines,code}});
}
self.onmessage=async({data:{type,payload,seq,count}})=>{
  try{
    if(type==='boot')return await boot();
    if(type==='start')stream=run(images.subarray(payload.i*784,(payload.i+1)*784),config);
    const batch=[];
    for(let j=0;j<count;j++){
      const e=stream.next().value;
      e.pos=lines[e.tag];
      e.delay=e.sketches?210:560;
      batch.push(e);
      if(e.last)break;
    }
    postMessage({type:'batch',seq,batch});
  }catch(error){postMessage({type:'error',seq,why:error.message})}
};
