import {boot} from './runtime.js';

let run,queue=[];
self.onmessage=async({data:{type,payload,count,seq}})=>{
  try{
    if(type==='boot'){
      const {files,trace}=await boot();
      run=trace;
      postMessage({type:'ready',info:{files}});return;
    }
    if(type==='start'){
      const result=JSON.parse(run(JSON.stringify(Array.from(payload.pixels)),payload.side));
      let cycle=0;
      queue=result.map((record,i)=>{
        if(record.pos===1)cycle++;
        const {stack,calls, ...e}=record;
        const owner=stack[0],last=i===result.length-1;
        const paths=calls?calls.map(name=>[owner,name]):[stack];
        const delay=cycle===1||cycle===4?[0,425,320,320,180,250,250,380,320,370][e.pos]:115;
        return {...e,last,cycle,delay,cycleEnd:last||result[i+1].pos===1,owner,
          calls:paths.map(path=>({path:path.join(' › '),n:1}))};
      });
    }
    postMessage({type:'batch',seq,batch:queue.splice(0,count)});
  }catch(error){postMessage({type:'error',seq,why:String(error)})}
};
