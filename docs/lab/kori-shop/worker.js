import {solver} from './kernel.js';

const ready=solver();
self.onmessage=async ({data:{input,mode,seed,index,request}})=>{
  try {
    const engine=await ready;
    const report=input?engine.solve(input,mode,seed):null;
    const stage=engine.stage(index||(report?report.best:1));
    const parent=stage.parent?engine.stage(stage.parent):null;
    self.postMessage({stage,parent,report,request});
  }catch(error){
    self.postMessage({error:error.message,request});
  }
};
