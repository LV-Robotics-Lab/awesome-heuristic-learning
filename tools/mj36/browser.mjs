// Compare every action, reward and next observation. Only indices and policy
// names go into the tab. Digests and scores never enter the simulated world.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const ledger=JSON.parse(readFileSync(new URL('episodes.json',import.meta.url)));
const base=process.argv[2]||'http://127.0.0.1:4198/';
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true,
  args:['--enable-unsafe-swiftshader']});
try{
  const errors=[];
  console.log('Chromium',browser.version());
  const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:1280,height:940}});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('?control=cheetah&seed=100#envpool',base).href,{waitUntil:'domcontentloaded'});
  const ready=()=>page.waitForFunction(()=>document.querySelector('.robot-view')&&!document.querySelector('.toggle').disabled);
  await ready();
  assert.equal(await page.locator('.pool-scene select').inputValue(),'cheetah');
  const actual=await page.evaluate(async()=>{
    const {engine}=await import('./lab/vendor/mj36/index.js');
    const {race}=await import('./lab/envpool/cheetah.js');
    const [d,inputs]=await Promise.all([engine('cheetah'),fetch('./lab/envpool/cheetah.json').then(r=>r.json())]);
    const result=[];
    for(let seed=100;seed<=104;seed++)for(const policy of ['cpg','gallop']){
      const task=race(d,inputs,policy==='cpg');
      task.reset(seed);
      const bytes=new ArrayBuffer(1000*24*8),view=new DataView(bytes);
      let offset=0;
      while(!task.metrics().over){
        const it=task.tick();let last=it.next(),k=0;
        while(!last.done){
          if(last.value.line!==k++)throw Error('trace line');
          last=it.next();
        }
        if(k!==10||last.value!==task.metrics().over)throw Error('trace termination');
        const row=[...d.ctrl,task.metrics().reward,...d.qpos.slice(1),...d.qvel];
        for(const value of row){view.setFloat64(offset,value,true);offset+=8}
      }
      const digest=await crypto.subtle.digest('SHA-256',bytes);
      const sha256=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
      const {moves,score}=task.metrics();
      result.push({seed,policy,steps:moves,score,sha256});
    }
    return result;
  });
  for(const [i,row] of actual.entries()){
    console.log(row.seed,row.policy,row.score,row.sha256.slice(0,12));
    assert.deepEqual(row,ledger[i]);
  }
  assert.deepEqual(actual,ledger);
  const policy=page.locator('.pool-policy select'),start=page.locator('.stage-head .seed select');
  for(const row of ledger){
    if(await start.inputValue()!==String(row.seed))await start.selectOption(String(row.seed));
    if(await policy.inputValue()!==row.policy)await policy.selectOption(row.policy);
    await ready();
    assert.equal(await start.inputValue(),String(row.seed));
    const button=page.locator('.pool-finish');
    await button.click();await button.waitFor({state:'hidden'});
    const label=await page.locator('#lab .measure').first().innerText();
    assert(label.includes(row.score.toFixed(4)),label);
  }
  assert.deepEqual(errors,[]);
  console.log('10 full browser runs, 10,000 steps, 240,000 values matched');
}finally{await browser.close()}
