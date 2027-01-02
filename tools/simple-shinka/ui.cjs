const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');

async function run(){
  const b=await chromium.launch({channel:'chrome'});
  try{
    const p=await b.newPage();
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(30000);
    const base=new URL(process.argv[2]||'http://localhost:4322/');
    const click=q=>p.locator('.bench '+q).first().click();
    const sels=p.locator('.cl-controls select');
    const version=sels.nth(1),seed=sels.nth(2);
    const check=async()=>{
      const sizes=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('.cl-controls,.stage,.editor,.cl-legend')]
        .map(x=>x.scrollWidth-x.clientWidth));
      assert(sizes.length>=5&&sizes.every(n=>n<=1),JSON.stringify(sizes));
    };
    const expected=readFileSync(__dirname+'/results.csv','utf8').trim().split('\n').slice(1).map(s=>s.split(','));
    for(const w of [1360,345]){
      await p.setViewportSize({width:w,height:900});
      base.search='?env=walker&policy=simple-shinka&start=0'+(w===345?'&lang=zh':'');
      base.hash='classic';
      await p.goto(base.href,{waitUntil:'domcontentloaded'});
      await p.waitForSelector('.ss-panel');
      await click('.toggle');
      await click('.step');await click('.step');await check();
      await click('.exec-button');await check();await click('.exec-button');
      await click('[data-version=raw]');
      assert((await p.locator('.bench').first().innerText()).includes('def main(obs:'));
      await click('[data-version=guide]');await check();await click('[data-version=trace]');
      for(const [id,nativeSteps,,,nativeReturn,,,standard] of expected){
        if(id!=='0')await seed.selectOption(id);
        await click('.ss-panel button');
        const score=async()=>Number(await p.locator('.classic').getAttribute('data-score'));
        assert(Math.abs(await score()-Number(standard))<1e-8);
        await click('.cl-legend button');
        assert.equal(await p.locator('.classic').getAttribute('data-outcome'),'finish');
        assert((await p.locator('.cl-event').innerText()).includes(nativeSteps));
        assert(Math.abs(await score()-Number(nativeReturn))<1e-8);
        console.log(w,id,nativeSteps,await score());await check();
      }
      await version.selectOption({index:0});
      assert(!await p.locator('.ss-panel').isVisible());
      await version.selectOption('simple-shinka');
      await version.selectOption('gym');
      await p.waitForSelector('.kw-motors:not(.ss-panel):not([hidden])');
      await version.selectOption('simple-shinka');
      assert.equal(await seed.inputValue(),'2');
      await check();
    }
    assert.deepEqual(errors,[]);
  }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
