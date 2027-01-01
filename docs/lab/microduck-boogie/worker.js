// One context per gallery tab. A generation number discards late frames
// when the reader switches seed, disables feedback or starts over.
import {engine} from './engine.js';

let lab,generation=-1;
self.onmessage=async({data})=>{
  const {op,id}=data;
  try{
    if(op==='open'){
      lab=await engine(data.meshes);
      postMessage({op:'ready'});return;
    }
    if(op==='reset'){
      generation=id;
      const initial=lab.reset(data.seed,data.mode);
      postMessage({op:'initial',id,initial});return;
    }
    if(op!=='advance'||id!==generation)return;
    const frames=[],transfer=[];
    for(let i=0;i<Math.min(36,data.count);i++){
      const {tick,done,fell,up,z,visits,poses}=lab.advance(1);
      for(const pose of poses){
        for(const field of ['xyz','rot']){
          pose[field]=Float64Array.from(pose[field]);
          transfer.push(pose[field].buffer);
        }
      }
      frames.push({tick,done,fell,up,z,visits,poses});
      if(done)break;
    }
    postMessage({op:'frames',id,frames},transfer);
  }catch(e){postMessage({op:'error',id,message:e.message||String(e)})}
};
