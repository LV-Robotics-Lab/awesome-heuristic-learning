// Verify bounded reads, digest rejection and recovery in real Chrome.
// Optional --public skips the local fixture for the final, valid request.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4385/';
const online=process.argv.includes('--public');
const browser=await chromium.launch({headless:true,channel:process.env.CHANNEL||'chrome',
  args:['--renderer-process-limit=1','--num-raster-threads=1']});
try{
  const page=await browser.newPage({serviceWorkers:'block'});
  const url=new URL('five4564-integrity-test.html',base).href;
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Policy integrity</title>'}));
  await page.goto(url);
  const mapped=await page.evaluate(async()=>{
    const [{settings},{default:plan},{workcell}]=await Promise.all([
      import('./lab/five4564/controls.js'),import('./lab/five4564/manifest.js'),import('./lab/five4564/index.js')
    ]);
    const seeds=new Set();
    for(const [task,pools] of Object.entries(plan.seeds)){
      for(const [c,pool] of pools.entries()){
        for(const [i,seed] of pool.entries()){
          const condition=c?'shifted':'normal',layout=i+1;
          const direct=settings(new URLSearchParams({seed}));
          const menu=settings(new URLSearchParams({task,condition,layout}));
          if(direct.task!==task||direct.layout!==layout||direct.condition!==condition||
             JSON.stringify(direct)!==JSON.stringify(menu))throw Error('Wrong deep link '+seed);
          const scene=await workcell(menu);
          if(scene.seed!==seed||scene.shifted!==Boolean(c)||scene.xml.includes('@')||
             scene.shifts.some(d=>Math.abs(Math.hypot(...d)-5*c)>1e-9))throw Error('Wrong world '+seed);
          seeds.add(seed);
        }
      }
    }
    return seeds.size;
  });
  assert.equal(mapped,1000);
  console.log(mapped,'distinct seed links and condition/layout links verified');
  let size=0,count=0;
  const addresses=[];
  page.on('response',r=>{
    if(r.ok()&&/policy\.py$/.test(r.url())&&!size)addresses.push(r.url());
  });
  await page.route(/\/(five4564-)?policy\.py$/,r=>{
    if(size){
      count++;
      return r.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},
        contentType:'application/octet-stream',body:Buffer.alloc(size,42)});
    }
    if(online&&r.request().url().endsWith('/five4564-policy.py'))return r.fulfill({status:404});
    return r.continue();
  });
  for(const [n,want] of [[4563,'Truncated input'],[4565,'Oversize input'],[4564,'Source digest mismatch']]){
    size=n;count=0;
    const e=await page.evaluate(async()=>{
      const {controller}=await import('./lab/five4564/index.js');
      try{const p=await controller();p.destroy();return 'Accepted a bogus input'}
      catch(error){return error.message}
    });
    assert.equal(e,want);assert.equal(count,3);
    console.log(n,e);
  }
  size=0;
  const result=await page.evaluate(async()=>{
    const [{controller},{verified},{default:plan}]=await Promise.all([
      import('./lab/five4564/index.js'),import('./lab/upstream.js'),import('./lab/five4564/manifest.js')
    ]);
    const p=await controller();
    try{
      const bytes=new TextEncoder().encode(p.raw);
      await verified(bytes,plan.source);
      return {decoded:bytes.byteLength,rev:plan.commit};
    }finally{p.destroy()}
  });
  assert.equal(result.decoded,10333);
  if(online)assert(addresses.some(s=>s.includes(result.rev)));
  console.log('Verified',addresses.at(-1),result);
}finally{await browser.close()}
