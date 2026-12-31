// Page integration tests. Only the two reviewed Python files are intercepted.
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
  page.setDefaultTimeout(22000);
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
    const overflow=await page.evaluate(()=>[...document.querySelectorAll('.bench :is(.stage-head,.measure,.reach-gauge,.stage,.reach-explain)')].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.className));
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
  await nav(mode==='classic'?'lang=en':'lang=zh&grip=reach&seed=88000000');
  if(mode==='bad'){
    await $('.failure').waitFor();
    assert(log.some(x=>x.includes('Source digest mismatch')));
    assert.equal(await $('.step').isDisabled(),true);
    console.log('Unverified source rejected.');
  }else if(mode==='classic'){
    await $('.pen-grip select').selectOption('reach-wide');await ready();
    assert.equal(await $('.seed select option').count(),512);
    assert.equal(await $('.seed select').inputValue(),'88100001');
    await $('.reach-touch').click();await ready();
    await shot('thick');
    await width(390);await shot('thick-mobile');
    await width(320);
    await $('.seed select').selectOption('88100009');await ready();
    await finish('0.815');
    await $('[data-policy="365"]').click();await ready();
    assert.equal(await $('.seed select').inputValue(),'88100009');
    await finish('Pass');
    await $('.pen-grip select').selectOption('adjusted');await ready();
    assert.equal(await $('.measured').count(),1);
    await $('.pen-grip select').selectOption('35');await ready();
    assert.equal(await $('.load-rule').count(),1);
    await $('.pen-grip select').selectOption('reach');await ready();
    assert.equal(await $('.seed select').inputValue(),'88000000');
  }else{
    assert.equal(await $('.seed select option').count(),1024);
    assert.equal(await $('.reach-gauge').isVisible(),false);
    await steps(1);
    assert((await $('.exec-path').textContent()).includes('read_release'));
    await $('[data-version="raw"]').click();await $('.step').click();
    await wait('.watch output','L3');
    assert.equal(await $('.reach-current').getAttribute('data-ln'),'3');
    assert.equal(await $('.reach-raw').evaluate(e=>new TextEncoder().encode(e.textContent).length),1000);
    await shot('source');
    await $('[data-version="trace"]').click();
    await steps(4);await $('.exec-button').click();
    assert((await $('.exec-list').textContent()).includes('sum'));
    await shot('calls');
    await $('.exec-button').click();await steps(5);
    assert.equal(await $('.elapsed').innerText(),'0.000 s');
    assert.equal(await $('.reach-gauge').isVisible(),true);
    await shot('reach');
    await steps(1);assert.equal(await $('.elapsed').innerText(),'0.005 s');
    await $('[data-version="guide"]').click();await $('.reach-explain summary').click();
    await $('.reach-explain select').selectOption('23');
    assert((await $('.reach-explain output').textContent()).startsWith('c = '));
    assert.equal(await $('.reach-explain tbody tr').count(),15);
    await shot('columns');
    await $('.reach-explain select').selectOption('0');await $('.reach-touch').click();await ready();
    assert.equal(await $('.elapsed').innerText(),'0.225 s');
    assert((await $('.reach-gauge span').innerText()).includes('0.004'));
    await shot('touch');
    await steps(8);
    assert.equal(await $('.elapsed').innerText(),'0.240 s');
    assert((await $('.reach-gauge span').innerText()).includes('0.000'));
    await $('[data-version="guide"]').click();await width(390);await shot('phone');await width(320);
    await width(1280);await finish('30.74');
    await shot('end');
    await $('[data-policy="365"]').click();await ready();
    assert.equal(await $('.seed select').inputValue(),'88000000');
    assert.equal(await $('.reach-raw').evaluate(e=>new TextEncoder().encode(e.textContent).length),365);
    await finish('0.725');await shot('baseline');
    await $('.reach-touch').click();await ready();assert.equal(await $('.elapsed').innerText(),'0.220 s');
    await $('.toggle').click();await page.waitForFunction(()=>parseFloat(document.querySelector('.bench .elapsed').innerText)>.25);
    await $('.toggle').click();await page.waitForTimeout(160);
    const paused=await $('.elapsed').innerText();await page.waitForTimeout(120);assert.equal(await $('.elapsed').innerText(),paused);
    await $('.reset').click();await wait('.elapsed','0.000');
    assert.equal(await $('.reach-gauge').isVisible(),false);
    await page.locator('.check-toggle').first().click();assert(await page.locator('.check-links a[href$="pen/reach/results.json"]').isVisible());
  }
  assert.deepEqual(errors,[]);console.log(mode,'OK');
}catch(e){
  console.error(log.slice(-8));
  if(page)console.error((await page.locator('.bench').first().innerText().catch(()=>'' )).slice(0,440));
  throw e;
}finally{await browser.close()}
