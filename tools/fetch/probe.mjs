import init from '../../docs/lab/vendor/mj42/init.js';
import {Runner} from '../../docs/lab/runner.js';
import {load} from '../../docs/lab/fetch/index.js';
import {paired} from '../../docs/lab/fetch/paired.js';
import {tasks} from '../../docs/lab/fetch/settings.js';

self.onmessage=async({data:{task,quick,local,single}})=>{
  try{
    const data=await fetch(new URL('../../docs/lab/vendor/mj42/mujoco.bin',import.meta.url));
    const wasmBinary=await new Response(data.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const mj=await init({wasmBinary});
    const cfg=tasks[task];
    const machine=await load({mj,compare:true,options:{task,local,layout:cfg.layout,revision:single?'single':cfg.preferred}});
    const render=new mj.MjData(machine.model);
    const runner=new Runner(machine);
    const seen=new Set(),paths=new Set();
    for(const revision of single?['single']:Object.keys(cfg.versions)){
      const layouts=quick?[cfg.layout]:single?paired:Array.from({length:cfg.count},(_,i)=>i+1);
      for(const layout of layouts){
        runner.reset({layout,revision});
        let physics=0,decisions=0,steps=0,moves=0,targets=0,measurements=0,subcalls=0;
        const via='tick › Controller.__call__';
        while(!runner.done){
          runner.step();
          if(runner.done)break;
          const op=runner.ops.at(-1);
          if(!op.owner||!op.value||op.line<0||/NaN|Infinity/.test(op.value))throw Error('Bad observation '+JSON.stringify(op));
          if(op.owner.includes(' › goto'))moves++;
          seen.add(op.line);
          for(const c of op.calls||[]){
            paths.add(c.path);
            if(c.path===via)decisions+=c.n;
            if(c.path===via+' › '+task)subcalls+=c.n;
            if(c.path.endsWith(' › mj_step'))physics+=c.n;
            if(c.path.endsWith(' › mj_jacSite'))measurements+=c.n;
            if(c.path.endsWith(' › goto'))targets+=c.n;
            if(c.path.endsWith(' › step'))steps+=c.n;
          }
          if(render.time!==machine.data.time){
            render.qpos.set(machine.data.qpos);
            render.time=machine.data.time;
            mj.mj_fwdPosition(machine.model,render);
          }
        }
        if(physics!==1000||decisions!==50||subcalls!==50||measurements!==100||moves!==targets*2)
          throw Error('Control calls mismatch '+JSON.stringify({physics,decisions,subcalls,measurements,moves,targets,paths:[...paths]}));
        postMessage({...machine.result(),physics,decisions,stepsCalled:steps,gotoCalls:targets});
      }
    }
    const missing=machine.lines.filter((_,i)=>!seen.has(i));
    render.delete();machine.dispose();
    postMessage({done:true,paths:[...paths],missing});
  }catch(error){postMessage({error:String(error),stack:error.stack})}
};
