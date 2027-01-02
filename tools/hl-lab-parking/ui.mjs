import {start} from '../nero/chrome.mjs';
import assert from 'node:assert/strict';

const browser=await start();
try{
  const p=await browser.newPage({viewport:{width:1450,height:970}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.stack.slice(0,500)));
  p.on('console',c=>c.type()==='error'&&console.log(c.text().slice(0,160)));
  p.on('response',r=>r.url().includes('487edc.zip')&&console.log(r.status(),r.url().slice(0,65)));
  if(process.env.ZIP)await p.route('**/sessions/chrono_parallel_parking/*.zip*',r=>r.fulfill({
    headers:{'Access-Control-Allow-Origin':'*'},path:process.env.ZIP,contentType:'application/zip'}));
  const home=process.env.BASE||'http://127.0.0.1:4322/';
  const get=s=>p.locator('.hl-lab-parking '+s).first(),label=s=>get(s).innerText({timeout:2500});
  await p.goto(home+'?parkTick=45#hl-lab-parking',{waitUntil:'domcontentloaded'});
  try{
    await p.waitForFunction(()=>document.querySelector('.pk-time')?.textContent?.startsWith('4.5'),null,{timeout:47000});
    await get('.stage').scrollIntoViewIfNeeded();
    if(process.env.SHOTS)await p.locator('.hl-lab-parking').screenshot({path:'park.png'});
    console.log('start',await label('.pk-time'),await label('.pk-result'),await label('.rv-count'));
    await get('.exec-button').click();await p.waitForTimeout(180);
    const trace=await label('.exec-list');assert.match(trace,/act/);assert.match(trace,/Sedan/);
    console.log(trace.slice(0,380));
    await get('.exec-button').click();await get('.step').click();await p.waitForTimeout(120);
    console.log('step',await label('.rv-count'));
    await p.locator('.check-toggle').first().click();
    assert.ok(await p.locator('#run-checks').isVisible());
    await p.locator('.check-toggle').first().click();
    await get('.rv-end').click();
    await p.waitForFunction(()=>document.querySelector('.pk-result')?.textContent?.includes('75.59'),null,{timeout:15000});
    console.log('finished',await label('.pk-time'),await label('.pk-result'));
    if(process.env.SHOTS)await get('.stage').screenshot({path:'park-end.png'});
    await get('.pk-cam').selectOption('wheel');
    await get('.reset').click();
    await get('.pk-round').selectOption('first');
    await p.waitForFunction(()=>document.querySelector('.pk-time')?.textContent?.startsWith('0.'));
    await get('.toggle').click();
    assert.match(await label('.program-size'),/3,557/);
    await get('[data-version="raw"]').click();
    assert.match(await label('.rv-raw pre'),/def act/);
    await get('[data-version="guide"]').click();
    assert.match(await label('.rv-guide'),/steering/);
    await get('[data-version="trace"]').click();
    await p.setViewportSize({width:390,height:844});
    await get('.pk-round').selectOption('final');
    await get('.pk-run').selectOption('80000');
    await get('.pk-input input').focus();await p.keyboard.press('ArrowRight');
    await p.waitForFunction(()=>document.querySelector('.pk-time')?.textContent?.startsWith('1.'));
    await get('.toggle').click();
    assert.ok(p.url().includes('parkHeading=1'));
    for(const s of ['.stage-head','.pk-input','.pk-board','.measure','.editor-head']){
      assert.ok(await get(s).evaluate(el=>el.scrollWidth<=el.clientWidth+2),s);
    }
    if(process.env.SHOTS)await get('.stage').screenshot({path:'park-mob.png'});
    console.log('mobile',await label('.pk-time'),await label('.pk-result'));
    await get('.parking-title').selectOption('highway');await p.waitForTimeout(180);
    assert.ok(p.url().endsWith('#drive'));
    assert.deepEqual(errors,[]);
  }catch(e){
    console.log('failure',p.url(),(await p.locator('.rv-wait').allTextContents()).join('').slice(0,250));
    throw e;
  }
}finally{await browser.close()}
