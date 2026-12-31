// Optional public-network fallback test. Use a reserved HTTPS origin so that
// the browser cannot use the loopback Python mirror. Serve local files in
// memory. The only real third-party GETs allowed are listed Pyodide CDNs.
import assert from 'node:assert/strict';
import {launch,site,ask} from './context.mjs';
const origin='https://ip-check.invalid';
const root='/awesome-heuristic-learning/';
const {browser,page,ctx,errors}=await launch();
const hosts=['cdn','gcore','fastly'].map(h=>h+'.jsdelivr.net');
const responses=[];
try{
  await ctx.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(hosts.includes(u.hostname)&&u.pathname.startsWith('/pyodide/v0.26.4/full/'))return r.continue();
    if(u.origin!==origin||!u.pathname.startsWith(root))return r.abort();
    const name=u.pathname.slice(root.length);
    if(!name)return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Local check</title>'});
    if(!name.startsWith('lab/'))return r.abort();
    const response=await ctx.request.get(new URL(name,site).href);
    return r.fulfill({response});
  });
  ctx.on('response',r=>{
    const u=new URL(r.url());
    if(hosts.includes(u.hostname)&&r.status()===200)
      responses.push([u.hostname,u.pathname.split('/').at(-1),r.headers()['access-control-allow-origin']]);
  });
  await page.goto(origin+root);
  await page.evaluate(()=>{
    const worker=new Worker('./lab/ip-golf/worker.js',{type:'module'});
    let n=0;
    window.ask=command=>new Promise((resolve,reject)=>{
      const id=++n;
      worker.onerror=e=>reject(Error(e.message));
      worker.onmessage=({data})=>{
        if(data.stage||data.id!==id)return;
        if(data.error)reject(Error(data.error));else resolve(data.reply);
      };
      worker.postMessage({id,command});
    });
  });
  const r=await ask(page,{kind:'measure',seed:851027616});
  assert(r.success&&r.ret===1000&&r.visits===11003);
  assert(responses.length>=6&&responses.every(([,file,allow])=>file&&(allow==='*'||allow===origin)));
  assert.deepEqual(errors,[]);
  console.log('Remote dependencies:',responses);
  console.log('InvertedPendulum-v5 · #851027616 · 1,000 / 1,000');
}finally{await browser.close()}
