import assert from 'node:assert/strict';
import {start} from './chrome.mjs';

const url=process.argv[2]||'http://127.0.0.1:8000/docs/';
const browser=await start();
try{
  const page=await browser.newPage();
  const foreign=[];
  await page.route('**/*',async r=>{
    if(new URL(r.request().url()).origin!==new URL(url).origin){foreign.push(r.request().url());return r.abort()}
    return r.continue();
  });
  await page.route('**/blank.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(new URL('blank.html',url).href);
  const inspect=path=>page.evaluate(async(path)=>{
    const signal=new AbortController().signal;
    try{
      if(path==='cf21B.bin'){
        const {vehicle}=await import('./lab/drone/vehicle.js');
        await vehicle({add(){}},signal);
      }else{
        const {controller}=await import('./lab/drone/controller.js');
        const instance=await controller(signal,false);instance.destroy();
      }
      return 'verified';
    }catch(e){return e.message}
  },path);
  assert.equal(await inspect('racer.py.txt'),'verified');
  assert.equal(await inspect('cf21B.bin'),'verified');
  console.log('Local source, adapter, NumPy and aircraft loaded');
  for(const name of ['racer.py.txt','bridge.py','cf21B.bin']){
    await page.reload();
    const path='**/drone/'+name;
    let hit=false;
    await page.route(path,async route=>{
      const response=await route.fetch(),body=await response.body();
      hit=true;body[Math.floor(body.length*.5)]^=4;
      await route.fulfill({response,body});
    });
    const error=await inspect(name);
    assert(hit);
    if(name==='cf21B.bin')assert.notEqual(error,'verified');
    else assert.match(error,/digest mismatch/);
    console.log(name,'alteration rejected');
    await page.unroute(path);
  }
  assert.deepEqual(foreign,[]);
  await page.close();
}finally{await browser.close()}
