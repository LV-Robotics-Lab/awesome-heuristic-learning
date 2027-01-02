/** Run the published MuJoCo cases in an isolated Chromium context.
 *  Pass only the input selector to Chromium. The native results stay in Node.
 */
import {createRequire} from 'node:module';
import {appendFileSync, readFileSync, writeFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright');
const [base,native,out,...flags]=process.argv.slice(2);
if(!out)throw Error('node browser.mjs BASE native.jsonl browser.jsonl [--trace] [--full] [--resume] [--scalar]');
const quickRows=[396,397,2176,2177,2280,2281];
const all=flags.includes('--full'),trace=flags.includes('--trace');
const rows=file=>readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(s=>JSON.parse(s));
const sources=rows(native).filter(r=>all||r.job.scene!=='pair'||quickRows.includes(r.job.row));
assert.equal(sources.length,all?7701:39);
const key=r=>[r.job.scene,r.job.row,r.job.mode].join('-');
assert.equal(new Set(sources.map(key)).size,sources.length);
const previous=flags.includes('--resume')?rows(out):[];
const nativeMap=new Map(sources.map(r=>[key(r),r]));
const output=new Map(previous.map(r=>[key(r),r]));
for(const row of previous)assert(nativeMap.has(key(row)));
const scalar=flags.includes('--scalar');
const browser=await chromium.launch({...(process.env.HP_BROWSER?{channel:process.env.HP_BROWSER}:{}),
  args:['--num-raster-threads=1','--renderer-process-limit=2']});
const start=Date.now();
try{
  const page=await browser.newPage();
  const directory=new URL('lab/rulf-go2/',base);
  await page.goto(new URL('pin.js',directory).href);
  const runtime=await page.evaluate(async({directory,scalar})=>{
    const grab=k=>import(directory+k+'.js');
    const [{init},{pinned},{positions},{program}]=await Promise.all(['engine','pin','operations','guide'].map(grab));
    const mod=await init(new AbortController().signal,{fused:!scalar});
    self.testJob=(job,trace)=>{
      const x=mod.direct(job);
      const receipt={job,passed:x.passed,failure:x.failure,metrics:x.metrics,
        steps:x.steps,pulses:x.pulses,history:x.history,windows:x.windows,decisions:x.override.map(r=>[r.at,r.action])};
      if(!trace)return receipt;
      const iter=mod.run(job);
      let n=0,steps=0,first=0,nLeg=0,nCycle=0,nPush=0,prev=0,matched=0;
      const count={},lines=new Set(program(job,en=>en).lines.map(r=>r[0]));
      let end;
      const check=(cond,msg)=>{if(!cond)throw Error(JSON.stringify(job)+' '+msg)};
      while(!end){
        const batch=iter.batch(first++%4===0?1:2048,0);
        for(const e of batch){
          n++;
          check(lines.has(positions[e.op]),'Missing guide operation '+e.op);
          count[e.op]=(count[e.op]||0)+1;
          check(e.owner?.startsWith('_simulate'),'Missing real caller at '+e.op);
          if(e.op==='imu'){
            check(e.owner.includes('_Controller.run › Policy.run'),'Nested call path');
            nCycle++;
            check(e.items[0]===steps*2,'IMU at wrong time');
          }
          if(e.op==='leg')check(e.items[0]===nLeg++%4,'Leg order');
          if(e.op==='force'){
            check(e.items[0]===steps,'Force at wrong step');
            if(e.items[1]!==0)nPush++;
            if(e.items[1]!==prev)check(e.yieldFrame,'Skipped force change');
            prev=e.items[1];
          }
          if(e.op==='physics')check(e.items[0]===++steps,'Physics time');
          if(e.op==='peaks')check(e.items[0]===steps,'Scoring time');
          if(e.op==='action'||(e.op==='archive'&&e.items[1]))matched++;
          if(e.last)end=e;
          check(n<=60000,'Too many steps');
        }
      }
      check(end.result.history===x.history,'Instrumented and direct state hashes disagree');
      check(steps===x.steps&&nPush===x.pulses&&nCycle*2===steps&&nLeg===nCycle*4,'Frame counts');
      check(matched===x.override.length,'Decision count');
      receipt.trace={events:n,cycles:nCycle,legs:nLeg,steps,counts:count,history:end.result.history};
      return receipt;
    };
    return {commit:pinned.sha,fused:mod.info.fused,files:pinned.files};
  },{directory:directory.href,scalar});
  const meta={...runtime,trace,all,scalar,version:browser.version()};
  if(flags.includes('--resume'))assert.deepEqual(JSON.parse(readFileSync(out+'.meta','utf8')),meta);
  else{
    writeFileSync(out,'',{flag:'wx'});
    writeFileSync(out+'.meta',JSON.stringify(meta)+'\n');
  }
  const limit=Number(flags.find(x=>x.startsWith('--prefix='))?.slice(9)??sources.length);
  assert(Number.isInteger(limit)&&limit>=21&&limit<=sources.length);
  assert.deepEqual(previous.map(key),sources.slice(0,previous.length).map(key));
  assert(previous.length<=limit);
  const pending=sources.slice(0,limit).filter(r=>!output.has(key(r)));
  const compare=['steps','passed','metrics','windows','failure','decisions','history'];
  let diff=previous.filter(r=>r.delta.some(k=>k!=='history')).length,
      verdict=previous.filter(r=>r.passed!==nativeMap.get(key(r)).passed).length;
  for(const {job} of pending){
    const row=await page.evaluate(([j,t])=>self.testJob(j,t),[job,trace]);
    const ref=nativeMap.get(key(row));
    row.delta=compare.filter(k=>!isDeepStrictEqual(row[k],ref[k]));
    if(row.delta.some(k=>k!=='history'))diff++;
    if(row.passed!==ref.passed)verdict++;
    output.set(key(row),row);
    appendFileSync(out,JSON.stringify(row)+'\n');
    if(output.size%120===0||output.size===21||output.size===limit)
      console.log(output.size,'runs',diff,'non-digest differences',verdict,'changed verdicts',
        ((Date.now()-start)/1000).toFixed(1),'s');
  }
  assert.equal(output.size,limit);
}finally{await browser.close()}
