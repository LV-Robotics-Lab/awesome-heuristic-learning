// Run the exact lab engine, including the live event generator, in a Chrome
// module worker. This loop reuses one freshly computed private reference.
// It does not substitute a stored motion, control sequence or success label.
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(process.argv[2]);
const site=new URL(process.argv[3]||'http://127.0.0.1:4304/');
if(!['localhost','127.0.0.1'].includes(site.hostname))throw Error('Serve docs on localhost');
const channel=process.env.HP_BROWSER||'chrome';
const pilot=process.argv.includes('--pilot');
const browser=await chromium.launch({
  channel,args:['--renderer-process-limit=1','--disk-cache-size=1048576','--num-raster-threads=1']
});
const worker=String.raw`
import init from '../vendor/mj42/init.js';
import {Runner} from '../runner.js';
import {setup,taskFor} from './index.js';
import {conditions,seeds} from './conditions.js';
async function execute(pilot){
  const binary=await fetch('../vendor/mj42/mujoco.bin');
  if(!binary.ok)throw Error('Missing MuJoCo');
  const wasmBinary=await new Response(binary.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary}),suite=await setup({mj});
  for(const condition of conditions)for(const trial of seeds){
    if(pilot&&!(condition==='nominal'&&trial===42||condition==='random'&&trial===43||condition==='all'&&trial===45))continue;
    const task=taskFor(suite,{condition,trial}),runner=new Runner(task);
    const visits=Array(task.lines.length).fill(0);
    while(!runner.done){
      if(!runner.next())continue;
      const line=runner.event.line;
      visits[line]++;
      // A completed interval includes five true 1 ms integrations. The
      // trailing event scores the last input but takes no physics step.
      if(line===12&&Math.abs(task.data.time-visits[12]*.001)>1e-8)throw Error('Step alignment');
      if(visits[line]===1){
        const state=runner.state(),detail=task.detail().track;
        if(line!==13&&detail.result!==null)throw Error('Early result');
        if(!state.trace.ops.at(-1).calls?.length)throw Error('Missing call on line '+line);
        if(line===6){
          const paths=state.trace.ops.at(-1).calls;
          if(!paths.some(c=>c.path.endsWith('Tracker.update › balance › yawSolve')&&c.n===2))
            throw Error('Missing nested leg solves');
        }
      }
    }
    const r=task.report();task.close();
    if(visits.some((n,i)=>n!==(i===13?1:i===11||i===12?18600:3721)))throw Error('Visit count '+visits);
    postMessage({trial:{...r,events:visits.reduce((a,b)=>a+b)}});
  }
  suite.model.delete();
  postMessage({done:true});
}
self.onmessage=({data})=>execute(data).catch(err=>postMessage({error:String(err.message),where:err.stack}));
`;
try{
  const page=await browser.newPage();
  const shell=new URL('codetrack-validation.html',site).href;
  const bundle=new URL('lab/codetrack/_validate.js',site).href;
  await page.route(shell,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="data:,">'}));
  await page.route(bundle,route=>route.fulfill({contentType:'application/javascript',body:worker}));
  page.on('console',message=>console.log(message.text()));
  await page.goto(shell);
  const trials=await page.evaluate(({bundle,pilot})=>new Promise((resolve,reject)=>{
    const w=new Worker(bundle,{type:'module'}),trials=[];
    const timer=setTimeout(()=>{w.terminate();reject(Error('Worker timeout'))},420000);
    w.onerror=e=>{clearTimeout(timer);reject(Error(e.message||'Worker failed'))};
    w.onmessage=({data:m})=>{
      if(m.trial){
        const r=m.trial;trials.push(r);
        console.log(r.condition,r.seed,r.result,r.joint_error_deg.toFixed(4),r.max_tilt_deg.toFixed(4));
        return;
      }
      clearTimeout(timer);w.terminate();
      if(m.error)reject(Error(m.error+' '+m.where));
      else if(m.done)resolve(trials);
      else reject(Error('Unexpected result'));
    };
    w.postMessage(pilot);
  }),{bundle,pilot});
  assert.equal(trials.length,pilot?3:70);
  assert(trials.every(r=>r.updates===3721&&r.steps===18600&&r.result==='complete'&&r.events===78132));
  const out={runtime:channel+' '+browser.version(),trials};
  writeFileSync(join(root,pilot?'chrome-pilot.json':'chrome.json'),JSON.stringify(out,null,2)+'\n');
  console.log(out.runtime,trials.length,'completed');
}finally{await browser.close()}
