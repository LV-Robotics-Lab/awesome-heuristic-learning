// Use the gallery's actual fetch paths. No external prediction service.
import {launch,worker} from './server.mjs';
import assert from 'node:assert/strict';
process.env.INK_LIVE='1';

async function inspect(base,splits){
  const {init}=await import(base+'/lab/inkmatch/engine.js');
  const {run,info}=await init(new AbortController().signal);
  const observed=[];
  for(const suite of splits){
    const item=suite==='fresh'?4:0;
    const it=await run({suite,episode:0,item});
    const status={suite,item:item+1,visits:0,cpp:0,points:0,candidates:0};
    for(const e of it){
      status.visits++;
      if(e.owner.includes(' › batch › '))status.cpp++;
      if(e.kind==='samples')status.points=e.number[0].length;
      if(e.kind==='pair')status.candidates++;
      if(['winners','gap','review','signed'].includes(e.kind))status[e.kind]=e.number;
    }
    observed.push(status);
  }
  return {versions:info.versions,observed};
}

await launch('.',async(page,base,browser)=>{
  await page.goto(base+'/empty');
  const requests=[];
  page.on('response',r=>{
    const u=new URL(r.url());
    if(u.origin!==base&&r.ok())requests.push(u.host);
  });
  const result=await worker(page,base,inspect,['fresh','official','expanded']);
  assert.equal(result.observed.length,3);
  for(const t of result.observed){
    assert.equal(t.points,88);assert.equal(t.candidates,20);
    assert.equal(t.winners.length,3);assert.ok(t.cpp>100);
  }
  console.log(JSON.stringify({browser,requests,...result},null,2));
});
