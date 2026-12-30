// Validation worker. There is no trajectory or recorded action input.
// The comparison program receives only the same three RGB arrays and word.
import init from '../../docs/lab/vendor/mj42/init.js';
import {bind} from '../../docs/lab/jepa3d/index.js';
import {controller} from '../../docs/lab/jepa3d/controller.js';
import {Runner} from '../../docs/lab/runner.js';

async function runtime(){
  const stream=await fetch(new URL('../../docs/lab/vendor/mj42/mujoco.bin',import.meta.url));
  const wasmBinary=await new Response(stream.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  return await controller(mj,new AbortController().signal);
}

function run(code,seed){
  const task=bind(code,seed,(en,zh)=>en,true);
  const runner=new Runner(task);
  const initial=Array.from(task.model.qpos0.slice(16));
  const settled=Array.from(task.data.qpos);
  const pixels=task.detail().color3d.pixels;
  if(pixels.length!==254976)throw Error('Expected three unpadded RGB arrays');
  const calls=new Map(),seen=new Set();
  // Count the observed active-force trace rows, including the last pulse.
  // The environment also calls _apply_perturb_force on inactive substeps.
  const active=[],forceLine=task.lines.indexOf('env._apply_perturb_force()');
  let n=0,first;
  while(!runner.done){
    while(runner.next()){
      const id=runner.event.line;
      if(id<0||id>=task.lines.length||/NaN|Infinity|undefined/.test(runner.event.value))
        throw Error('Invalid step '+JSON.stringify(runner.event));
      if(id===forceLine)active.push(runner.count+1);
      seen.add(id);n++;
      for(const call of runner.ops.at(-1).calls??[]){
        calls.set(call.path,(calls.get(call.path)||0)+call.n);
      }
    }
    if(!first)first=Array.from(task.data.ctrl);
    if(runner.count>750)throw Error('Episode horizon');
  }
  const steps=runner.count,result=task.result();
  const count=key=>calls.get('tick › '+key)||0;
  const measured={
    steps,ops:n,forceCycles:active.length,forceCalls:count('step › env._apply_perturb_force'),
    commands:count('M.act'),solves:count('step › mj_step'),
    judges:count('step › env.check_success'),reads:count('step › env._build_obs › Renderer.render'),
    ik:count('M.act › ik'),detect:count('M.act › det'),rectangles:count('M.act › det › cv2.minAreaRect')
  };
  const pulses=result.events.flatMap(([step])=>Array.from({length:24},(_,j)=>step+j));
  if(pulses.length!==active.length||active.some((v,i)=>v!==pulses[i]))
    throw Error('Unexpected active-force windows '+JSON.stringify(active));
  if(result.count!==steps||measured.solves!==16*steps||measured.commands!==steps||
     measured.reads!==3*steps||measured.judges!==steps||measured.ik!==2*steps||
     Math.abs((task.data.time-.06)-.032*steps)>1e-9)
    throw Error('Trace counters '+JSON.stringify(measured));
  runner.reset(seed);
  if(task.time()!=='0.000 s')throw Error('Reset clock');
  const check=task.detail().color3d.pixels;
  if(check.length!==pixels.length||!check.every((v,i)=>v===pixels[i]))throw Error('Reset RGB mismatch');
  runner.step();
  if(task.time()!=='0.000 s'||runner.ops.length!==1)throw Error('A policy step moved the model');
  while(runner.next()){}
  if(![...task.data.ctrl].every((v,i)=>v===first[i]))throw Error('Reset command');
  return {seed,...measured,ok:result.ok,slots:result.slots.map(Number).join(''),events:result.events,
    initial,settled,first,seen:[...seen].sort((a,b)=>a-b),paths:[...calls.keys()].sort()};
}

self.onmessage=async({data:{seeds}})=>{
  let code;
  try{
    code=await runtime();
    for(const seed of seeds)self.postMessage(run(code,seed));
    self.postMessage({done:true});
  }catch(e){self.postMessage({error:e.stack||String(e)})}
  finally{code?.dispose?.()}
};
