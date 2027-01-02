import {start} from '../nero/chrome.mjs';
import assert from 'node:assert/strict';
import {join} from 'node:path';

const browser=await start();
try{
  const home=process.env.BASE||'http://127.0.0.1:4325/';
  const page=await browser.newPage({viewport:{width:1440,height:960}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log('error',e.message)});
  const el=s=>page.locator('.kori-recommend '+s).first(),text=s=>el(s).innerText({timeout:3000});
  const shot=async name=>{
    if(!process.env.SHOTS)return;
    await page.waitForTimeout(350);
    await page.locator('.kori-recommend').first().screenshot({path:join(process.env.SHOTS,name+'.png')});
  };
  const wait=async(s,str)=>{
    await page.waitForFunction(([s,str])=>document.querySelector('.kori-recommend '+s)?.textContent.includes(str)||
      document.querySelector('.kori-recommend .rv-wait small'),[s,str],{timeout:35000});
    if(await el('.rv-wait small').count())throw Error(await text('.rv-wait'));
  };
  const go=async query=>page.goto(home+query+'#kori-recommend',{waitUntil:'domcontentloaded'});
  await go('?recCue=change');
  await wait('.kr-num','798 /');
  assert.match(await text('.kr-forecast'),/Since #798/);
  await el('.kr-jumps button:nth-child(2)').click();
  await wait('.kr-num','816 /');
  await shot('desktop');
  await page.setViewportSize({width:320,height:860});await shot('small');
  await page.setViewportSize({width:1440,height:960});
  const original=await text('.kr-action');
  await el('.kr-flip').click();
  await wait('.kr-action','flipped');
  assert.equal(original.includes('skipped'),!(await text('.kr-action')).includes('skipped'));
  await el('.rv-end').click();
  await wait('.runstate','Complete');
  console.log('Flip',await text('.kr-clicks'),await text('.kr-update'));
  assert.match(await text('.kr-side'),/1963/);
  await el('.kr-flip').click();
  await wait('.kr-num','816 /');
  await el('.kr-jumps button:nth-child(3)').click(); await wait('.kr-num','818 /');
  await el('.rv-end').click();
  await wait('.runstate','Complete');
  assert.match(await text('.kr-clicks'),/1963/);assert.match(await text('.kr-side'),/1550/);
  await el('.rv-prev').click();
  await el('.step').click();
  await wait('.runstate','Complete');
  await el('[data-version="raw"]').click();
  assert.match(await text('.rv-raw pre'),/learner/);
  await el('[data-version="guide"]').click();
  assert.match(await text('.rv-guide'),/Weigh four/);
  await el('[data-version="trace"]').click();
  await el('.kr-policy').selectOption('Work');
  await wait('.kr-num','1 /');
  await el('.rv-end').click();
  await wait('.runstate','Complete');assert.match(await text('.kr-clicks'),/1550/);
  await el('.kr-cold').check();
  await wait('.kr-num','1 /');await el('.rv-end').click();await wait('.runstate','Complete');
  console.log('Cold',await text('.kr-clicks'));
  await el('.kr-world').selectOption('visible');
  await wait('.kr-forecast','falls');
  await el('.kr-seed').selectOption('61511');
  await wait('.kr-num','1 /');
  await page.setViewportSize({width:375,height:875});
  await go('?lang=zh&recSeed=61511&recWorld=visible&recPolicy=Ask2&recCue=end');
  await wait('.runstate','已完成');
  assert.match(await text('.kr-clicks'),/1267/);
  await shot('mobile');console.log(await text('.kr-clicks'));
  for(const width of [320,375,540,760,1100,1440]){
    await page.setViewportSize({width,height:900});
    await page.waitForTimeout(50);
    const overflow=await page.evaluate(()=>['.kr-wrap','.kr-grid','.kr-card','.stage-head','.kr-config','.kr-summary'].map(s=>{
      const el=document.querySelector('.kori-recommend '+s);return [el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight];
    }));
    assert.deepEqual(overflow,Array(6).fill([0,0]),'Layout overflow at '+width);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
