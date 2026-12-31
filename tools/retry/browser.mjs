// Call the same interpreter and stepper as the gallery, without giving it any results.
import {createRequire} from 'node:module';
import {readFileSync,existsSync,appendFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [base,out,...filter]=process.argv.slice(2);
const done=existsSync(out)?readFileSync(out,'utf8').split('\n').filter(Boolean).map(s=>{
  const x=JSON.parse(s);return [x.id,x.view,x.arm].join('/');
}):[];
async function worker({url,done,filter}){
  const {init}=await import(url);
  const driver=await init(new AbortController().signal),known=new Set(done);
  for(const {id} of driver.info.roster){
    if(filter.length&&!filter.includes(id))continue;
    for(const view of ['clear','partial'])for(const arm of ['B','B-timer','Immediate','Delayed','Two-read']){
      if(known.has([id,view,arm].join('/')))continue;
      const result=await driver.check({id,view,arm});
      postMessage({id,view,arm,result});
    }
  }
  postMessage({end:true});
}
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const p=await browser.newPage();
  await p.route('**/__retry__.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await p.goto(new URL('__retry__.html',base).href);
  const url=new URL('lab/retry/engine.js',base).href;
  const t0=Date.now();
  await p.exposeFunction('save',v=>{
    appendFileSync(out,JSON.stringify(v)+'\n');
    if(v.arm==='Two-read'||filter.length)console.error(v.id,v.view,v.arm,v.result.claim,v.result.delivery,Date.now()-t0);
  });
  await p.evaluate(s=>new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(new Blob([s],{type:'text/javascript'}));
    const w=new Worker(url,{type:'module'});
    let pending=Promise.resolve();
    w.onmessage=({data})=>{
      if(data.trace)reject(Error(data.trace));
      else if(data.end){w.terminate();URL.revokeObjectURL(url);pending.then(resolve,reject)}
      else pending=pending.then(()=>window.save(data));
    };
    w.onerror=e=>reject(Error(e.message));
  }),'('+worker.toString()+')('+JSON.stringify({url,done,filter})+').catch(e=>postMessage({trace:String(e)+" "+e.stack}))');
}finally{
  await browser.close();
}
