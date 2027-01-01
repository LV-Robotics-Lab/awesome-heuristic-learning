// One local worker and a fresh, empty Chrome profile. No network dependencies.
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {readFileSync,existsSync,appendFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
let chromium;
try{({chromium}=require('playwright'))}catch{({chromium}=require('playwright-core'))}

export async function launch(base){
  const root=new URL(base);
  if(!['localhost','127.0.0.1','[::1]'].includes(root.hostname))throw Error('Use a local preview');
  const browser=await chromium.launch({channel:'chrome',headless:true,args:[
    '--enable-unsafe-swiftshader','--disable-background-networking',
    '--num-raster-threads=1','--renderer-process-limit=1']});
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    return url.origin===root.origin?route.continue():route.abort();
  });
  const page=await context.newPage();
  page.on('pageerror',e=>console.error(e.message));
  return {browser,page,context};
}
export async function worker(page,fn,args){
  const body='('+fn.toString()+')('+JSON.stringify(args)+').then(()=>postMessage({done:true}),'
    +'err=>postMessage({error:err.message,stack:err.stack}))';
  return page.evaluate(async body=>{
    await new Promise((resolve,reject)=>{
      const u=URL.createObjectURL(new Blob([body],{type:'text/javascript'}));
      const w=new Worker(u,{type:'module'});
      function finish(){w.terminate();URL.revokeObjectURL(u)}
      w.onerror=e=>{finish();reject(Error(e.message))};
      let q=Promise.resolve();
      w.onmessage=({data:r})=>{
        if(r.error){finish();reject(Error(r.error+'\n'+r.stack));return}
        if(r.done){finish();q.then(resolve,reject);return}
        q=q.then(()=>window.reportRow(r));
      };
    });
  },body);
}

export async function evaluate({base,keys,sight,swap,quiet,log}){
  const [{default:init},reply,{Trial},{engine},{agent},{input,scene}]=await Promise.all([
    import(base+'vendor/mj42/init.js'),fetch(base+'vendor/mj42/mujoco.bin'),
    import(base+'copula/trial.js'),import(base+'hlr6/runtime.js'),
    import(base+'hlr6/session.js'),import(base+'hlr6/trials.js')
  ]);
  const wasmBinary=await new Response(reply.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary}),run=await engine(mj,null,input(keys[0]).revision);
  if(quiet)run.py.runPython('load(False)');
  const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),
       x=>x.toString(16).padStart(2,'0')).join('');
  const ui={keys:{push:269,write:270,physics:271,contact:272,hold:273,judge:274},verdict:r=>r.passed?'OK':'Miss'};
  try{
    for(const key of keys){
      if(log)log={};
      const start=performance.now();
      const info=input(key),shifted=swap?!info.extra:info.extra;
      const config=scene(run,{...info,sight,shifted});
      const targets=new Float64Array((5000+3600*config.goals.length)*14),labels=[],trace=[];
      config.agent=(spec,keys,m,d)=>agent(run,spec,m,d,{
        probe(line,path,values){
          if(!log)return;
          if(log[line]?.length>=6)return;
          (log[line]??=[]).push([path,values]);
        },
        command(u,phase,item){
          targets.set(u,14*labels.length);
          labels.push(phase+item+'\n');
        },
        camera({tick,view,rgb}){
          trace.push(digest(rgb).then(sha256=>({tick,view,sha256})));
        }
      });
      const trial=new Trial(mj,config,ui);
      try{
        const q=Array.from(trial.data.qpos),initial=await digest(trial.data.qpos);
        const policy=trial.agent;
        const events={};
        if(trial.step||trial.result||trial.data.time||policy.steps)throw Error('R6 · Initial state');
        while(!trial.result){
          for(const item of trial.tick()){
            const n=item.line+1;
            events[n]=(events[n]||0)+1;
          }
        }
        if(labels.length!==trial.step||labels.length!==policy.steps||policy.images.length!==trace.length)
          throw Error('Mismatched step counts '+key);
        const command_sha256=await digest(targets.subarray(0,14*labels.length));
        const phase_sha256=await digest(new TextEncoder().encode(labels.join('')));
        const row={case:key,revision:run.revision,task:config.name,seed:config.seed,extra:shifted,sight,
          result:trial.result,steps:trial.step,trace:await Promise.all(trace),
          initial,q,goals:config.goals,command_sha256,phase_sha256,batches:policy.batches,synthetic:policy.local,predicted:policy.predicted,
          corrected:policy.corrections,approaches:policy.replans,
          ...(info.dev&&{checks:policy.comparisons,regrasp:policy.regrasp}),
          samples:run.camera.samples,versions:run.versions,probe:!quiet,flipped:swap,
          ms:Math.round(performance.now()-start)};
        if(log)row.log={log,events};
        postMessage(row);
      }finally{trial.destroy()}
    }
  }finally{run.dispose()}
}

async function main(){
  const {values,positionals:[url,out,...which]}=parseArgs({allowPositionals:true,options:{
    all:{type:'boolean'},pilot:{type:'boolean'},'max-new':{type:'string'},batch:{type:'string'},quiet:{type:'boolean'},log:{type:'boolean'},fresh:{type:'boolean'},skip:{type:'string'},stale:{type:'boolean'},swap:{type:'boolean'},witness:{type:'boolean'}}});
  if(!url||!out)throw Error('node browser.mjs http://localhost:4306/ results.jsonl [1-672 ...]');
  const base=new URL('lab/',url).href,sight=values.stale?'stale':values.skip?'skip-'+values.skip:'live',swap=!!values.swap;
  if(!/^(?:live|stale|skip-[2-5])$/.test(sight))throw Error("Expected --skip 2, 3, 4 or 5");
  const sample=JSON.parse(readFileSync(new URL('sample.json',import.meta.url)));
  const development=values.all?Array.from({length:216},(_,i)=>i):[0,1,2,3,41,205];
  const selected=values.pilot?['b','p'].flatMap(g=>development.map(n=>g+'-'+n)):values.all?Array.from({length:7000},(_,k)=>`${1+(k/1000|0)}-${k%1000}`):which.length?which:values.witness?sample.witness:sample.keys;
  const done=new Set();
  if(existsSync(out))for(const line of readFileSync(out,'utf8').trim().split('\n').filter(Boolean)){
    const r=JSON.parse(line);
    if(done.has(r.case)||r.probe===!!values.quiet||r.flipped!==swap||r.sight!==sight)
      throw Error('Incompatible previous record · '+r.case);
    done.add(r.case);
  }
  const {browser,page}=await launch(url);
  const started=performance.now(),size=values.fresh?1:+(values.batch||20);
  if(!Number.isInteger(size)||size<1)throw Error('Expected positive --batch');
  try{
    console.log(browser.version(),sight,swap);
    await page.goto(base+'hlr6/manifest.js');
    await page.exposeFunction('reportRow',row=>{
      assert(!done.has(row.case));
      assert.equal(row.sight,sight);
      if(!done.size)console.log(row.versions);
      appendFileSync(out,JSON.stringify({...row,chrome:browser.version()})+'\n');
      done.add(row.case);
      console.log(done.size,row.case,row.steps,row.result.passed,row.result.reason||'-',row.ms,
        Math.round((performance.now()-started)/1000));
    });
    const todo=selected.filter(k=>!done.has(k)).slice(0,values["max-new"]?+values["max-new"]:Infinity);
    for(const beta of [true,false]){
      const group=todo.filter(k=>k.startsWith('b-')===beta);
      for(let k=0;k<group.length;k+=size)await worker(page,evaluate,{
        base,keys:group.slice(k,k+size),sight,swap,quiet:!!values.quiet,log:!!values.log});
    }
  }finally{await browser.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
