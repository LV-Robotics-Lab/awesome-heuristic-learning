import {start} from '../nero/chrome.mjs';
import assert from 'node:assert/strict';
import {join} from 'node:path';

const browser=await start();
try{
  const home=process.env.BASE||'http://127.0.0.1:4325/';
  const page=await browser.newPage({viewport:{width:1440,height:960}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log('error',e.message)});
  const el=s=>page.locator('.monobow '+s).first(),text=s=>el(s).innerText({timeout:3000});
  const shot=async name=>{
    if(!process.env.SHOTS)return;
    await page.waitForTimeout(350);
    await page.locator('.monobow').first().screenshot({path:join(process.env.SHOTS,name+'.png')});
  };
  const wait=async(s,str)=>{
    await page.waitForFunction(([s,str])=>document.querySelector('.monobow '+s)?.textContent.includes(str)||
      document.querySelector('.monobow .rv-wait small'),[s,str],{timeout:35000});
    if(await el('.rv-wait small').count())throw Error(await text('.rv-wait'));
  };
  for(const query of ['','?mbCase=test05&mbTake=1&mbCue=end']){
    await page.goto(home+query+'#monobow',{waitUntil:'domcontentloaded'});
    await wait('.mb-hits','100 / 100');
    assert.match(await page.locator('.blurb').first().innerText(),/A4/);
    assert.equal(await text('.mb-take.current'),'2 ✓');
  }
  await page.goto(home+'?mbTick=1#monobow',{waitUntil:'domcontentloaded'});
  await wait('.mb-time','0.001 s');
  await shot('first');
  await page.goto(home+'?mbCase=test05&mbCue=listen#monobow',{waitUntil:'domcontentloaded'});
  await wait('.mb-hits','55 / 100');
  await el('.stage').scrollIntoViewIfNeeded();
  assert.equal(await text('.mb-time'),'2.500 s');
  assert.equal(await text('.mb-status'),'Miss · retry');
  await shot('desktop');
  await el('.exec-button').click();
  const calls=await text('.exec-list');console.log(calls);
  assert.match(calls,/radiate/);assert.match(calls,/listen/);assert.match(calls,/transform/);
  await el('.exec-button').click();
  await el('[data-version=raw]').click();assert.match(await text('.rv-raw pre'),/def perform/);
  await el('[data-version=trace]').click();
  await el('.step').click();await wait('.mb-id','36');
  await el('.rv-end').click();await wait('.mb-hits','100 / 100');
  assert.equal(await text('.mb-status'),'Pass');
  await el('.mb-play').click();await wait('.mb-play','Stop');await el('.mb-play').click();
  await el('.mb-take').click();await wait('.mb-hits','55 / 100');
  await el('.mb-case').selectOption('fresh18');await el('.rv-end').click();
  await wait('.mb-status','Pass');assert.equal(await text('.mb-take.current'),'3 ✓');
  await el('.mb-mode').selectOption('top');await shot('top');
  await page.setViewportSize({width:390,height:844});
  await page.goto(home+'?lang=zh&mbCase=test05&mbTake=2&mbTick=1150#monobow',{waitUntil:'domcontentloaded'});
  await wait('.mb-time','1.150 s');
  await shot('mobile');
  await el('.mb-mode').selectOption('contact');await shot('contact');
  assert.equal(await el('.mb-hits').innerText(),'—');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);console.log('MonoBow checks passed');
}finally{await browser.close()}
