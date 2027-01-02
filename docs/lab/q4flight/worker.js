import {createAcro,acts} from './acro.js';
import {load} from './source.js?v=acro1';
import {createFlight} from './flight.js';
import {recorder} from './audit.js';

let lib,flight,tuning,isAcro=false,test;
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
      const acro=acts.includes(q.config.mode);
      if(acro!==isAcro){
        flight.close();
        if(acro)test??=await lib.acro();
        flight=acro?createAcro(lib,test):createFlight(lib);
        isAcro=acro;
      }
      flight.reset({...q.config,trials:tuning?.trials});
      extras.geometry=flight.geometry();
    }
    if(q.op==='line')flight.line();
    if(q.op==='tick')flight.complete();
    if(q.ms!=null)flight.seek(q.ms);
    self.postMessage({id:q.id,state:flight.packet(),...extras});
  }catch(e){self.postMessage({error:String(e.message||e)})}
};
