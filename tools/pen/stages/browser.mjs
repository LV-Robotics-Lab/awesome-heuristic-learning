// Exercise the gallery's real module in a fresh browser worker per configuration.
// Only MuJoCo, the original program and release conditions enter the worker.
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync,appendFileSync} from 'node:fs';
import {plan,batches} from '../../../docs/lab/pen/stages/options.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [base='http://127.0.0.1:8080/',out='chrome.csv',limit='Infinity',...selected]=process.argv.slice(2);
const root=new URL('lab/',base).href;
const all=['catch995','catch995-wide','catch995-spread','settle','settle-skip',
           'catch995-base','catch995-wide-base','catch995-wide-thick','catch995-spread-base'];
const header='batch,mm,variant,seed,intro,loop,targets,turns,pass,step,touch,floor,weak,bucket,solver';
const done=new Set();
if(existsSync(out)){
  const [columns,...lines]=readFileSync(out,'utf8').trim().split(/\r?\n/);
  if(columns!==header)throw Error('Unexpected output header');
  for(const row of lines){
    if(row.split(',').length!==header.split(',').length)throw Error('Incomplete row');
    done.add(row.split(',').slice(0,4).join(','));
  }
}else appendFileSync(out,header+'\n');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});

async function run({root,grip,starts}){
  const [{load},{Runner}]=await Promise.all([import(root+'pen/stages/index.js'),import(root+'runner.js')]);
  const task=await load({zh:false,options:{grip}}),runner=new Runner(task);
  for(const seed of starts){
    runner.reset(seed);
    while(!runner.done)runner.next();
    const r=task.result(),v=task.targets();
    if(r.score.warning||r.step!==4*runner.count&&!r.floor)throw Error('Physics warning or clock mismatch');
    if(v.length!==r.loop+(grip==='settle-skip'&&r.weak?31:r.intro))throw Error('Unexpected target count');
    const buffer=new Float64Array(v.flat());
    const digest=await crypto.subtle.digest('SHA-256',buffer);
    const targets=Array.from(new Uint8Array(digest),a=>a.toString(16).padStart(2,'0')).join('');
    postMessage({seed,targets,r,solver:task.mj.accelerated?'fused':'scalar'});
  }
  task.destroy();
  postMessage({done:true});
}
try{
  const page=await browser.newPage();
  await page.route('**/__pen__.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(new URL('__pen__.html',base).href);
  let runInfo;
  await page.exposeFunction('saveTrial',({r,seed,targets,solver})=>{
    const {batch,mm,variant}=runInfo;
    const row=[batch,mm,variant,seed,r.intro,r.loop,targets,r.turns.toFixed(9),+r.score.passed,
      r.step,r.touch??'',r.floor??'',r.weak==null?'':+r.weak,r.bucket??'',solver];
    appendFileSync(out,row.join(',')+'\n');
    if(++runInfo.n%100===0)console.error(runInfo,seed,new Date().toISOString());
  });
  const groups=process.env.PEN_BATCHES?.split(',')??Object.keys(batches);
  for(const batch of groups){
    if(!Object.hasOwn(batches,batch))throw Error('Unknown batch '+batch);
    for(const grip of selected.length?selected:all){
      const cfg=plan(grip);
      if(!cfg)throw Error(grip);
      if(!cfg.ranges.includes(batch))continue;
      const [first,n]=batches[batch],mm=cfg.wide?'17.6':'16';
      const starts=Array.from({length:n},(_,i)=>first+i).slice(0,Number(limit))
        .filter(seed=>!done.has([batch,mm,cfg.variant,seed].join(',')));
      if(!starts.length)continue;
      runInfo={batch,mm,variant:cfg.variant,n:0};
      const script='('+run.toString()+')('+JSON.stringify({root,grip,starts})+').catch(e=>postMessage({error:String(e),stack:e.stack}))';
      await page.evaluate(src=>new Promise((resolve,reject)=>{
        const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
        const w=new Worker(url,{type:'module'});
        let queue=Promise.resolve();
        w.onmessage=({data})=>{
          if(data.error)reject(Error(data.error+'\n'+data.stack));
          else if(data.done){
            URL.revokeObjectURL(url);w.terminate();queue.then(resolve,reject);
          }else queue=queue.then(()=>window.saveTrial(data));
        };
        w.onerror=e=>reject(Error(e.message));
      }),script);
      if(runInfo.n!==starts.length)throw Error('Incomplete batch');
      console.error(batch,grip,starts.length,new Date().toISOString());
    }
  }
  console.error('SHA-256',createHash('sha256').update(readFileSync(out)).digest('hex'));
}finally{await browser.close()}
