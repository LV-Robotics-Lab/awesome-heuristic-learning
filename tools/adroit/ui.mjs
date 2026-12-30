// Use the integrated demo and the real controls. No mocked worker responses.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {start} from './chrome.mjs';
const base=process.argv[2]||'http://127.0.0.1:8000/docs/';
const out=process.argv[3];
if(out)mkdirSync(out,{recursive:true});
const browser=await start();
try{
  const page=await browser.newPage({viewport:{width:1366,height:844},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('response',r=>{if(r.status()>=400&&r.url().includes('/lab/'))errors.push(r.status()+' '+r.url())});
  page.setDefaultTimeout(15000);
  const demo=page.locator('.bench.adroit');
  const item=selector=>demo.locator(selector);
  const click=selector=>item(selector).click();
  const watch=async (selector,text)=>page.waitForFunction(([q,value])=>document.querySelector('.bench.adroit '+q)?.textContent.includes(value),[selector,text]);
  const snap=async name=>{if(out)await demo.screenshot({path:join(out,name+'.png')})};
  async function ready(){
    await item('.adroit-state').waitFor();
    await watch('.elapsed','0.000');
    assert.equal(await item('.table-layout option').count(),64);
    assert.equal(await item('.table-source').inputValue(),'kori-adroit');
    assert.equal(await item('canvas.robot-view').count(),1);
  }
  async function trial(key,value){
    await item('.table-'+key).selectOption(value);
    await ready();
    assert.equal(new URL(page.url()).searchParams.get(key),value);
    assert.equal(await item('.table-'+key).inputValue(),value);
  }
  async function fit(width){
    await page.setViewportSize({width,height:844});
    await demo.scrollIntoViewIfNeeded();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const ok=await demo.evaluate(panel=>{
      const fits=e=>e.scrollWidth<=e.clientWidth+1;
      const r=s=>panel.querySelector(s).getBoundingClientRect();
      const left=r('.pool-finish'),middle=r('.adroit-jump'),right=r('.home');
      return [fits(document.documentElement),fits(panel),fits(panel.querySelector('.stage-head')),
        left.right<middle.left,middle.right<right.left,
        r('canvas').width>250,Math.abs(r('.viewport').width-r('canvas').width)<2];
    });
    assert.ok(ok.every(Boolean),'Overflow at '+width+' '+ok);
  }
  async function finish(hits,first,ok){
    await click('.pool-finish');
    await watch('.elapsed','2.000');
    const values=await item('.measure b').allTextContents();
    assert.equal(values[1],first<0?'–':String(first));
    assert.match(values[2],ok?/Pass|成功/:/Miss|未达标/);
    const status=await item('.adroit-state').innerText();
    assert.ok(status.includes(' '+hits+' '),JSON.stringify({hits,status}));
    assert.equal(await item('.adroit-state.reached').count(),Number(ok));
    assert.equal(await item('.step').isDisabled(),true);
    assert.doesNotMatch(await item('.measure').innerText(),/NaN|Infinity/);
  }
  for(const lang of ['en','zh']){
    await page.goto(base+'?task=relocate&layout=7&revision=steady&lang='+lang+'#kori-adroit');
    await ready();
    for(const width of [320,390,834,1366]){
      await fit(width);
      await snap('start-'+lang+'-'+width);
    }
    await click('.step');await watch('.watch output','mm');
    await click('[data-version=raw]');
    await click('.step');await watch('.watch output','relocate.py · L16');
    const original=await item('.compact').textContent();
    assert.match(original,/class Relocate/);assert.match(original,/def finger\(/);
    assert.ok(await page.evaluate(()=>CSS.highlights?.get('piper-current')?.size===1));
    await click('.step');await watch('.watch output','relocate.py · L17');
    await snap('raw-'+lang);
    await click('[data-version=guide]');
    assert.match(await item('.guide-text').innerText(),lang==='en'?/lift/i:/抬手/);
    await click('[data-version=trace]');
    await click('.adroit-jump');await item('.adroit-jump').waitFor({state:'hidden'});
    const paused=await item('.elapsed').innerText();
    assert.equal(paused,'0.620 s');
    await page.waitForTimeout(180);
    assert.equal(await item('.elapsed').innerText(),paused);
    await snap('grip-'+lang);
    await finish(118,83,true);
    await snap('steady-'+lang);
    await click('.exec-button');
    const calls=await item('.exec-list').innerText();
    assert.equal((calls.match(/› finger/g)||[]).length,3);
    assert.match(calls,/mj_step\s*×\s*5/);
    assert.match(calls,/Relocate\.__call__/);
    assert.doesNotMatch(calls,/NaN|Infinity/);
    await snap('calls-'+lang);
    await click('.exec-button');
    await click('.reset');await ready();
    await click('.toggle');
    await page.waitForFunction(()=>parseFloat(document.querySelector('.adroit .elapsed').textContent)>.03);
    await click('.toggle');await page.waitForTimeout(150);
    const time=await item('.elapsed').innerText();
    await page.waitForTimeout(160);
    assert.equal(await item('.elapsed').innerText(),time);
    assert.ok(parseFloat(time)>0&&parseFloat(time)<2);
    await click('.reset');await ready();
    await trial('revision','feedback');await finish(91,83,false);
    await snap('slip-'+lang);
    await trial('revision','center');await finish(0,-1,false);
    await trial('task','hammer');
    assert.equal(await item('.table-layout').inputValue(),'2');
    for(const width of [320,390,834,1366]){
      await fit(width);
      await snap('hammer-'+lang+'-'+width);
    }
    await click('.adroit-jump');await watch('.elapsed','0.560');
    await snap('swing-'+lang);
    await finish(123,78,true);
    await snap('strike-'+lang);
    await click('.exec-button');
    const trail=await item('.exec-list').innerText();
    assert.equal((trail.match(/› finger/g)||[]).length,1);assert.match(trail,/Hammer\.__call__/);
    await click('.exec-button');
    await trial('revision','pulse');
    assert.equal(await item('.program-size').innerText(),'286 B');
    for(const width of [320,390,834,1366])await fit(width);
    await click('.step');await watch('.watch output','mm');
    await click('[data-version=raw]');
    await click('.step');await watch('.watch output','f.py · L2');
    assert.match(await item('.compact').textContent(),/def f\(t,x\)/);
    const mark=await page.evaluate(()=>[...CSS.highlights.get('piper-current')].map(r=>r.toString()));
    assert.equal(mark.length,1);
    assert.match(mark[0],/tanh/);assert.doesNotMatch(mark[0],/return/);
    await snap('pulse-source-'+lang);
    await click('[data-version=trace]');
    await click('.adroit-jump');await watch('.elapsed','1.150');
    await snap('pulse-swing-'+lang);
    await finish(60,141,true);
    await click('.exec-button');
    assert.match(await item('.exec-list').innerText(),/math\.tanh\s*×\s*5/);
    await click('.exec-button');
    await page.locator('.check-toggle').click();
    assert.match(await page.locator('#run-checks').innerText(),/1,024/);
    await page.locator('.check-toggle').click();
    await trial('revision','fixed');await finish(0,-1,false);
    await trial('layout','1');await finish(123,78,true);
    await trial('task','relocate');
    assert.equal(await item('.table-layout').inputValue(),'7');
    await page.locator('.check-toggle').click();
    assert.match(await page.locator('#run-checks').innerText(),/64,000/);
    console.log(lang,'passes two tasks, six revisions, pause, step, branches, Python highlights and four widths');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
