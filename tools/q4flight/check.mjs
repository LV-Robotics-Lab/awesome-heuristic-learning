// Fresh anonymous headless browser. One module worker, one queue, no recordings.
import {chromium} from 'playwright-core';
import {writeFileSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {sha,repo,files} from '../../docs/lab/q4flight/pins.js';
const start=new URL(process.argv[2]||'http://127.0.0.1:4306/');
const target=process.argv[3]||'chrome.json',fast=process.argv.includes('--quick');
const clone=process.env.Q4_CHECKOUT;
if(!['127.0.0.1','localhost'].includes(start.hostname))throw Error('Expected a private local preview');
const browser=await chromium.launch({channel:process.env.Q4_BROWSER||'chrome',headless:true,
  args:['--renderer-process-limit=1','--num-raster-threads=1','--disable-background-networking']});
const upstream={};
try{
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('**/*',route=>{
    const req=new URL(route.request().url());
    if(req.origin===start.origin){
      if(req.pathname==='/q4-verify')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><title>Q4</title></html>'});
      if(req.pathname==='/q4-check.mjs')return route.fulfill({contentType:'text/javascript',body:readFileSync(new URL('./audit-worker.mjs',import.meta.url))});
      return route.continue();
    }
    if(req.protocol==='blob:')return route.continue();
    for(const base of ['https://raw.githubusercontent.com/'+repo+'/'+sha+'/','https://cdn.jsdelivr.net/gh/'+repo+'@'+sha+'/']){
      if(!req.href.startsWith(base))continue;
      const file=req.href.slice(base.length);
      if(!Object.hasOwn(files,file))break;
      if(clone)return route.fulfill({contentType:'text/plain',headers:{'Access-Control-Allow-Origin':'*'},body:readFileSync(resolve(clone,file))});
      return route.continue();
    }
    return route.abort();
  });
  const page=await context.newPage();
  page.on('response',r=>{
    const url=new URL(r.url());
    if(r.ok()&&url.protocol==='https:')upstream[url.hostname]=(upstream[url.hostname]||0)+1;
  });
  page.on('console',m=>console.log(m.text().slice(0,240)));
  const result=await page.goto(new URL('/q4-verify',start).href).then(()=>page.evaluate(quick=>new Promise((resolve,reject)=>{
    const w=new Worker('/q4-check.mjs',{type:'module'});
    w.onerror=e=>reject(Error(e.message+' at '+e.filename+' L'+e.lineno));
    w.onmessage=({data:d})=>{
      if(d.error)reject(Error(d.error));
      else if(d.complete){w.terminate();resolve(d.complete)}
      else console.log(d.progress);
    };
    w.postMessage({fast:quick});
  }),fast));
  result.browser=browser.version();result.source=clone?'pinned checkout':upstream;
  writeFileSync(target,JSON.stringify(result)+'\n');
  console.log(result.browser,result.source,result.trace.errors,result.results.reference.trials);
}finally{await browser.close()}
