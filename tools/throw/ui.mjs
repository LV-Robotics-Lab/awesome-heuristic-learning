import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base='http://127.0.0.1:4291/',out]=process.argv.slice(2);
if(out)mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage({viewport:{width:1366,height:880},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  page.on('console',e=>{if(['warning','error'].includes(e.type()))console.log(e.text().slice(0,220))});
  page.on('response',res=>{if(res.status()>=400&&res.url().includes('/lab/'))errors.push(res.url())});
  const q=s=>page.locator('.bench '+s);
  const wait=async test=>page.waitForFunction(test);
  const click=s=>q(s).click();
  const snap=async n=>{if(out)await page.locator('.bench').screenshot({path:out+'/'+n+'.png'})};
  const ready=async()=>{
    await q('.step:enabled').waitFor();
    assert.equal(await q('.table-source').inputValue(),'one-miss');
    await q('.throw-tag').waitFor();
  };
  async function go(query){
    await page.goto(new URL(query+'#one-miss',base).href,{waitUntil:'domcontentloaded'});
    await ready();
  }
  await go('?lang=en');
  await snap('en-start');
  await click('.step');
  await wait(()=>document.querySelector('.listing .on')?.textContent.includes('drive.next()'));
  await click('.step');
  await wait(()=>document.querySelector('.listing .on')?.textContent.includes('plant.tick('));
  await click('.exec-button');
  assert.match(await q('.exec-list').textContent(),/Episode.step › Plant.tick › mj_step ×10/);
  await click('.exec-button');
  await click('.grasp-jump');
  await wait(()=>document.querySelector('.elapsed')?.textContent==='3.740 s');
  await snap('at-release');
  await click('.pool-finish');
  await wait(()=>document.querySelector('.throw-tag')?.textContent.includes('122.4 → 5.6 mm'));
  await snap('end');
  assert.match(await q('.listing').textContent(),/1.221/);
  await click('[data-version=raw]');
  assert.match(await q('.compact').textContent(),/function learnThrow/);
  await click('[data-version=trace]');
  await click('.reset');
  await wait(()=>document.querySelector('.elapsed')?.textContent==='0.000 s');
  await q('.table-task').selectOption('pair');
  await ready();
  assert.equal(await q('.table-layout').inputValue(),'12');
  assert.equal(await q('.table-revision').inputValue(),'after');
  await click('.pool-finish');
  await wait(()=>document.querySelector('.throw-tag')?.textContent.includes('0.9 mm'));
  await snap('pair');
  await q('.table-revision').selectOption('wait');
  await ready();
  await click('.pool-finish');
  await wait(()=>document.querySelector('.throw-tag')?.textContent.includes('130.3 mm'));
  await snap('wait');
  await click('[data-version=raw]');
  assert.match(await q('.compact').textContent(),/function waitAfterTrigger/);
  await click('[data-version=trace]');
  for(const width of [320,375,540,820,900,1024,1200,1600]){
    await page.setViewportSize({width,height:930});
    const bad=await page.evaluate(()=>{
      const errors=[];
      for(const s of ['.stage-head','.measure','.bench','.editor-head']){
        const node=document.querySelector('.bench '+s)||document.querySelector(s);
        if(node.scrollWidth>node.clientWidth+1)errors.push([s,node.scrollWidth,node.clientWidth]);
      }
      for(const s of ['.table-source','.table-task','.table-layout','.table-revision','.home','.grasp-jump']){
        const button=document.querySelector('.bench '+s),p=button.getBoundingClientRect();
        if(!p.width||!p.height||p.left<-1||p.right>window.innerWidth+1)errors.push(s);
      }
      return errors;
    });
    if(width===320||width===900)await snap('pair-'+width);
    assert.deepEqual(bad,[],width+' px');
  }
  await page.setViewportSize({width:390,height:844});
  await go('?lang=zh');
  await click('.grasp-jump');
  await wait(()=>document.querySelector('.elapsed')?.textContent==='3.740 s');
  await click('.toggle');
  await q('.throw-fit').waitFor();
  await page.waitForFunction(()=>document.querySelector('.throw-fit .chosen')?.textContent.includes('3.836'));
  await snap('fitting-zh');
  await wait(()=>document.querySelector('.throw-tag')?.textContent.includes('122.4 → 5.6 mm'));
  await snap('result-zh');
  assert.deepEqual(errors,[]);
  console.log('Throw, fit, retry, clock baseline, two-cup transfer, source, calls, reset and layout checks passed.');
}finally{await browser.close()}
