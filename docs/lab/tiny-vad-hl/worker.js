import {init} from './engine.js';
let task,session=0;
self.onmessage=async({data:{type,seq,pcm}})=>{
  try{
    if(type==='boot'){
      task=await init();
      postMessage({type:'ready',text:task.text});
      return;
    }
    session=seq;
    if(!pcm?.byteLength||pcm.byteLength>384000||pcm.byteLength%960)throw Error('Frame size');
    task.reset();
    for(let i=0;i<pcm.byteLength&&session===seq;i+=16*960){
      const frames=task.chunk(pcm.subarray(i,i+16*960));
      postMessage({type:'frames',seq,frames});
      if(i+16*960<pcm.byteLength)await new Promise(resolve=>setTimeout(resolve));
    }
  }catch(e){postMessage({type:'error',seq,why:String(e.message||e).slice(-320)})}
};
