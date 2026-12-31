// Page integration tests. Only the reviewed opening and PR 22 sources are intercepted.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';

const [site,upstream,mode='main']=process.argv.slice(2),origin=new URL(site).origin;
assert(['127.0.0.1','localhost'].includes(new URL(site).hostname));
const folder=process.env.SCREENSHOTS;
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking','--disable-sync','--disable-extensions','--renderer-process-limit=1','--num-raster-threads=1','--disk-cache-size=1','--no-first-run']});
let page;
const errors=[],log=[];
try{
  const context=await browser.newContext({viewport:{width:1430,height:940},serviceWorkers:'block',reducedMotion:'reduce'});
  const targets= /\/(1000b|365b)\.py(\.txt)?$/;
  await context.route('**/*',r=>{
    const u=new URL(r.request().url()),file=u.pathname.match(targets)?.[1];
    if(file&&mode==='bad')return r.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},body:'invalid'});
    if(u.origin!==origin)return r.abort();
    if(file&&u.pathname.startsWith('/media/sources/'))
      return r.fulfill({contentType:'text/plain',body:readFileSync(join(upstream,file+'.py'))});
    return r.continue();
  });
  page=await context.newPage();
  page.on('console',m=>{if(['error','warning'].includes(m.type()))log.push(m.text().slice(0,320))});
  page.on('response',r=>{if(r.status()>=400)console.error('HTTP',r.status(),r.url().slice(-140))});
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message,e.stack.slice(0,300))});
  page.setDefaultTimeout(38000);
  const $=s=>page.locator('.bench '+s);
  const ready=async()=>{await $('.step:not(:disabled)').waitFor();await page.waitForTimeout(70)};
  const wait=async(s,v)=>page.waitForFunction(([s,v])=>document.querySelector('.bench '+s)?.textContent.includes(v),[s,v]);
  const shot=async name=>{
    if(!folder)return;
    await page.waitForTimeout(90);
    await page.locator('.bench').first().screenshot({path:join(folder,mode+'-'+name+'.png')});
  };
  const width=async w=>{
    await page.setViewportSize({width:w,height:940});
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1),true);
    const overflow=await page.evaluate(()=>[...document.querySelectorAll('.bench :is(.stage-head,.measure,.rulf-chart,.stage,.rulf-inspect)')].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.className));
    assert.deepEqual(overflow,[],String(w)+' '+overflow);
  };
  const steps=async n=>{for(let i=0;i<n;i++){
    const old=await $('.watch span').textContent();
    await $('.step').click();
    await page.waitForFunction(old=>document.querySelector('.bench .watch span').textContent!==old,old);
  }};
  const finish=async expected=>{
    await $('.pool-finish').click();await $('.pool-finish').waitFor({state:'hidden'});
    assert.equal(await $('.elapsed').innerText(),'60.000 s');
    const text=await $('.measure').innerText();console.log(text.replaceAll('\n',' '));
    assert(text.includes(expected));
  };
  const nav=async q=>{await page.goto(origin+'/?'+q+'#pen',{waitUntil:'domcontentloaded'});if(mode!=='bad')await ready()};
  await nav(mode==='classic'?'lang=en':'lang=zh&grip=rulf&seed=4024983466');
  if(mode==='bad'){
    await $('.failure').waitFor();
    assert(log.some(x=>x.includes('Source digest mismatch')));
    assert.equal(await $('.step').isDisabled(),true);
    console.log('Rejected damaged source');
  }else if(mode==='classic'){
    await $('.pen-grip select').selectOption('rulf-wide');await ready();
    assert.equal(await $('.seed select option').count(),3);
    assert.equal(await $('.seed select').inputValue(),'4024983466');
    await width(390);await $('.rulf-jump').click();await ready();
    assert.equal(await $('.elapsed').innerText(),'0.240 s');
    await shot('thick-phone');
    await width(320);await shot('narrow');
    await $('[data-controller="v1"]').click();await ready();
    assert.equal(await $('.seed select').inputValue(),'4024983466');
    await $('.seed select').selectOption('4019862980');await ready();
    await finish('0.335');
    await $('.pen-grip select').selectOption('rulf');await ready();
    assert.equal(await $('.seed select').inputValue(),'4019862980');
    assert.equal(await $('[data-controller="v1"]').getAttribute('aria-pressed'),'true');
    await $('.pen-grip select').selectOption('wide');await ready();
    assert.equal(await $('.measured').count(),1);
    await $('.pen-grip select').selectOption('35');await ready();
    assert.equal(await $('.load-rule').count(),1);
    await $('.pen-grip select').selectOption('rulf');await ready();
    assert.equal(await $('.seed select').inputValue(),'4024983466');
    await $('.pen-grip select').selectOption('reach-wide');await ready();
    assert.equal(await $('.seed select').inputValue(),'88100001');
    await $('.pen-grip select').selectOption('rulf-wide');await ready();
    assert.equal(await $('.seed select').inputValue(),'4024983466');
  }else{
    await steps(1);await $('[data-version="raw"]').click();await $('.step').click();
    await wait('.watch output','L274');
    assert.equal(await $('.rulf-on').getAttribute('data-ln'),'274');
    await shot('source');
    await $('.rulf-files').selectOption({label:'menu.py · v2'});
    assert((await $('.compact').textContent()).includes("'budget': 288"));
    await $('[data-version="trace"]').click();await steps(5);
    assert.equal(await $('.elapsed').innerText(),'0.000 s');
    assert((await $('.rulf-chart span').innerText()).includes('1 / 195'));
    assert(await $('.rulf-chart svg').isVisible());
    assert((await $('.rulf-chart svg').boundingBox()).width>180);
    await shot('candidate');
    await width(320);await shot('candidate-narrow');await width(1430);
    await $('.exec-button').click();
    assert((await $('.exec-list').textContent()).includes('recover'));
    await shot('calls');await $('.exec-button').click();
    await $('.toggle').click();
    await page.waitForFunction(()=>document.querySelector('.rulf-chart span')?.textContent.includes('/ 288'));
    await $('.toggle').click();await page.waitForTimeout(120);
    assert.equal(await $('.elapsed').innerText(),'0.000 s');
    await shot('preview');
    await $('.rulf-jump').click();await ready();
    assert.equal(await $('.elapsed').innerText(),'0.300 s');
    await wait('.watch output','L417');
    await shot('switch');
    await $('.step').click();await wait('.watch output','L104');
    await $('[data-version="guide"]').click();
    await $('.rulf-inspect summary').click();
    assert.equal(await $('.rulf-inspect tbody tr').count(),6);
    assert((await $('.rulf-inspect').innerText()).includes('#11'));
    await shot('guide');
    await width(390);await shot('phone');await width(320);await width(1280);
    await finish('30.41');
    await $('[data-controller="base"]').click();await ready();
    assert.equal(await $('.seed select').inputValue(),'4024983466');
    await finish('0.355');
    await $('.reset').click();await wait('.elapsed','0.000');
    assert.equal(await $('.rulf-chart svg').isVisible(),false);
    await page.locator('.check-toggle').first().click();
    assert(await page.locator('.check-links a[href$="pen/rulf/results.json"]').isVisible());
  }
  assert.deepEqual(errors,[]);console.log(mode,'OK');
}catch(e){
  console.error(log.slice(-8));
  if(page)console.error((await page.locator('.bench').first().innerText().catch(()=>'' )).slice(0,830));
  throw e;
}finally{await browser.close()}
