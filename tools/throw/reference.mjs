// Run the upstream TypeScript release without trace points, using the same binary.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [modulePath,recordPath,base='http://127.0.0.1:4291/']=process.argv.slice(2);
const src=readFileSync(modulePath,'utf8');
const rows=readFileSync(recordPath,'utf8').trim().split('\n').map(s=>JSON.parse(s));
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage();
  await page.goto(new URL('lab/throw/learn.txt',base).href);
  await page.evaluate(async src=>{
    const url=new URL('../vendor/mj42/init.js',location).href;
    const blob=URL.createObjectURL(new Blob([src.replace('from "@mujoco/mujoco"','from "'+url+'"')],
      {type:'text/javascript'}));
    const {Episode,Plant,Run,practicePolicy,waitAfterTrigger,tossPolicy,learnThrow,parsePolicy}=await import(blob);
    URL.revokeObjectURL(blob);
    const {default:init}=await import(url);
    const r=await fetch('../vendor/mj42/mujoco.bin');
    const mj=await init({wasmBinary:await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()});
    const sim=new Episode(new Plant(mj,await (await fetch('panda.xml')).text()));
    const starts=await (await fetch('starts.json')).json(),original=practicePolicy(),log=[];
    new Run(sim,{scenario:starts.practice,policy:original}).finish(log);
    const {fit,policy}=learnThrow(original,log);
    const programs={before:original,wait:waitAfterTrigger(original),after:policy,learn:policy,hand:tossPolicy(original.steps)};
    window.reference=({task,layout,revision})=>{
      const scenario=task==='practice'?starts.practice:starts[task][layout-1];
      const chosen=programs[revision];
      const active=task==='pair'?parsePolicy({...chosen,steps:[
        {ball:'orange',cup:'blue'},{ball:'red',cup:'white',motion:'toss'}
      ]}):chosen;
      const run=new Run(sim,{scenario,policy:active}),frames=[];
      const {success,reason}=run.finish(frames);
      const events=frames.flatMap(f=>f.events).filter(e=>e.step===active.steps.length-1);
      const by=type=>events.find(e=>e.type===type);
      const tick=e=>e?Math.round(e.t*100):null;
      return {task,layout,revision,success,reason,end:tick(run.frame),
        swing:tick(by('swing')),open:tick(by('release')),rimMm:by('rim')?by('rim').value*1e3:null,
        ...(revision==='learn'?{fit}:{})};
    };
    window.finishReference=()=>sim.dispose();
  },src);
  let n=0;
  for(const {prior,validation,...expected} of rows){
    const observed=await page.evaluate(o=>window.reference(o),expected);
    assert.deepEqual(observed,expected);
    if(++n%100===0)console.error(n);
  }
  await page.evaluate(()=>window.finishReference());
  console.log(n,'exact outcomes, timing and offsets in Chrome with the original control loop');
}finally{await browser.close()}
