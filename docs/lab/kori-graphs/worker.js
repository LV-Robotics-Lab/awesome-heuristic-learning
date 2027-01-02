import {graph,kernel,legal,tasks} from './kernel.js';

let active=0;
const engines={};
self.onmessage=async({data:{task,id,selected,meta,bytes,seed}})=>{
  active=id;
  try{
    engines[task]??=kernel(task);
    const solve=await engines[task],g=graph(meta,bytes);
    for(const mode of [selected,...tasks[task].filter(m=>m!==selected)]){
      if(id!==active)return;
      const run=solve(g,mode,seed);
      if(!legal(g,run))throw Error('Invalid final witness');
      const buffers=[...new Set([run.solution.buffer,...run.clips.map(c=>c.records.buffer)])];
      self.postMessage({id,run},buffers);
      await new Promise(r=>setTimeout(r,0));
    }
  }catch(e){self.postMessage({id,error:String(e)})}
};
