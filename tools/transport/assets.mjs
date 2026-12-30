import assert from 'node:assert/strict';
import {start} from './chrome.mjs';

// The local source is compared to the same digest as the two public routes.
const url=process.argv[2]||'http://127.0.0.1:8000/docs/';
const browser=await start();
try{
  const page=await browser.newPage();
  await page.route('**/blank.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(new URL('blank.html',url).href);
  const inspect=async (method,local)=>page.evaluate(async ({method,local})=>{
    try{
      const {controller}=await import('./lab/transport/controller.js');
      const instance=await controller(method,new AbortController().signal,false,local);
      instance.destroy();return 'verified';
    }catch(e){return e.message}
  },{method,local});
  for(const [method,path] of [['hold','policy.py.txt'],['vmas','transport-1.5.2.py'],['hold','bridge.py']]){
    await page.reload();
    const test='**/transport/'+path;
    await page.route(test,async route=>{
      const response=await route.fetch(),body=await response.body();
      body[0]^=1;
      await route.fulfill({response,body});
    });
    const answer=await inspect(method,true);
    assert.match(answer,/digest mismatch/);
    console.log(path,'altered source rejected');
    await page.unroute(test);
  }
  if(!process.argv.includes('--local')){
    await page.reload();
    let mirror=false;
    await page.route('https://raw.githubusercontent.com/**',r=>r.abort());
    page.on('response',r=>{if(r.url().startsWith('https://cdn.jsdelivr.net/')&&r.ok())mirror=true});
    assert.equal(await inspect('vmas',false),'verified');assert.equal(mirror,true);
    console.log('VMAS verified from fallback mirror');
  }
  await page.close();
}finally{await browser.close()}
