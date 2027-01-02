import {start} from '../nero/chrome.mjs';
import assert from 'node:assert/strict';
import {join} from 'node:path';

const browser=await start();
try{
  const home=process.env.BASE||'http://127.0.0.1:4325/';
  const page=await browser.newPage({viewport:{width:1440,height:960}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log('error',e.message)});
  if(process.env.HL_RACE)await page.route('**/media/sources/lsy-safe4-*',r=>r.fulfill({
    path:join(process.env.HL_RACE,r.request().url().split('/lsy-safe4-').at(-1).replace('plans-','plans/'))}));
  const el=s=>page.locator('.lsy-safe4 '+s).first(),text=s=>el(s).innerText({timeout:3000});
  const shot=async name=>{
    if(!process.env.SHOTS)return;
    await page.waitForTimeout(350);
    await page.locator('.lsy-safe4').first().screenshot({path:join(process.env.SHOTS,name+'.png')});
  };
  const wait=async(s,str)=>{
    await page.waitForFunction(([s,str])=>document.querySelector('.lsy-safe4 '+s)?.textContent.includes(str)||
      document.querySelector('.lsy-safe4 .rv-wait small'),[s,str],{timeout:35000});
    if(await el('.rv-wait small').count())throw Error(await text('.rv-wait'));
  };
  await page.goto(home+'?lsySeed=4001&lsyCue=change#lsy-safe4',{waitUntil:'domcontentloaded'});
  await wait('.watch','L116');
  await el('.stage').scrollIntoViewIfNeeded();
  console.log(await text('.lsy-time'),await text('.lsy-shift'));
  assert.equal(await text('.lsy-time'),'0.62 s');
  await shot('change');
  await el('.exec-button').click();
  const calls=await text('.exec-list');
  assert.match(calls,/refine/);assert.match(calls,/measure/);
  await el('.exec-button').click();
  await el('.step').click();await wait('.watch','L121');
  await el('.lsy-jump').click();await wait('.lsy-time','0.68 s');
  await el('.lsy-mode').selectOption('course');await shot('course');
  await el('[data-version=raw]').click();assert.match(await text('.rv-raw pre'),/class RacePolicy/);
  await el('[data-version=trace]').click();
  await el('.rv-end').click();await wait('.lsy-result','Finish');
  assert.equal(await text('.lsy-time'),'4.36 s');
  console.log('safe4',await text('.lsy-result'));
  await el('.exec-button').click();assert.match(await text('.exec-list'),/integrate/);await el('.exec-button').click();
  await el('.lsy-mode').selectOption('detail');
  await el('.lsy-plan').selectOption('ablate');
  await el('.rv-end').click();await wait('.lsy-result','Hit gate 2');
  assert.equal(await text('.lsy-time'),'1.88 s');
  console.log('ablate',await text('.lsy-result'));
  await shot('hit');
  await el('.lsy-jump').click();await wait('.lsy-time','0.62 s');
  await el('.lsy-mode').selectOption('fpv');await shot('fpv');
  await el('.lsy-plan').selectOption('race6');
  await el('.rv-end').click();await wait('.lsy-result','Finish');
  assert.equal(await text('.lsy-time'),'4.24 s');
  console.log('race6',await text('.lsy-result'));
  await el('.lsy-seed').selectOption('4005');
  await el('.rv-end').click();await wait('.lsy-result','Hit gate 3');
  console.log('race6 · 4005',await text('.lsy-result'));
  await page.setViewportSize({width:390,height:844});
  await page.goto(home+'?lang=zh&lsyPlan=ablate&lsySeed=4001&lsyCue=impact#lsy-safe4',{waitUntil:'domcontentloaded'});
  await wait('.lsy-result','撞门 2');
  await shot('mobile');
  assert(await page.evaluate(()=>['.stage-head','.lsy-data','.lsy-camera'].every(s=>{
    const e=document.querySelector('.lsy-safe4 '+s);return e.scrollWidth<=e.clientWidth+1})));
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
