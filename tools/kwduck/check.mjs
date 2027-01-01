// One disposable Chrome worker + one strictly serialized queue.
import {readFileSync,appendFileSync,existsSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';

const [dir,report,base='http://127.0.0.1:4306/',only]=process.argv.slice(2);
assert(dir&&report,'node check.mjs native-output browser-output [preview] [max per set]');
const url=new URL(base),root=resolve(dir),out=resolve(report);
assert(['127.0.0.1','localhost','[::1]'].includes(url.hostname));
assert(url.protocol==='http:');
mkdirSync(out,{recursive:true});
const chrome=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||'chrome',
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
try{
  const context=await chrome.newContext({serviceWorkers:'block'});
  await context.route('**/*',r=>{
    const req=new URL(r.request().url());
    if(req.origin===url.origin&&req.pathname==='/kw-test-worker.mjs')
      return r.fulfill({contentType:'text/javascript',body:readFileSync(new URL('./audit-worker.mjs',import.meta.url))});
    if(req.origin===url.origin&&req.pathname==='/kw-test.html')
      return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Local walk verification</title>'});
    if(req.origin===url.origin)return r.continue();
    if(!process.env.DUCK_LOCAL&&req.protocol==='https:'&&
        ['raw.githubusercontent.com','cdn.jsdelivr.net','gcore.jsdelivr.net','fastly.jsdelivr.net'].includes(req.hostname))
      return r.continue();
    return r.abort();
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',msg=>{if(msg.type()==='warning')console.warn(msg.text().slice(-200))});
  await page.goto(new URL('/kw-test.html',url).href);
  const runtime=await page.evaluate(async text=>{
    const w=new Worker('/kw-test-worker.mjs',{type:'module'});
    window.check=value=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Verification timeout')),150000);
      w.onmessage=e=>{
        clearTimeout(timer);e.data.error?reject(Error(e.data.error)):resolve(e.data.result);
      };
      w.onerror=e=>{clearTimeout(timer);reject(Error(e.message))};
      w.postMessage(value);
    });
    return window.check({source:text});
  },readFileSync(new URL('./browser.py',import.meta.url),'utf8'));
  console.log('Chrome',chrome.version(),'CPython / NumPy',runtime);
  const start=Date.now();
  for(const group of ['reviewed','historical']){
    const path=join(root,group,'cases.json');
    if(!existsSync(path))continue;
    const cases=JSON.parse(readFileSync(path)),target=join(out,group+'.jsonl');
    const done=existsSync(target)?readFileSync(target,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[];
    const n=only?Math.min(cases.length,Number(only)):cases.length;
    for(let k=0;k<n;k++){
      const {given,native,case:i,commands,integration_steps,qpos}=cases[k];
      assert.equal(k,i);
      const job={};
      for(const key of ['stage','surface','name','arm','seed'])job[key]=given[key];
      job.original=group==='historical';
      if(k<done.length){
        assert.equal(done[k].i,i);
        assert.equal(done[k].version,chrome.version());
        assert.deepEqual(done[k].given,given);
        continue;
      }
      const plain=readFileSync(join(root,group,String(i).padStart(4,'0')+'.f64'));
      assert.equal(plain.length,commands*54*8);
      const result=await page.evaluate(([job,b64])=>window.check({job,
        trace:Uint8Array.from(atob(b64),c=>c.charCodeAt(0))}),[job,plain.toString('base64')]);
      assert.equal(result.nativeCalls,commands);
      const {final,...measured}=result;
      const finalDelta=Math.max(...final.map((x,j)=>Math.abs(x-qpos[j])));
      const record={i,version:chrome.version(),runtime,group,given,native,integration_steps,...measured,finalDelta};
      appendFileSync(target,JSON.stringify(record)+'\n');
      if(i<2||(i+1)%24===0||i+1===n)
        console.log(group,i+1,'/',n,Math.round((Date.now()-start)/100)/10+' s',measured.browser.stop,measured.maxTargetError);
    }
  }
  assert.deepEqual(errors,[]);
}finally{await chrome.close()}
