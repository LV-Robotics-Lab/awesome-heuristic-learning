import assert from 'node:assert/strict';
import {start} from './chrome.mjs';
import {writeFileSync,appendFileSync} from 'node:fs';
const base=process.argv[2]||'http://127.0.0.1:8000/';
const single=process.argv.includes('--single');
const out=process.argv[3],quick=process.argv.includes('--quick'),local=process.argv.includes('--local');
if(out)writeFileSync(out,'',{flag:'wx'});
const browser=await start();
try{
  console.log('Chrome '+browser.version());
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e.message));
  page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url())});
  await page.route('**/tools/fetch/blank.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(new URL('tools/fetch/blank.html',base).href);
  let n=0;
  await page.exposeFunction('record',r=>{
    if(out)appendFileSync(out,JSON.stringify(r)+'\n');
    n++;
    if(quick||n%64===0)console.log(r.task,r.version,r.seed,r.first,r.hit_steps,r.final,r.distance,r.gotoCalls);
  });
  for(const task of single?['slide']:['slide','push','pick']){
    const report=await page.evaluate(async params=>{
      return new Promise((resolve,reject)=>{
        const w=new Worker('./probe.mjs',{type:'module'});
        let pending=Promise.resolve();
        w.onerror=e=>reject(Error(e.message));
        w.onmessage=({data})=>{
          if(data.error){w.terminate();reject(Error(data.error+'\n'+data.stack))}
          else if(data.done){w.terminate();pending.then(()=>resolve(data),reject)}
          else pending=pending.then(()=>window.record(data));
        };
        w.postMessage(params);
      });
    },{task,quick,local,single});
    if(!quick&&!single)assert.deepEqual(report.missing,[]);
    console.log(task,report.paths.length,'paths, missing markers',JSON.stringify(report.missing));
  }
  assert.equal(n,single?(quick?1:52):(quick?7:1664));
  await page.close();
}finally{await browser.close()}
