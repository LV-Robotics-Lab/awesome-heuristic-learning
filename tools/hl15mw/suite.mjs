// Chrome, single instance, ten tasks × 500 published starts. The test process
// keeps reference data separate from the program running in the page.
import {createRequire} from 'node:module';
import {readFileSync,appendFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [site,source,output,from='1',to='5000']=process.argv.slice(2);
assert.ok(Number.isInteger(+from)&&Number.isInteger(+to)&&+from>=1&&+to<=5000&&+from<=+to);
const bytes=readFileSync(join(source,'data/latest-quality-episodes/heuristic.csv.gz'));
assert.equal(createHash('sha256').update(bytes).digest('hex'),'393afbfd3894697bb37f6db254de0b1dbddaf471cb690aa1534313477b83410f');
const [header,...csv]=gunzipSync(bytes).toString('utf8').trim().split(/\r?\n/);
assert.equal(header,'task,seed,steps,any,last,first,return_,error,actions_sha256');
const records=csv.map((line,n)=>{
  // These specific pinned rows have no quoting, embedded commas or line breaks.
  const fields=line.split(',');
  assert.equal(fields.length,9);
  const [task,seed,steps,any,last,first,,error,action]=fields;
  assert.equal(error,'');assert.equal(+steps,500);
  return {task,seed:+seed,index:n%500+1,any:any==='True',last:last==='True',first:+first||null,action};
});
assert.equal(records.length,5000);
const draw=process.env.MW_DRAW||'classic';
assert.ok(['classic','vertex'].includes(draw));
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync',
  '--disable-component-update','--no-first-run','--renderer-process-limit=1','--num-raster-threads=1']});

async function openPage(){
  const page=await browser.newPage();
  await page.route('**/hl15mw-quality.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Meta-World checks</title>'}));
  await page.goto(new URL('hl15mw-quality.html',site).href);
  await page.evaluate(async draw=>{
    const {programs,load}=await import('./lab/hl15mw/index.js');
    const {settings}=await import('./lab/hl15mw/tasks.js');
    const {Runner}=await import('./lab/runner.js');
    const modules=await programs();
    window.suite=async({task,index})=>{
      const options=settings(new URLSearchParams({draw,task,actor:'quality',layout:index}));
      if(options.lens!==draw)throw Error('Unexpected sensor configuration');
      const api=await load({options,modules,signal:new AbortController().signal});
      const run=new Runner(api),{world,frames}=api.inspect();
      const actions=new Float32Array(2000);
      const captures=[],ranges=[];
      let best=Infinity,closest=0,initial=null,scores=0;
      try{
        while(!run.done){
          run.step();if(run.done)break;
          const {stage,packet}=api.inspect();
          if(stage==='ctrl'){
            actions.set(packet.command,4*world.k);
            if(packet.locate||packet.tip||packet.cap||packet.stereo_goal){
              const {locate,tip,cap,stereo_goal}=packet;
              captures.push({k:world.k,locate,tip,cap,stereo_goal});
            }
          }
          if(stage==='success'){
            const {k,status}=world;
            if(status.gap<best){best=status.gap;closest=k}
            if(status.ok){
              if(!initial)initial=status;
              if(ranges.at(-1)?.[1]===k-1)ranges.at(-1)[1]=k;
              else ranges.push([k,k]);
            }
            scores++;
          }
        }
        if(scores!==500||world.k!==500)throw Error('Rollout length');
        const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',actions));
        return {...api.result(),ranges,action:hash.toHex(),closest,best,initial,terminal:world.status,goal:world.goal,
          captures,cameras:frames.map(f=>[f.k,f.camera])};
      }finally{api.dispose()}
    };
  },draw);
  return page;
}

try{
  console.log('Chrome',browser.version(),new Date().toISOString());
  writeFileSync(output,'');
  let page,lastTask,any=0,final=0,first=0,same=0,changes=0,failures=0;
  for(let i=+from;i<=+to;i++){
    const {task,index,seed,...published}=records[i-1];
    if(lastTask!==task){
      await page?.close();page=await openPage();lastTask=task;
    }
    const r=await page.evaluate(input=>window.suite(input),{task,index});
    assert.equal(r.seed,seed);assert.equal(r.lens,draw);
    assert.equal(r.kind,'quality');
    assert.equal(r.any,!!r.ranges.length);
    assert.equal(r.first,r.ranges[0]?.[0]||null);
    assert.equal(r.last,r.ranges.at(-1)?.[1]===500);
    assert.equal(r.reads,r.cameras.length);
    const report={...r,published,sameAction:r.action===published.action};
    appendFileSync(output,JSON.stringify(report)+'\n');
    any+=+r.any;final+=+r.last;first+=+(r.first===published.first);same+=+report.sameAction;
    if(r.error)failures++;
    if(r.error||r.any!==published.any||r.last!==published.last){
      changes++;
      console.log('inspect',i,task,index,seed,r.error,'published',published.any,published.last,'live',r.any,r.last,r.first);
    }
    if(i%25===0||i===+to)console.log(new Date().toISOString(),i,task,index,{any,final,first,same,changes,failures});
  }
  assert.equal(failures,0,'One or more actors entered error handling');
}finally{await browser.close()}
