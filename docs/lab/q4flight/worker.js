import {load} from './source.js';
import {createFlight} from './flight.js';
import {recorder} from './audit.js';

let lib,flight,tuning;
self.onmessage=async({data:q})=>{
  try{
    const extras={};
    if(q.op==='boot'){
      lib=await load((n,len)=>self.postMessage({progress:[n,len]}),true);
      flight=createFlight(lib);
      extras.sources=lib.sources;
    }
    if(q.op==='tune'||q.config?.mode?.startsWith('fit')){
      if(!tuning){
        recorder();
        const {report}=await lib.tune(); // four new test flights plus MuJoCo cross-checks
        tuning=report;
      }
      extras.tuning=tuning;
    }
    if(q.config){
      flight.reset({...q.config,trials:tuning?.trials});
      extras.geometry=flight.geometry();
    }
    if(q.op==='line')flight.line();
    if(q.op==='tick')flight.complete();
    if(q.ms!=null)flight.seek(q.ms);
    self.postMessage({id:q.id,state:flight.packet(),...extras});
  }catch(e){self.postMessage({error:String(e.message||e)})}
};
