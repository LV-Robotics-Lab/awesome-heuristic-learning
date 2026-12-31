// Native reference files never enter the browser. The classic worker checks
// its observed result against the unchanged program before returning.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {measure,prefix,quantize} from '../../docs/lab/sketch-4kb/metrics.js';
import {hashes,sha,repo,testHash} from '../../docs/lab/sketch-4kb/pins.js';
const [site,checkout,paths,output,limit]=process.argv.slice(2);
if(!output)throw Error('Expected local site, pinned checkout, native reference directory and destination');
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const origin=new URL(site).origin;
assert(['127.0.0.1','localhost'].includes(new URL(site).hostname));
const bytes=readFileSync(new URL('../../docs/lab/sketch-4kb/test.json',import.meta.url));
const digest=b=>createHash('sha256').update(b).digest('hex');
assert.equal(digest(bytes),testHash);
const drawings=Object.values(JSON.parse(bytes)).flat();
assert.equal(drawings.length,750);
const app=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--disable-software-rasterizer',
  '--disable-extensions','--disable-sync','--disable-background-networking','--num-raster-threads=1','--renderer-process-limit=1']});
const report={repo,sha,source:hashes,input:testHash,chrome:app.version(),node:process.version,tests:{}};
try{
  const page=await app.newPage({serviceWorkers:'block'});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    const path=url.pathname.split('/media/sources/sketch-4kb/')[1];
    if(path&&Object.hasOwn(hashes,path))return route.fulfill({path:join(checkout,path)});
    return route.continue();
  });
  await page.goto(new URL('lab/sketch-4kb/pins.js',site).href);
  await page.evaluate(async()=>{
    const {init}=await import('./engine.js');
    const ctx=new AbortController();
    const driver=await init(ctx.signal,{terminal:true});
    window.run=async data=>{
      const batch=[];
      for(const input of data){
        const event=(await driver.run(input).next()).value;
        if(!event.last||!event.verified||event.strokes!==843||event.decoded!==97)
          throw Error('Unverified result or unexpected codebook');
        batch.push({result:event.result,rounds:event.round});
      }
      return batch;
    };
  });
  for(const task of ['ink','next']){
    const test=JSON.parse(readFileSync(join(paths,task+'.json')));
    const reference=JSON.parse(readFileSync(join(paths,task+'-node.json')));
    assert.equal(reference.bad,0);
    assert.equal(test.length,2250);
    const size=limit?Math.min(test.length,+limit):test.length;
    const cases=[],stats=[],errors=[];
    const direct=[0,0,0],reduced=[0,0,0],counts=[0,0,0];
    for(let i=0;i<size;i++){
      const s=prefix(drawings[Math.floor(i/3)],i%3,task);
      assert.deepEqual(s,test[i].s);
      cases.push({s,hand:false});
    }
    let misses=0,pointError=0,count=0,empty=0,points=0;
    for(let i=0;i<size;i+=25){
      const predictions=await page.evaluate(input=>window.run(input),cases.slice(i,i+25));
      for(const {result,rounds} of predictions){
        const truth=reference.R[count];
        assert.equal(rounds,1);
        if(!result.length)empty++;
        const packed=quantize(result);
        if(JSON.stringify(truth)!==JSON.stringify(packed)){
          misses++;
          errors.push(count);
          packed.forEach((s,a)=>s.forEach((p,b)=>p.forEach((n,c)=>{
            pointError=Math.max(pointError,Math.abs(n-(truth[a]?.[b]?.[c]??Infinity)));
          })));
        }
        stats.push(packed);
        const r=drawings[Math.floor(count/3)],j=count%3;
        direct[j]+=measure(r,j,task,packed);
        reduced[j]+=measure(r,j,task,packed,true);
        counts[j]++;count++;
        points+=packed.reduce((a,b)=>a+b.length,0);
      }
      if(count%250===0||count===size)console.log(task,count,'processed ·',misses,'differences');
    }
    report.tests[task]={calls:count,points,empty,source_matches_before_rounding:count,
      node_matches_after_rounding:count-misses,output_sha256:digest(JSON.stringify(stats)),
      mismatches:errors,max_error:pointError,direct_mean:direct.reduce((a,b)=>a+b)/count,
      direct:direct.map((v,i)=>v/counts[i]),reduced:task==='ink'?reduced.map((v,i)=>v/counts[i]):undefined};
  }
  // Small hand-drawing fixtures exercise the separate clean-and-refit loop.
  const custom=[];
  for(const i of [0,250,500])for(const j of [0,1,2])custom.push({s:prefix(drawings[i],j),hand:true});
  custom.push({s:[[[540,540]]],hand:true});
  const hand=await page.evaluate(input=>window.run(input),custom);
  report.tests.refit={source_matches:hand.length,rounds:hand.map(v=>v.rounds),
    strokes:hand.map(v=>v.result.length)};
  writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  assert.equal(report.tests.ink.mismatches.length+report.tests.next.mismatches.length,0);
}finally{await app.close()}
