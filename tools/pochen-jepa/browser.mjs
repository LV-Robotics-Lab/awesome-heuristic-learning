// One empty Chrome profile. Run one worker at a time in the local gallery.
// Reuse the physics template and camera, always reset to a verified start.
// A new controller instance and new random streams are created for each run.
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {readFileSync,existsSync,appendFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import assert from 'node:assert/strict';
import {groups,tasks} from '../../docs/lab/pochen-jepa/starts.js';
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

export async function checkInWorker({base,task,keys,probes,audit}){
  const [{bench,program},{trial},{diagnosis},{default:init},r]=await Promise.all([
    import(base+'pochen-jepa/environment.js'),import(base+'pochen-jepa/loop.js'),
    import(base+'pochen-jepa/status.js'),import(base+'vendor/mj42/init.js'),fetch(base+'vendor/mj42/mujoco.bin')]);
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  const work=await bench(mj,task,await program());
  const sim=work.sim,d=sim.data,m=sim.model;
  const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),
    x=>x.toString(16).padStart(2,'0')).join('');
  try{
    for(const key of keys){
      const started=performance.now();
      if(audit){
        const {random,cameraRng}=work.setup(key);
        const chunks=[m.body_mass,m.body_inertia,m.body_pos,m.body_quat,m.geom_friction,m.cam_pos,
          d.qpos,d.ctrl,d.mocap_pos,d.mocap_quat,[sim.meta.trigger,...Array.from({length:4},()=>random(-.65,.65))],
          cameraRng.lighting()];
        const a=new Float64Array(chunks.reduce((n,x)=>n+x.length,0));
        let i=0;
        for(const chunk of chunks){a.set(chunk,i);i+=chunk.length}
        const hash=await digest(a.buffer);
        postMessage({case:key,hash});
        continue;
      }
      const run=trial(work,key,{probes}),s=run.scene;
      if(s.verdict||s.steps||d.time||s.samples.length)throw Error('Unclean initialization');
      const counts={};
      let first=null,events=0,startStep=0;
      for(;!s.verdict;){
        for(const op of run.tick()){
          counts[op]=(counts[op]??0)+1;
          if(++events>750000)throw Error('Operation limit');
          if(op==='see'&&!first){
            first=await digest(run.look.frame);
            startStep=s.steps;
          }
        }
      }
      if(!s.verdict.error){
        if(counts.action!==s.steps||counts.ctrl!==s.steps||counts.step!==s.steps||
           counts.see!==s.frames.reduce((x,y)=>x+y,0)||counts.score!==1||counts.stop!==1)
          throw Error('Evaluation timing');
      }
      const info=run.info();
      const reason=diagnosis(s,(en)=>en);
      if(!!reason.length===s.verdict.success)throw Error('Diagnostic conditions differ from scene result '+key);
      postMessage({case:key,task,seed:sim.meta.seed,...s.verdict,reason,first,startStep,
        route:info.task,detected:info.detected,samples:work.eye.samples,
        ms:Math.round(performance.now()-started)});
    }
  }finally{work.dispose()}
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

async function main(){
  const {values:opts,positionals:[origin,out,...which]}=parseArgs({allowPositionals:true,
    options:{probes:{type:'boolean'},audit:{type:'string'},fresh:{type:'boolean'}}});
  if(!origin||!out)throw Error('node browser.mjs http://localhost:4306/ results.jsonl [standard, perturbed, dev or split-index cases separated by spaces]');
  const base=new URL('lab/',origin).href;
  const expected=opts.audit?JSON.parse(readFileSync(opts.audit)):null;
  const done=new Set(existsSync(out)?readFileSync(out,'utf8').trim().split('\n').filter(Boolean)
    .map(row=>JSON.parse(row).case):[]);
  const {browser,page}=await launch(origin);
  const start=Date.now();let count=0;
  try{
    console.log(browser.version(),opts.audit?'audit':opts.probes?'probes':'exchange');
    await page.goto(base+'pochen-jepa/files.json');
    await page.exposeFunction('reportRow',r=>{
      if(expected)assert.equal(r.hash,expected[r.case],r.case);
      assert(!done.has(r.case));
      appendFileSync(out,JSON.stringify(r)+'\n');
      done.add(r.case);
      count++;
      if(count<6||count%25===0||r.success===false)console.log(count,r.case,r.success,r.ms,
        ((Date.now()-start)/1000).toFixed(1));
    });
    for(const [i,task] of tasks.entries()){
      const keys=Object.entries(groups).flatMap(([name,group])=>[...group].flatMap((c,k)=>{
        const key=name+'-'+k;
        return Number(c)===i&&!done.has(key)&&(!which.length||which.includes('all')||
          which.includes(name)||which.includes(key))?[key]:[];
      }));
      const size=opts.fresh?1:opts.audit?600:100;
      for(let j=0;j<keys.length;j+=size){
        await worker(page,checkInWorker,{base,task,keys:keys.slice(j,j+size),
          probes:!!opts.probes,audit:!!expected});
      }
    }
    console.log('Checked',count,'new rows. Total',done.size);
  }finally{await browser.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
