// Exercise the two photo inputs without exposing their labels to Python.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4214/';
const pairs=JSON.parse(await readFile(new URL('../../docs/lab/hlimage/examples.json',import.meta.url),'utf8'));
const expected={fruit:691,animals:784,vehicles:822,forest:855,ocean:1230,orange:1081};
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,headless:true});
try{
  const page=await browser.newPage({viewport:{width:1420,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const bench=page.locator('.bench.hlimage');
  const btn=selector=>bench.locator(selector);
  const done=async()=>{
    await page.waitForFunction(()=>!!document.querySelector('.hi-review:not([hidden]),.hi-summary[title]:not([title=""])'),null,{timeout:300000});
    assert.equal((await btn('.hi-summary').getAttribute('title'))||'','');
  };
  const assertReady=async()=>{
    await bench.locator('.toggle:enabled').waitFor({timeout:70000});
    assert.equal((await btn('.hi-summary').getAttribute('title'))||'','');
    assert.equal(await page.locator('.lab-tabs a[aria-current]').getAttribute('href'),'#cifar100');
    assert.equal(await page.locator('.lab-tabs a[href="#cifar100"]').count(),1);
    assert.equal(await page.locator('.lab-tabs a[href="#hlimage"]').count(),0);
  };
  const fit=async width=>{
    await page.setViewportSize({width,height:900});
    assert.deepEqual(await bench.evaluate(el=>[...el.querySelectorAll(
      '.stage-head,.hi-content,.hi-photo,.hi-action,.hi-readout,.editor-head,.hi-trace,.tools,.hi-rule'
    )].filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+1).map(x=>x.className)),[],String(width));
  };
  await page.goto(new URL('#hlimage',base).href,{waitUntil:'domcontentloaded'});
  await assertReady();
  for(const width of [320,375,820,821,1024,1440])await fit(width);
  await btn('.step').click();
  await bench.locator('.hi-trace .on, .hi-summary[title]:not([title=""])').first().waitFor({timeout:300000});
  assert.equal((await btn('.hi-summary').getAttribute('title'))||'','');
  if(await btn('.hi-review').isHidden()){
    const first=await btn('.hi-trace .on b').textContent();
    await btn('.step').click();
    await page.waitForFunction(first=>document.querySelector('.hi-trace .on b').textContent!==first,first);
    assert.equal(await btn('.runstate').textContent(),'Paused');
    await btn('.toggle').click();
  }
  for(const [name,line] of Object.entries(expected)){
    if(name!=='fruit'){
      await btn('.hi-pair').selectOption(name);
      await assertReady();
      await btn('.toggle').click();
    }
    await done();
    const [training,validation]=[pairs[name].train,pairs[name].val].map(r=>r.truth.replaceAll('_',' '));
    assert.deepEqual(await btn('.hi-before').allTextContents(),[validation,validation]);
    assert.deepEqual(await btn('.hi-final').allTextContents(),[training,training]);
    assert.equal(await btn('.hi-right').count(),1);
    assert.equal(await btn('.hi-wrong').count(),1);
    await btn('.hi-summary button').click();
    assert.equal(await btn('.hi-values code').count(),2);
    await btn('.hi-values button').first().click();
    assert.equal(await btn('.hi-trace .on b').textContent(),String(line));
    assert.equal(await btn('.runstate').textContent(),'Reviewing');
    assert.equal(await btn('.hi-verdict').first().textContent(),'Before line '+line);
    await btn('.step').click();
    assert.equal(await btn('.hi-final').first().textContent(),training);
    console.log(name,'both labels and branch',line);
  }
  await btn('[data-view=source]').click();
  assert.ok((await btn('.hi-code').textContent()).includes('dwr > 0.6686'));
  await btn('.reset').click();
  assert.equal(await btn('.hi-review').isVisible(),false);
  assert.equal(await btn('.hi-photo .hi-final').first().textContent(),'—');
  await btn('.image-picker').selectOption('cifar100');
  await page.locator('.cf-photo').waitFor();
  assert.equal(new URL(page.url()).searchParams.has('pair'),false);
  await page.locator('.image-picker').selectOption('hlimage');
  await assertReady();
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
}
