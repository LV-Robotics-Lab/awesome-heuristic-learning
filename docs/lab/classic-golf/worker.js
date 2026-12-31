import {open} from './runtime.js';

let runtime;
self.onmessage=async({data:{id,command}})=>{
  try{
    runtime??=open(stage=>postMessage({stage,id}),new URL(location.href).searchParams.get('golfPy')==='312');
    const run=await runtime;
    postMessage({id,reply:run(command)});
  }catch(e){postMessage({id,error:String(e?.message??e)})}
};
