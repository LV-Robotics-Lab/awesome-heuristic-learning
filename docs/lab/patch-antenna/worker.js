import {engine} from './engine.js?v=antenna2';

let runner;
onmessage=async({data:{op,files,index,version,ticket}})=>{
  try{
    if(op==='init'){
      runner=await engine(files,status=>postMessage({op:'status',status}));
      postMessage({op,info:runner.info});
    }else if(op==='run'){
      postMessage({op,ticket,run:runner.run(index,version)});
    }else if(op==='score'){
      postMessage({op,ticket,index,version,metrics:runner.evaluate(index,version).slice(0,3)});
    }
  }catch(e){
    postMessage({op:'error',ticket,index,version,reason:String(e).slice(-480)});
  }
};
