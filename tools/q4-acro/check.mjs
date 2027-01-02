// Fresh anonymous headless browser. One module worker, one queue, no recordings.
import {chromium} from 'playwright-core';
import {writeFileSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {sha,repo,files} from '../../docs/lab/q4flight/pins.js';
const start=new URL(process.argv[2]||'http://127.0.0.1:4363/');
const target=process.argv[3]||'chrome.json',fast=process.argv.includes('--quick');
const compare=process.argv.indexOf('--viewer');
const reference=compare===-1?undefined:JSON.parse(readFileSync(process.argv[compare+1]));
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
      if(req.pathname==='/matrix.mjs')return route.fulfill({contentType:'text/javascript',body:readFileSync(new URL('./matrix.mjs',import.meta.url))});
      if(req.pathname==='/q4-check.mjs')return route.fulfill({contentType:'text/javascript',body:readFileSync(new URL(reference?'./viewer-worker.mjs':'./audit-worker.mjs',import.meta.url))});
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
  const result=await page.goto(new URL('/q4-verify',start).href).then(()=>page.evaluate(({quick,save,reference})=>new Promise((resolve,reject)=>{
    const files={};
    const w=new Worker('/q4-check.mjs',{type:'module'});
    w.onerror=e=>reject(Error(e.message+' at '+e.filename+' L'+e.lineno));
    w.onmessage=({data:d})=>{
      if(d.error)reject(Error(d.error));
      else if(d.nominal){
        let bin='';
        const bytes=new Uint8Array(d.copy);
        for(let i=0;i<bytes.length;i+=8192)bin+=String.fromCharCode(...bytes.subarray(i,i+8192));
        files[d.nominal]=btoa(bin);
      }else if(d.complete){w.terminate();resolve({...d.complete,files})}
      else console.log(d.progress);
    };
    w.postMessage({fast:quick,save,reference});
  }),{quick:fast,reference,save:process.argv.includes('--nominal')}));
  for(const [mode,body] of Object.entries(result.files)){
    if(!/^[a-zA-Z]+$/.test(mode))throw Error('Unexpected mode');
    writeFileSync(target+'.'+mode+'.f64',Buffer.from(body,'base64'));
  }
  delete result.files;
  result.browser=browser.version();result.source=clone?'pinned checkout':upstream;
  writeFileSync(target,JSON.stringify(result)+'\n');
  if(reference)console.log(result.browser,result.source,result.paired,result.passed);
  else console.log(result.browser,result.source,result.trace.total,result.summary.map(r=>[r.mode,r.count,r.failed.length]));
}finally{await browser.close()}
