import {open} from './runtime.js';

let connection,queue=Promise.resolve();
self.onmessage=({data:{id,command}})=>{
  // A probe may need to compile its own model. Never interleave it with a scored step.
  queue=queue.then(async ()=>{
    try{
      connection??=open(stage=>postMessage({id,stage}));
      const request=await connection;
      postMessage({id,reply:await request(command)});
    }catch(e){postMessage({id,error:String(e?.message??e)})}
  });
};
