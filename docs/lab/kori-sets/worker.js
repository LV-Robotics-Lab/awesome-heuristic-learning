import {boot} from './engine.js';
let engine;
self.onmessage=async({data:{id,task,mode,seed,seq}})=>{
  try{
    if(!engine){
      engine=await boot();
      postMessage({type:'init',text:engine.text,choices:engine.choices});
    }else postMessage({type:'result',seq,trial:await engine.run(task,id,mode,seed)});
  }catch(error){postMessage({type:'error',reason:error.message,seq})}
};
