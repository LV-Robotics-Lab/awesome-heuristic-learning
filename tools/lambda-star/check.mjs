
// Compare every ordered command stream with a separate native Python process.
// No expected commands or digests are passed into either browser worker.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {sha} from '../../docs/lab/lambda-star/manifest.js';

const {chromium}=createRequire(import.meta.url)(process.env.PW||'playwright');
const root=process.env.SITE||'http://127.0.0.1:4306/';
const args=['-I','-S',fileURLToPath(new URL('native.py',import.meta.url))];
if(process.env.LAMBDA_CACHE)args.push('--cache',process.env.LAMBDA_CACHE);
const native=spawnSync(process.env.PYTHON||'python3',args,{encoding:'utf8'});
assert.equal(native.status,0,native.stderr);
const ref=JSON.parse(native.stdout);
assert.equal(ref.sha,sha);
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-gpu','--disable-background-networking','--disable-sync','--num-raster-threads=1','--renderer-process-limit=1','--disk-cache-size=1'
]});
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',msg=>{if(msg.type()==='log')console.error(msg.text())});
  const blank=root+'__command_test';
  await page.route(blank,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Policy test</title>'}));
  await page.goto(blank);
  const traced=await page.evaluate(async()=>{
    const worker=new Worker('./lab/program-view/worker.js',{type:'module'});
    let seq=0;
    const invoke=payload=>new Promise((resolve,reject)=>{
      const alarm=setTimeout(()=>reject(Error('Worker timeout')),65000);
      worker.onmessage=({data})=>{
        clearTimeout(alarm);
        if(data.type==='error')reject(Error(data.why));else resolve(data);
      };
      worker.onerror=e=>{clearTimeout(alarm);reject(Error(e.message))};
      worker.postMessage(payload);
    });
    try{
      const {info}=await invoke({type:'boot',id:'lambda-star'});
      const report={python:info.python,policies:{}};
      for(const key of ['final','mid']){
        const track=info.lines[key].flat();
        const policies=info.policies[key];
        const results=[],steps=[];
        let empty=0;
        for(let i=1;i<=info.count;i++){
          const c=await invoke({type:'start',seq:++seq,payload:{policy:key,ordinal:i},count:64});
          if(c.batch.length!==track.length)throw Error('Unexpected trace length at '+key+' #'+i);
          for(const [j,e] of c.batch.entries()){
            if(e.ordinal!==i||e.pos!==track[j]||e.rolling||e.last!==(j===track.length-1)||
               !e.owner.endsWith(' › '+policies.nodes[e.leaf]))throw Error('Wrong line at '+key+' #'+i+' : '+j);
            if(!e.last&&(e.complete||e.recorded||e.digest))throw Error('Answer before final return');
            if(j===5&&!e.notes.staging)throw Error('Missing plan data');
          }
          const end=c.batch.at(-1);
          if(!end.recorded.length&&!end.intents.length)empty++;
          if(end.empty!==empty)throw Error('Empty decision count');
          results.push([end.digest,end.same,end.total,end.first]);
          if([1,206,527,570,1033,1079,1460].includes(i))steps.push({ordinal:i,commands:end.intents.length,match:end.match});
          if(i%365===0)console.log(key+' · '+i+'/'+info.count);
        }
        report.policies[key]={prefixes:results,steps,linesPerDecision:track.length,bundle:policies.bundle,empty};
      }
      return report;
    }finally{worker.terminate()}
  });
  for(const [key,c] of Object.entries(traced.policies)){
    const original=ref.policies[key];
    assert.equal(c.bundle,original.policyBundleSha256);
    assert.equal(c.prefixes.length,original.decisions);
    assert.equal(c.empty,original.bothEmpty);
    for(const [i,row] of c.prefixes.entries())assert.deepEqual(row,original.prefixes[i],key+' observation '+(i+1));
    Object.assign(original,{tracedDecisionCount:c.prefixes.length,stopsPerDecision:c.linesPerDecision,
      matchingPrefixes:c.prefixes.length,examples:c.steps});
    delete original.prefixes;
  }
  await page.goto(root+'#lambda-star',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.lambda-star[data-ready=true]',{timeout:65000});
  const f=q=>page.locator(q),b=f('.lambda-star');
  for(const key of ['final','mid']){
    if(await f('.ls-policy').inputValue()!==key)await f('.ls-policy').selectOption(key);
    await f('.ls-sweep').click();
    await page.waitForSelector('.lambda-star[data-done=true]',{timeout:65000});
    const original=ref.policies[key];
    assert.equal(await b.getAttribute('data-prefix'),original.commandsSha256);
    assert.deepEqual(JSON.parse(await b.getAttribute('data-metrics')),
      [1460,original.matches,original.commands,original.firstDifference,original.bothEmpty]);
    original.fullCheckMatches=true;
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({...ref,chrome:browser.version(),browserPython:traced.python,seed:700900009},null,2));
}finally{
  await browser.close();
}
