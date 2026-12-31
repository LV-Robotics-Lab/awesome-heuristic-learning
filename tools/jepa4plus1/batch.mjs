// Advance Runner to each real operation without graphics or an action replay.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {appendFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright');
const [out,mode='sample',base='http://127.0.0.1:47317/']=process.argv.slice(2);
assert(out&&['sample','all','audit'].includes(mode));
const dir=resolve(out),log=join(dir,'browser.jsonl');
mkdirSync(dir,{recursive:true});
const seen=new Set(),previous=new Map();
const id=r=>[r.version,r.plan,r.task,r.layout].join('-');
if(existsSync(log))for(const line of readFileSync(log,'utf8').trim().split('\n').filter(Boolean)){
 const row=JSON.parse(line),k=id(row);assert(!previous.has(k));previous.set(k,row);
 if(mode!=='audit')seen.add(k);
}
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--disable-gpu','--disable-software-rasterizer',
  '--renderer-process-limit=1','--num-raster-threads=1','--disable-background-networking',
  '--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const start=Date.now();
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 page.on('pageerror',e=>console.error(e.message));
 const url=new URL('runner-check.html',base).href;
 await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><title>JEPA 4+1 verification</title>'}));
 await page.goto(url);
 const info=await page.evaluate(async()=>{
  const [{default:init},{verified},lib,{Runner}]=await Promise.all([
    import('./lab/vendor/mj42/init.js'),import('./lab/upstream.js'),import('./lab/jepa4plus1/index.js'),
    import('./lab/runner.js')]);
  const r=await fetch('./lab/vendor/mj42/mujoco.bin');
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  await verified(wasmBinary,'669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a');
  const mj=await init({wasmBinary}),en=(e,c)=>e;
  const v1=await lib.controller('v1'),v2=await lib.controller('v2');
  globalThis.trial=async(input)=>{
   const {version,plan,task,layout,capture}=input;
   const scene=await lib.workcell({revision:version,draw:plan,task,layout});
   const policy=version==='v1'?v1:v2;
   const sim=lib.simulation(mj,en,scene,policy,null);
   const run=new Runner(sim),d=sim.data,n=scene.goals.length;
   const stride=d.qpos.length+d.qvel.length+12*n+14;
   const tape=capture?new Float64Array(stride*(5000+3600*n)):null;
   const write=sim.lines.indexOf('d.ctrl[:] = out'),physics=sim.lines.indexOf('mj_step(m, d)');
   const raw=sim.raw.split('\n'),counts=sim.lines.map(()=>0),entries=capture?new Set():null;
   // Capture only the live objects. Contact flags may change in measure(),
   // and a push updates xfrc_applied on its own line.
   const fields=['qpos','qvel','xpos','xmat','ctrl'];
   const last=capture?fields.map(key=>d[key].slice()):null,transitions=[];
   function checkState(line){
     for(let q=0;q<fields.length;q++){
       const key=fields[q],state=d[key],prior=last[q];
       if(line===(key==='ctrl'?write:physics)){prior.set(state);continue}
       for(let j=0;j<state.length;j++)if(state[j]!==prior[j])
         throw Error(key+' changed on '+sim.lines[line]);
     }
   }
   let ops=0,step=0,k=0,activeSpan=0,during=0;
   try{
    while(!run.done){
     if(!run.next())continue;
     const line=run.event.line;
     ops++;counts[line]++;
     if(line===physics)step++;
     if(capture){
      checkState(line);
      const state=sim.detail(),snapshot=state.pzm;
      if(state.piperStep!==step||Math.abs(d.time-step*.002)>1e-8)throw Error('Physics advanced away from its trace operation');
      if(state.score&&line!==sim.lines.length-1)throw Error('Verdict appeared too early');
      if(snapshot.at){
       const row=raw[snapshot.at.line-1]?.trim();
       if(!row||row.startsWith('#'))throw Error('No executable line at '+snapshot.at.line);
       activeSpan++;
      }
      for(const call of run.ops.at(-1).calls||[])entries.add(call.path);
      if(line===write){
       const prev=transitions.at(-1);
       if(!prev||prev[1]!==state.phase||prev[2]!==state.item)
         transitions.push([step,state.phase,state.item]);
       for(const field of [d.qpos,d.qvel,d.xpos.subarray(57,57+3*n),d.xmat.subarray(171,171+9*n),d.ctrl]){
        tape.set(field,k);k+=field.length;
       }
      }
      if(sim.checkpoint()&&during===0)during=state.piperStep+1;
     }
    }
    const final=sim.detail();
    if(!final.score||!step||counts[write]!==step||Math.abs(step*.002-final.score.seconds)>1e-8)
      throw Error('Missing terminal result or inconsistent physics clock');
    if(capture&&(!during||!activeSpan||k!==step*stride))throw Error('Missing checkpoint or incomplete tape');
    const row={version,plan,task,layout,step,ops,actual:final.score,checkpoint:final.pzm.decision};
    if(capture){
     const bytes=new Blob([tape.subarray(0,k)]).stream().pipeThrough(new CompressionStream('gzip'));
     row.tape=new Uint8Array(await new Response(bytes).arrayBuffer()).toBase64();
     row.detail={activeSpan,during,transitions,counts,labels:sim.lines,entries:Array.from(entries)};
    }
    return row;
   }finally{sim.destroy()}
  };
  return {...v1.versions,mujoco:mj.mj_versionString(),sizes:[v1.raw.length,v2.raw.length]};
 });
 const profile={chrome:browser.version(),...info};
 writeFileSync(join(dir,'platform.json'),JSON.stringify(profile,null,2)+'\n');
 console.log(profile);
 const jobs=[];
 function add(version,plan,task,layout,capture){
   const row={version,plan,task,layout,capture};
   if(!seen.has(id(row))){seen.add(id(row));jobs.push(row)}
 }
 for(const version of ['v1','v2']){
  add(version,'v1','cube',57,true);
  for(const task of ['cube','jepa','disturb','marker','pods'])add(version,version,task,1,true);
  add(version,version,'disturb',version==='v1'?5:3,true);
 }
 if(mode==='all')for(const version of ['v1','v2'])for(const task of ['cube','jepa','disturb','marker','pods'])
  for(let layout=1;layout<=100;layout++)add(version,version,task,layout,false);
 let n=seen.size-jobs.length;
 for(const input of jobs){
  const {tape,detail,...row}=await page.evaluate(input=>trial(input),input);n++;
  if(tape){
   const path=join(dir,id(row)+'.bin.gz'),bytes=Buffer.from(tape,'base64');
   if(mode==='audit'){
    assert.deepEqual(row,previous.get(id(row)));
    assert(bytes.equals(readFileSync(path)),'Command tape changed on '+id(row));
   }else writeFileSync(path,bytes);
   writeFileSync(join(dir,id(row)+'.json'),JSON.stringify(detail,null,2));
  }
  if(mode!=='audit')appendFileSync(log,JSON.stringify(row)+'\n');
  if(n%25===0||n<=14||!row.actual.passed||n===seen.size)
    console.log(n,id(row),row.actual.passed,row.step,Math.round((Date.now()-start)/1000));
 }
}finally{await browser.close()}
