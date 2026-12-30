// Run the published controller and both controls inside a real browser. Only
// the host sees the comparison file. The page computes the four fields itself.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL('lab/flow/',process.argv[2]||'http://127.0.0.1:4214/');
const wanted=(await readFile(new URL('./fields.csv',import.meta.url),'utf8'))
  .trimEnd().split('\n').slice(1).map(line=>line.split(','));
assert.equal(wanted.length,300);

const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined});
try{
  const page=await browser.newPage();
  console.log('Chromium',browser.version());
  await page.goto(new URL('style.css',base).href);
  const actual=await page.evaluate(async()=>{
    const {Pair,Basin}=await import('./engine.js');
    const solver=await WebAssembly.compile(await (await fetch('./mixing.wasm')).arrayBuffer());
    const hash=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))]
      .map(v=>v.toString(16).padStart(2,'0')).join('');
    const results={paper:[],constant:[],fast:[]};
    const n=102*102;
    const add=async (name,cavity)=>{
      const {action,fields,total,rewards}=cavity;
      results[name].push([action,rewards.at(-1),total,await hash(fields.subarray(0,n)),await hash(fields.subarray(n))]);
    };
    // Exercise the same generator and batches that the UI uses.
    const view=new Pair(solver,100);
    while(!view.done){
      view.line();
      if(view.event.line===7){
        await add('paper',view.paper);
        await add('constant',view.other);
      }
    }
    if(view.updates!==25000)throw Error('Wrong rollout length');
    const fast=new Basin(solver,1);
    for(let i=0;i<100;i++){
      fast.choose(i);
      fast.solve(250);
      fast.score();
      await add('fast',fast);
    }
    return results;
  });
  let delta=0,ret=0;
  for(const [name,s,a,r,total,c,uvp] of wanted){
    const row=actual[name][+s-1];
    assert.equal(row[0],+a,name+' action at step '+s);
    assert.equal(row[3],c,name+' concentration at step '+s);
    assert.equal(row[4],uvp,name+' velocity and pressure at step '+s);
    delta=Math.max(delta,Math.abs(row[1]-Number(r)));
    ret=Math.max(ret,Math.abs(row[2]-Number(total)));
    if(+s===100)console.log(name,'complete',row[2]);
  }
  console.log('300/300 fields matched, max reward difference',delta,'max score difference',ret);
  assert.ok(Math.max(delta,ret)<1e-12);
}finally{await browser.close()}
