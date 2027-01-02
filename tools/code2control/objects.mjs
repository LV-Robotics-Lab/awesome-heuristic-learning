import {start} from '../nero/chrome.mjs';
import assert from 'node:assert/strict';
const browser=await start(),base=process.env.BASE||'http://127.0.0.1:4322/';
const errors=[];
try{
  for(const [lang,width] of [['en',1390],['zh',375]]){
    const p=await browser.newPage({viewport:{width,height:930},reducedMotion:'reduce'});
    p.setDefaultTimeout(90000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    const L=s=>p.locator('.c2-bench '+s);
    const snap=async name=>{
      if(process.env.SNAP)await p.locator('.c2-bench').screenshot({path:process.env.SNAP+lang+'-'+name+'.png'});
    };
    async function control(s,v){
      const item=L('.c2-'+s);
      await item.selectOption(v);
      await p.waitForFunction(([s,v])=>document.querySelector('.c2-'+s)?.value===v&&
        document.querySelector('.c2-bench .step')?.disabled===false,[s,v]);
    }
    await p.goto(new URL('?lang='+lang+'&c2Skill=bulb#code2control',base).href,{waitUntil:'domcontentloaded'});
    await L('.c2-skill').waitFor();
    await L('.reset').click();
    assert.equal(await L('.c2-skill option').count(),8);
    await snap('bulb');
    for(let i=0;i<4;i++)await L('.step').click();
    await p.waitForTimeout(250);
    await snap('trace');
    await L('.pool-finish').click();
    await L('.c2-status.outcome').waitFor();
    assert.equal(await L('.c2-status').textContent(),lang==='zh'?'通过':'Pass');
    await snap('free');
    await control('skill','cube');
    await L('.reset').click();
    assert(await L('.c2-policy').isDisabled());
    await L('[data-version="guide"]').click();
    await snap('cube');
    await L('[data-version="trace"]').click();
    await L('.toggle').click();
    await p.waitForTimeout(5000);
    await snap('grip');
    await control('skill','bulb_thin');
    assert(await L('.c2-policy').isEnabled());
    await control('policy','open_loop');
    await control('seed','2');
    await control('world','mismatch_late');
    await L('.reset').click();
    await L('[data-version="raw"]').click();
    await snap('changed');
    assert.deepEqual(errors,[]);
    console.log('OK',lang);
    await p.close();
  }
}finally{await browser.close()}
