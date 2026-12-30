// From repository root with tools/preview.mjs serving docs/.
// HP_BROWSER=chrome node tools/throw/batch.mjs http://127.0.0.1:4291/ all > browser.jsonl
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base='http://127.0.0.1:4291/',extent='sample']=process.argv.slice(2);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const p=await browser.newPage();
  p.on('pageerror',e=>console.error(e.message));
  await p.goto(new URL('lab/throw/learn.txt',base).href);
  const {conditions,suites}=await p.evaluate(async()=>{
    const [{default:init},{session,resources},{Runner},settings]=await Promise.all(
      ['../vendor/mj42/init.js','./index.js','../runner.js','./settings.js'].map(path=>import(path)));
    const r=await fetch('../vendor/mj42/mujoco.bin');
    if(!r.ok)throw Error(r.status);
    const mj=await init({wasmBinary:await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()});
    const lab=session(mj,await resources());
    window.replay=({opts,inspect})=>{
      const task=lab.create(opts),run=new Runner(task);
      while(!run.done){
        if(inspect){
          if(run.next()){
            task.detail();
            task.readout();
          }
        }else run.step();
        if(run.count>4000)throw Error('Missing episode termination');
      }
      const {frame,events,fit,prior,validation,spec}=task.result();
      const by=name=>events.find(e=>e.type===name&&e.step===spec.policy.steps.length-1);
      const tick=e=>e?Math.round(e.t*100):null;
      const out={...opts,success:frame.result.success,reason:frame.result.reason,end:tick(frame),
        swing:tick(by('swing')),open:tick(by('release')),rimMm:by('rim')?by('rim').value*1e3:null};
      if(fit)Object.assign(out,{prior,fit,validation:validation.pairs.map(p=>[p.before.success,p.after.success])});
      return out;
    };
    window.closeLab=lab.dispose;
    return {conditions:settings.conditions,suites:settings.suites};
  });
  let total=0;
  for(const [task,count] of Object.entries(suites)){
    for(let layout=1;layout<=count;layout++){
      if(extent!=='all'&&![1,12].includes(layout))continue;
      for(const revision of task==='practice'?['learn',...conditions]:conditions){
        const opts={task,layout,revision};
        const row=await p.evaluate(o=>window.replay(o),{opts});
        if(task==='practice'||layout===12){
          const stepped=await p.evaluate(o=>window.replay(o),{opts,inspect:true});
          assert.deepEqual(stepped,row);
        }
        console.log(JSON.stringify(row));
        if(++total%50===0)console.error(total,task,layout);
      }
    }
  }
  await p.evaluate(()=>window.closeLab());
}finally{await browser.close()}
