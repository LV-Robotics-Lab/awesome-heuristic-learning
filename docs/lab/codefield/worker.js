import {decode} from './decode.js';
import {mesh} from './mesh.js';

// Exactly one worker per active field. Switching budgets cancels this worker.
self.onmessage=({data:{id,raw}})=>{
  try{
    const m=decode(raw,id,p=>postMessage({phase:'decode',p}));
    const geometry=mesh(m,(p,v,f)=>postMessage({phase:'surface',p,v,f}));
    postMessage({phase:'ready',m,...geometry},
      [geometry.positions.buffer,geometry.colour.buffer,geometry.faces.buffer]);
  }catch(e){postMessage({phase:'error',reason:String(e)})}
};
