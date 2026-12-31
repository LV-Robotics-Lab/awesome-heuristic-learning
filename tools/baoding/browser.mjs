// Run the shipped interpreter and MuJoCo engine under Chrome. Do not feed
// native outputs back into the controller or alter the submitted plan.
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [url='http://127.0.0.1:4292/',record]=process.argv.slice(2);
const client=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
const report={};
try{
  for(const [plan,loop] of [['wasm',true],['wasm',false],['published',false]]){
    const p=await client.newPage();
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(!r.ok()&&!r.url().endsWith('/favicon.ico'))console.log(r.status(),r.url())});
    await p.goto(new URL('lab/baoding/model.js',url).href);
    const id=plan+(loop?'-feedback':'-open');
    report[id]=await p.evaluate(async({plan,loop})=>{
      const {default:init}=await import('../vendor/mj42/init.js');
      const {Runner}=await import('../runner.js'),{load}=await import('./index.js');
      const r=await fetch('../vendor/mj42/mujoco.bin');
      const mj=await init({wasmBinary:await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()});
      const task=await load({mj,signal:new AbortController().signal,options:{plan,loop}});
      const runner=new Runner(task),trials=[];
      const conditions=[{},...[2,4,6,8,8.7,9.3].map(late=>({late})),...[-.5,-.1,.1,.5].map(offset=>({offset}))];
      const preflight=task.detail().baoding.preflight;
      for(const c of (plan==='wasm'?conditions:[{}])){
        runner.reset(c);
        const counts={},calls={},jumps=[];
        let i=0;
        while(!runner.done){
          if(!runner.next())continue;
          if(++i>30000)throw Error('Controller did not stop');
          const op=runner.ops.at(-1);
          counts[op.line]=(counts[op.line]||0)+1;
          let step=false;
          for(const {path,n} of op.calls??[]){
            calls[path]=(calls[path]||0)+n;
            if(path.endsWith(' › mj_step'))step=true;
          }
          if(op.line===task.lines.length-2&&!step)throw Error('No physics at step line');
          if(op.line!==task.lines.length-2&&step)throw Error('Unexpected physics');
          if(op.line===task.lines.length-2&&Math.abs((runner.count+1)*.02-task.data.time)>1e-9)
            throw Error('Clock mismatch');
          if(op.line===task.lines.length-3&&runner.count===Math.round(c.late*50)){
            if(!task.detail().baoding.missed)throw Error('Miss was not applied');
            jumps.push(runner.count);
          }
        }
        const {late,offset,result,brake,corrections,tick}=task.detail().baoding;
        const rows=x=>Object.entries(calls).filter(([key])=>key.endsWith(' › '+x)).reduce((a,[,v])=>a+v,0);
        if(rows('mj_step')!==10*tick||rows('apply_targets')!==tick-jumps.length||
           rows('FastOrbitPolicy._feedforward')!==tick||rows('Sample.read')!==(loop?tick:0))
          throw Error('Unexpected calls '+JSON.stringify({calls,tick,counts}));
        trials.push({late,offset,...result,brake,corrections,tick,calls:i,miss:jumps,visits:counts});
      }
      task.dispose();
      return {preflight,trials};
    },{plan,loop});
    assert.deepEqual(errors,[]);
    const {preflight,trials}=report[id];
    if(plan==='wasm')assert.ok(preflight.success);
    assert.ok(Math.abs(trials[0].degrees-preflight.degrees)<1e-8);
    console.log(id,trials.length,trials.filter(c=>c.retained).length,'held',trials.filter(c=>c.success).length,
      'passed',preflight.degrees.toFixed(6),trials[1]?.degrees,trials[1]?.brake);
    await p.close();
  }
  if(record)writeFileSync(record,JSON.stringify(report,null,2)+'\n');
}finally{await client.close()}
