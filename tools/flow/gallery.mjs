// HP_BROWSER=chrome node tools/flow/gallery.mjs [site URL]
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4214/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,headless:true});
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('#flow',base).href,{waitUntil:'domcontentloaded'});
  const frame=page.locator('.bench.mx'),q=s=>frame.locator(s);
  const waitFor=async (sel,text)=>page.waitForFunction(
    ([s,t])=>document.querySelector('.bench.mx '+s)?.textContent===t,[sel,text],{timeout:85000});
  const inspect=async i=>{
    await q('.statement').nth(i-1).click();
    await waitFor('.mx-read b','Line '+i);
    return q('.mx-read output').textContent();
  };
  const fit=async (width,height=850)=>{
    await page.setViewportSize({width,height});
    const bad=await frame.evaluate(el=>{
      const errors=[];
      if(document.documentElement.scrollWidth>innerWidth+1)errors.push('page');
      for(const e of el.querySelectorAll('.stage,.mx-stage,.mx-boxes,.mx-head,.mx-pair,.mx-results,.mx-repeat,.mx-read,.tools,.editor-head,.listing,.mx-total,.mx-error')){
        if(e.clientWidth&&e.scrollWidth>e.clientWidth+2)errors.push(e.className);
      }
      for(const c of el.querySelectorAll('canvas')){
        if(Math.min(c.clientWidth,c.clientHeight)<116||getComputedStyle(c).objectFit!=='contain')errors.push('tank');
      }
      const legend=el.querySelector('.mx-legend').getBoundingClientRect();
      const foot=el.querySelector('.measure').getBoundingClientRect();
      for(const c of el.querySelectorAll('canvas')){
        if(c.getBoundingClientRect().bottom>legend.top+.5)errors.push('canvas covers legend');
      }
      for(const field of el.querySelectorAll('.mx-error,.mx-total')){
        const r=field.getBoundingClientRect();
        if(r.top<legend.bottom-.5||r.bottom>foot.top+.5)errors.push('metrics overlap');
      }
      return errors;
    });
    assert.deepEqual(bad,[],String(width));
  };
  await waitFor('.runstate','Paused');
  const hashes=()=>q('canvas').evaluateAll(cc=>cc[0].toDataURL()===cc[1].toDataURL());
  assert.ok(await hashes());
  for(const [i,s] of ['word = (1, 2)','D = 4','score = 0','t = 0','k = 0','a = 1','r = −0.358','score = −0.358'].entries()){
    await q('.step').click();
    await waitFor('.mx-read b','Line '+(i+1));
    assert.equal(await q('.mx-read output').textContent(),s);
  }
  assert.equal(await q('.elapsed').textContent(),'0.50 s / 50 s');
  await q('.speed select').selectOption('4');
  await q('.toggle').click();
  await page.waitForFunction(()=>parseInt(document.querySelector('.mx .measure b').textContent)>=11);
  await q('.toggle').click();
  assert.equal(await hashes(),false);
  for (const width of [320,375,600,820,821,1000,1366])await fit(width);
  await fit(1140,704);
  await q('.enlarge').click();
  await fit(1140,704);
  await fit(375,810);
  await fit(1366);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.mx.expanded').count(),0);
  for(const [compare,score] of [['100','−17.493'],['1','−13.372']]){
    if(compare==='1'){
      await q('.mx-head select').selectOption(compare);
      await waitFor('.runstate','Running');
      assert.equal(new URL(page.url()).searchParams.get('compare'),'fast');
    }
    await q('.mx-end').click();
    await waitFor('.runstate','Finished');
    assert.equal(await q('.measure b').textContent(),'100 / 100');
    assert.deepEqual(await q('.mx-total b').allTextContents(),['−7.425',score]);
    assert.equal(await inspect(2),'D = 4');
    assert.equal(await inspect(4),'t = 99');
    assert.equal(await inspect(6),'a = 1');
    assert.equal(await inspect(8),'score = −7.425');
    assert.equal(await q('.step').isDisabled(),true);
    console.log('Finished',compare,score);
  }
  await q('.reset').click();
  await waitFor('.runstate','Paused');
  assert.equal(await hashes(),true);
  assert.equal(await inspect(2),'—');
  await q('[data-mode=guide]').click();
  assert.equal(await q('.mx-guide p').count(),8);
  await q('[data-mode=paper]').click();
  assert.equal(await q('.mx-paper a').first().getAttribute('href'),'https://arxiv.org/html/2607.11565v1#alg13');
  await q('.step').click();
  await waitFor('.mx-read b','Line 1');
  assert.ok(await q('.listing').isVisible());
  await page.locator('.lab-note .notes').click();
  await page.locator('dialog[open]').waitFor();
  await page.keyboard.press('Escape');
  await page.goto(new URL('?lang=zh&compare=fast#flow',base).href,{waitUntil:'domcontentloaded'});
  await waitFor('.runstate','已暂停');
  assert.equal(await q('.mx-head select').inputValue(),'1');
  for(const width of [1366,821,375,320])await fit(width);
  await fit(1140,704);
  await page.locator('.lab-tabs a[href$="#tanks"]').first().click();
  await frame.waitFor({state:'detached'});
  assert.equal(new URL(page.url()).searchParams.has('compare'),false);
  assert.deepEqual(errors,[]);
  console.log('Both languages, line values, comparison, resize and navigation passed.');
}finally{await browser.close()}
