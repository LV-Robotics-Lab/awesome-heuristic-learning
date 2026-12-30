// Run this harness in a separate worker. Each instrumented Python action is
// checked against a second, uninstrumented controller on the same observation.
import init from '../../docs/lab/vendor/mj42/init.js';
import {Runner} from '../../docs/lab/runner.js';
import {load} from '../../docs/lab/adroit/index.js';
import {tasks} from '../../docs/lab/adroit/settings.js';

self.onmessage=async ({data:{task,quick,pulse=false}})=>{
  try{
    const data=await fetch(new URL('../../docs/lab/vendor/mj42/mujoco.bin',import.meta.url));
    const wasmBinary=await new Response(data.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const mj=await init({wasmBinary});
    const {versions,layout}=tasks[task];
    const available=Object.keys(versions).filter(v=>pulse===(v==='pulse'));
    const machine=await load({mj,compare:true,options:{task,layout,revision:available[0]}});
    const runner=new Runner(machine);
    // The live renderer uses a second MjData. Exercise heap growth and the
    // independent position pass, without advancing the controller data twice.
    const render=new mj.MjData(machine.model);
    for(const revision of available){
      const layouts=quick?[layout]:Array.from({length:64},(_,i)=>i+1);
      for(const index of layouts){
        runner.reset({layout:index,revision});
        let fingers=0,physics=0,gates=0;
        const visited=new Set();
        while(!runner.done){
          const old=runner.sequence,before=runner.ops.length;
          runner.step();
          if(runner.done)break;
          const op=runner.ops.at(-1);
          if(op.line<0||!op.value||!op.owner)throw Error('Missing operation output');
          if(!op.owner.startsWith('tick'))throw Error('Invalid operation owner');
          if(old===runner.sequence&&before===runner.ops.length)throw Error('Lost step');
          if(/NaN|Infinity/.test(op.value))throw Error('Invalid operation output');
          visited.add(op.line);
          if(render.time!==machine.data.time){
            render.qpos.set(machine.data.qpos);
            render.time=machine.data.time;
            mj.mj_fwdPosition(machine.model,render);
          }
          for(const c of op.calls||[]){
            if(c.path.endsWith(' › math.tanh'))gates+=c.n;
            if(c.path.endsWith(' › finger'))fingers+=c.n;
            if(c.path.endsWith(' › mj_step'))physics+=c.n;
          }
        }
        const result=machine.result();
        if(physics!==1000||(pulse?gates!==1000:fingers<200))throw Error('Incomplete call history '+physics+' / '+fingers);
        postMessage({...result,physics,fingers,...(pulse?{gates}:{}),visited:Array.from(visited)});
      }
    }
    render.delete();machine.dispose();
    postMessage({done:true});
  }catch(error){postMessage({error:String(error),stack:error.stack})}
};
