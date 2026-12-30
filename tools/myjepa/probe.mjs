// Fresh physics, image generation and trajectory comparison in a browser.
// The reference files are only read by the validation harness.
import init from '../../docs/lab/vendor/mj42/init.js';
import {create,layouts,cameraModule,download} from '../../docs/lab/myjepa/scene.js';
import {Trial,evaluate} from '../../docs/lab/myjepa/trial.js';

export async function run(cases,emit){
  const bytes=await fetch(new URL('../../docs/lab/vendor/mj42/mujoco.bin',import.meta.url));
  const wasmBinary=await new Response(bytes.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  const read=download(),camera=await cameraModule(read),groups=new Map();
  for(const {task,index} of cases){
    if(!groups.has(task))groups.set(task,await layouts(read,task));
    const world=create(mj,groups.get(task)(index-1),camera),s=new Trial(world);
    const commands=[],events=[],samples=[],digests=[];
    try{
      const onImage=(name,step,rgb)=>{
        digests.push(crypto.subtle.digest('SHA-256',rgb.slice()).then(raw=>
          Array.from(new Uint8Array(raw),v=>v.toString(16).padStart(2,'0')).join('')));
        if(index===1||name.startsWith('wrist'))samples.push({j:digests.length-1,name,step,pixels:rgb.slice()});
      };
      const onCommand=pair=>commands.push(...pair[0],...pair[1]);
      let operations=0;
      for(const {key,value} of evaluate(s,(key,value)=>({key,value}),{onImage,onCommand})){
        operations++;
        if(['votes','push','retry','reject'].includes(key))events.push([key,value]);
      }
      const cmd=new Float64Array(commands);
      await emit({task,index,seed:s.trial.seed,...s.result,events,operations,digests:await Promise.all(digests)},cmd.buffer,samples);
    }finally{world.dispose()}
  }
}
