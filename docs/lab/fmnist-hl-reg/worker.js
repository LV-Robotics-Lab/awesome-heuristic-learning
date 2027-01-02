import {verified} from '../upstream.js';
import {unpack,batch,traced,locations} from './engine.js';

const files={
  'images.bin':'4b9d5a797fee25f596de3c89f3007e260803a60ba26c708c3388cf31f53638be',
  'r4.bin':'75ac6023a7e83f280589d9cdd8de05240a59376fb536d6dc9e785aee1e52c365',
  'r5.bin':'eb406d5be1f40ff0ef291e544a8e73b4ce769389eab926811b60076b1fc56ca6'
};
async function get(name){
  const r=await fetch(name);
  if(!r.ok)throw Error(name+' '+r.status);
  return verified(await r.arrayBuffer(),files[name]);
}
let images,models,run,round;
self.onmessage=async({data:{type,seq,count,payload}})=>{
  try{
    if(type==='boot'){
      const [pixels,m4,m5,code]=await Promise.all([get('images.bin'),get('r4.bin'),get('r5.bin'),fetch('engine.js').then(r=>r.text())]);
      images=new Uint8Array(pixels);
      models={4:unpack(m4),5:unpack(m5)};
      postMessage({type:'ready',info:{images,code,models}});
      return;
    }
    if(type==='start'){
      const {i,offset}=payload;
      round=payload.round;
      run=traced(batch(images,i,offset),round,models[round]);
    }
    const records=[];
    for(let i=0;i<count;i++){
      const e=run.next().value;
      e.delay=e.dx||e.dy?e.pos===12?220:145:e.pos===6||e.pos===9?800:370;
      e.step=e.pos;e.pos=locations[e.step-1];
      records.push(e);
      if(e.last)break;
    }
    postMessage({seq,type:'batch',batch:records});
  }catch(e){postMessage({seq,type:'error',why:e.message})}
};
