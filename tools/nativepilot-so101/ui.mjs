import {start} from '../nero/chrome.mjs';
import assert from 'node:assert/strict';
import {join} from 'node:path';

const browser=await start();
try{
  const home=process.env.BASE||'http://127.0.0.1:4325/';
  const page=await browser.newPage({viewport:{width:1440,height:960}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log('error',e.message)});
  const el=s=>page.locator('.nativepilot-so101 '+s).first(),text=s=>el(s).innerText({timeout:3000});
  const shot=async name=>{
    if(!process.env.SHOTS)return;
    await page.waitForTimeout(350);
    await page.locator('.nativepilot-so101').first().screenshot({path:join(process.env.SHOTS,name+'.png')});
  };
  const wait=async(s,str)=>{
    await page.waitForFunction(([s,str])=>document.querySelector('.nativepilot-so101 '+s)?.textContent.includes(str)||
      document.querySelector('.nativepilot-so101 .rv-wait small'),[s,str],{timeout:35000});
    if(await el('.rv-wait small').count())throw Error(await text('.rv-wait'));
  };
  const go=async query=>page.goto(home+query+'#nativepilot-so101',{waitUntil:'domcontentloaded'});
  await go('?npSeed=1&npCue=carry');
  await wait('.np101-stage','Carry');
  await el('.stage').scrollIntoViewIfNeeded();await shot('carry');
  assert.match(await page.locator('.blurb').innerText(),/NativePilot/);
  await el('.step').click();await wait('.watch','L28');
  await el('.exec-button').click();const calls=await text('.exec-list');
  assert.match(calls,/mj_jacSite/);assert.match(calls,/ik_step_topdown/);
  await el('.exec-button').click();
  await el('[data-version=raw]').click();assert.match(await text('.rv-raw pre'),/so101_policy/);
  await el('[data-version=trace]').click();
  await el('.rv-end').click();await wait('.np101-stage','Pass');
  assert.equal(await text('.np101-settle'),'Hold 5 / 5');await shot('end');
  await el('.np101-jumps button').click();await wait('.np101-stage','Lift');
  await el('.np101-mode').selectOption('grip');await shot('grip');
  await el('.np101-seed').selectOption('25');await el('.rv-end').click();await wait('.np101-stage','Time limit');
  assert.equal(await text('.np101-time'),'6.00 s');
  await el('.np101-mode').selectOption('top');await shot('fail');
  await el('.np101-seed').selectOption('0');await el('.rv-end').click();await wait('.np101-stage','Pass');
  await page.setViewportSize({width:390,height:844});
  await go('?lang=zh&npSeed=27&npCue=place');await wait('.np101-stage','放下');await shot('mobile');
  await el('.rv-end').click();await wait('.np101-stage','通过');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);console.log('UI passed');
}finally{await browser.close()}
