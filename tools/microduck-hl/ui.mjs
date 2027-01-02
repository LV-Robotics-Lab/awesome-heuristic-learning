import {start} from '../nero/chrome.mjs';
import assert from 'node:assert/strict';

const browser=await start();
try{
  const page=await browser.newPage({viewport:{width:1450,height:950}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,160))});
  if(process.env.CONSTANTS)await page.route('**/night01_main/constants.bin*',r=>r.fulfill({
    headers:{'Access-Control-Allow-Origin':'*'},path:process.env.CONSTANTS,contentType:'application/octet-stream'}));
  const home=process.env.BASE||'http://127.0.0.1:4325/';
  const el=s=>page.locator('.microduck-hl '+s).first(),label=s=>el(s).innerText({timeout:2500});
  await page.goto(home+'?mhTick=100#microduck-hl',{waitUntil:'domcontentloaded'});
  try{
    await page.waitForFunction(()=>document.querySelector('.mh-time')?.textContent==='2.00 s',null,{timeout:60000});
    await el('.stage').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    if(process.env.SHOTS)await page.locator('.microduck-hl').screenshot({path:process.env.SHOTS+'/duck.png'});
    console.log('start',await label('.mh-time'),await label('.mh-grade'),await label('.rv-count'));
    await el('.exec-button').click();
    const calls=await label('.exec-list');
    console.log(calls.slice(0,240));assert.match(calls,/nearest/);assert.match(calls,/mj_step/);
    await el('.exec-button').click();await el('.step').click();
    await page.waitForTimeout(100);
    console.log('step',await label('.watch'));
    await page.locator('.check-toggle').first().click();
    assert.ok(await page.locator('#run-checks').isVisible());
    await page.locator('.check-toggle').first().click();
    await el('.rv-end').click();
    await page.waitForFunction(()=>document.querySelector('.mh-grade')?.dataset.state==='pass',null,{timeout:15000});
    console.log('finished',await label('.mh-time'),await label('.mh-grade'));
    await el('.mh-eye').selectOption('feet');
    await el('.reset').click();await el('.mh-push').selectOption('0.9');
    await page.waitForFunction(()=>document.querySelector('.mh-time')?.textContent?.startsWith('0.'));
    await el('.toggle').click();
    await el('[data-version="raw"]').click();
    assert.match(await label('.rv-raw pre'),/rollout/);
    await el('[data-version="guide"]').click();
    assert.match(await label('.rv-guide'),/IMU/);
    await el('[data-version="trace"]').click();
    await page.setViewportSize({width:390,height:844});
    await el('.mh-eye').selectOption('track');await el('.mh-push').selectOption('0');
    await el('.mh-run').selectOption('r004852');
    await page.waitForFunction(()=>document.querySelector('.mh-time')?.textContent?.startsWith('1.'));
    await el('.toggle').click();
    if(process.env.SHOTS)await el('.stage').screenshot({path:process.env.SHOTS+'/duck-phone.png'});
    assert.ok(page.url().includes('mhCase=r004852'));
    await el('.rv-end').click();
    await page.waitForFunction(()=>document.querySelector('.mh-grade')?.dataset.state==='fail',null,{timeout:30000});
    console.log('mobile',await label('.mh-grade'),await label('.mh-time'),await label('.mh-archive'));
    assert.match(await label('.mh-grade'),/heading/);
    assert.deepEqual(errors,[]);
  }catch(e){
    console.warn(await page.locator('.rv-wait').first().textContent({timeout:2000}).catch(()=>''),errors);throw e;
  }
}finally{await browser.close()}
