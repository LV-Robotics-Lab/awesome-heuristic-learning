// Test the visible control panel first, then reproduce the complete numerical
// transcript through the same modules. No reference data enters the page.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
const ledger=read('episodes.json'),digests=read('hashes.json');
const base=process.argv[2]||'http://127.0.0.1:4198/';
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true,
  args:['--enable-unsafe-swiftshader']});
try{
  const errors=[];
  console.log('Chromium',browser.version());
  const page=await browser.newPage({reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('?env=walker&policy=gait2&start=1025#classic',base).href);
  await page.locator('.cl-physical').waitFor();
  const controls=page.locator('.cl-controls select');
  assert.equal(await controls.nth(1).inputValue(),'gait2');
  assert.equal(await controls.nth(2).inputValue(),'1025');
  for(const [key,reference] of Object.entries(ledger)){
    const [env,version]=key.split('-');
    await controls.first().selectOption(env);
    await controls.nth(1).selectOption(version);
    const rows=await page.evaluate(()=>{
      const seed=document.querySelectorAll('.cl-controls select')[2];
      return Array.from(seed.options).reverse().map(option=>{
        seed.value=option.value;
        seed.dispatchEvent(new Event('change'));
        document.querySelector('.cl-legend button').click();
        const count=parseInt(document.querySelector('.stage-head .elapsed').textContent);
        const {score,outcome}=document.querySelector('.classic').dataset;
        const display=document.querySelector('.measure span:last-child b').textContent;
        if(!outcome||display!==Number(score).toFixed(2))throw Error('Unfinished or stale readout');
        return [count,Number(score)];
      }).reverse();
    });
    assert.deepEqual(rows,reference);
    console.log(key,rows.length,'returns and lengths, mean',rows.reduce((s,a)=>s+a[1],0)/rows.length);
  }
  const results=await page.evaluate(async()=>{
    const {boxEngine,tickBox}=await import('./lab/classic/box/index.js');
    const {trials}=await import('./lab/classic/box/parameters.js');
    const kernel=await boxEngine();
    const hashes={};
    for(const [key,versions] of Object.entries(trials)){
      const walking=key==='walker';
      for(const id of Object.keys(versions)){
        const log=new Float64Array((walking?1600*29:1000*10)*50);
        let n=0;
        for(let i=0;i<50;++i){
          const env=kernel.reset(key,id,i);
          while(!env.done){
            for(const event of tickBox(env,id)){}
            if(walking){log.set(env.action,n);n+=4}
            else log[n++]=env.action;
            log.set(env.state,n);
            n+=env.state.length;
            log[n++]=env.reward;
          }
        }
        const digest=await crypto.subtle.digest('SHA-256',log.subarray(0,n));
        hashes[key+'-'+id]=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
      }
    }
    kernel.dispose();
    return hashes;
  });
  assert.deepEqual(results,digests);
  console.log('Full Python and Chrome trace hashes agree for all',Object.keys(results).length,'policies');
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
