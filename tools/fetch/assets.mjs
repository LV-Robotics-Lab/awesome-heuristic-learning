// Check the three supported asset sources and a deliberately damaged local response.
// This test needs both the loopback wheel server and access to the two release hosts.
import {start} from './chrome.mjs';
import assert from 'node:assert/strict';
const site=process.argv[2]||'http://127.0.0.1:8000/docs/';
const browser=await start();
try{
 const page=await browser.newPage();
 await page.route('**/asset-blank.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
 await page.goto(site+'asset-blank.html');
 await page.evaluate(async()=>{
   const {default:init}=await import('./lab/vendor/mj42/init.js');
   const {world}=await import('./lab/fetch/world.js');
   const data=await fetch('./lab/vendor/mj42/mujoco.bin');
   const wasmBinary=await new Response(data.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
   const mj=await init({wasmBinary});
   globalThis.check=async local=>{
     try{
       const w=await world(mj,'slide',new AbortController().signal,local);
       try{w.reset(15);return [w.model.ngeom,w.model.nmesh,w.grade(w.observe()).gap]}
       finally{w.close()}
     }catch(e){return String(e)}
   };
 });
 const local=await page.evaluate(()=>check(true));
 assert.equal(local[0],24);console.log('Loopback',local);
 const statuses=[];
 page.on('response',r=>{if(r.url().includes('files.pythonhosted.org'))statuses.push(r.status())});
 const hosted=await page.evaluate(()=>check(false));
 assert.deepEqual(hosted,local);
 assert.ok(statuses.join(',')==='206,206,206'||statuses.includes(200));
 console.log('Official wheel',statuses,hosted);
 const release=[];
 page.on('response',r=>{if(r.url().includes('raw.githubusercontent.com'))release.push([r.status(),r.url().split('/').at(-1)])});
 await page.route('https://files.pythonhosted.org/**',r=>r.abort());
 const source=await page.evaluate(()=>check(false));
 console.log('Release',release.length,source,release.filter(x=>x[0]!==200));
 assert.deepEqual(source,local);assert.equal(release.length,24);
 await page.route('**/lab/fetch/gym.whl',async r=>{
   const response=await r.fetch(),bytes=await response.body();
   bytes[0]^=1;
   await r.fulfill({response,body:bytes});
 });
 const rejected=await page.evaluate(()=>check(true));
 console.log('Corrupt member',rejected);
 assert.match(rejected,/digest mismatch/);
 await page.close();
}finally{await browser.close()}
