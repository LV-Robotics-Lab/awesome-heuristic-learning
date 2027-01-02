import {prepare} from './load.js';
import {launch} from './compile.js';
import {scratch} from './fs.js';
let ready,running=false;

self.onmessage=async({data:{query,files,id}})=>{
  if(running)return;
  running=true;
  const progress=(key,n)=>postMessage({type:'load',key,n,id});
  try{
    if(!ready){
      ready=await prepare(progress,files);
      postMessage({type:'files',files:ready.files,sha:ready.sha,hash:ready.hash,id});
    }
    progress('run');
    const [result,trace]= (await launch(ready.module,['muse',JSON.stringify(query)],scratch())).split('\n');
    const encoder=new TextEncoder(),raw=encoder.encode(result),log=encoder.encode(trace);
    postMessage({type:'result',raw,log,id},[raw.buffer,log.buffer]);
  }catch(e){postMessage({type:'error',message:e.message,id})}
  finally{running=false}
};
