import {solver} from './kernel.js';
let ready=solver();
self.onmessage=async({data:{id,board,version}})=>{
  try{
    const engine=await ready;
    const run=engine.solve(board,version);
    for(const round of run.rounds)engine.inspect(round);
    self.postMessage({id,run});
  }catch(e){self.postMessage({id,error:e.message})}
};
