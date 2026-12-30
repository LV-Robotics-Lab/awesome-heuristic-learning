// The worker has the images and the verified programs. Labels stay in
// the viewer so no inference, including a retry, ever has access to them.
import {infer} from './engine.js?v=readout';

self.onmessage=({data:{programs,images}})=>{
  if(images.length!==784*10000)throw Error('Unexpected image count');
  const all=programs.map(()=>new Uint8Array(10000));
  for(let i=0;i<10000;i++){
    const pixels=images.subarray(i*784,(i+1)*784);
    for(const [j,program] of programs.entries()){
      const state={};
      for(const _ of infer(state,program,pixels)){ /* run through the last line */ }
      const digit=state.prediction;
      if(!Number.isInteger(digit)||digit<0||digit>9)throw Error('Missing prediction');
      all[j][i]=digit;
    }
    if((i+1)%100===0)postMessage({completed:i+1});
  }
  postMessage({all},all.map(v=>v.buffer));
};
