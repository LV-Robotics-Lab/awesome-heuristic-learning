// Online smoke test. Request the pinned GitHub sources just as the gallery does.
import {launch,worker} from './server.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const scenes=JSON.parse(readFileSync(new URL('../../docs/lab/promptpo/scenes.json',import.meta.url)));
process.env.PP_LIVE='1';
async function first(base,key){
  const {init}=await import(base+'/lab/promptpo/engine.js');
  const {run,info}=await init(new AbortController().signal,key);
  const status={};
  for(const rep of [1,5]){
    const it=run({rep,seed:0});
    it.requestStops(128);
    for(const e of it)if(e.cycleEnd){status[rep]=e.number[0];break}
  }
  return {bytes:info.meta.sizes,score:status};
}
await launch('.',async(page,base,browser)=>{
  await page.goto(base+'/empty');
  const results={},hosts={};
  page.on('response',r=>{
    const url=new URL(r.url());
    if(url.origin!==base&&r.ok())hosts[url.host]=(hosts[url.host]||0)+1;
  });
  const keys=process.argv.slice(2);
  for(const key of keys.length?keys:Object.keys(scenes)){
    assert.ok(Object.hasOwn(scenes,key));
    results[key]=await worker(page,base,first,key);
    assert.ok(Object.values(results[key].score).length===2);
    console.error('Verified',key);
  }
  console.log(JSON.stringify({browser,hosts,results},null,2));
});
