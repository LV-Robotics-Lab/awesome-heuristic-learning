import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const [origin,lang='en',kind='short']=process.argv.slice(2);
const root=new URL(origin);
assert(['localhost','127.0.0.1','[::1]'].includes(root.hostname));
const expected=JSON.parse(fs.readFileSync(new URL('./browser.json',import.meta.url)));
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--num-raster-threads=1',
  '--renderer-process-limit=1','--disable-background-networking','--enable-unsafe-swiftshader']});
const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1400,height:900},reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
const $=s=>page.locator('#lab '+s);
const wait=(fn,timeout=45000)=>page.waitForFunction(fn,null,{timeout});
const dataset=()=>$('.bench').evaluate(el=>({...el.dataset}));
const idle=()=>wait(()=>document.querySelector('#lab .bench')?.dataset.pending==='false');
const done=()=>wait(()=>document.querySelector('#lab .bench')?.dataset.done==='true',600000);
async function snap(name,selector='.bench'){
  if(process.env.DISH_SHOTS){
    await page.waitForTimeout(170);
    await $(selector).screenshot({path:process.env.DISH_SHOTS+'/'+lang+'-'+name+'.png'});
  }
  const s=await dataset();
  console.log(lang,name,s.round,s.tick,s.line,s.pending,s.rear);
}
try{
  root.searchParams.set("lang",lang);root.hash="g1-dishes";
  await page.goto(root.href,{waitUntil:"domcontentloaded"});
  await wait(()=>document.querySelector('#lab .bench')?.dataset.ready==='true'||document.querySelector('.rv-wait small'),120000);
  assert.equal((await dataset()).ready,'true',await $('.rv-wait').textContent());
  assert.equal(await $('.g1-skill').inputValue(),'15');
  await snap('init');
  await $('.step').click();await idle();
  for(const line of [126,127,128,129,134,141,142]){
    await $('.step').click();await idle();
    const state=await dataset();
    assert.equal(Number(state.line),line);assert.equal(Number(state.tick),Number(line===142));
  }
  await snap('first');
  await $('.rv-location').click();
  assert.equal(await $('.rv-rawbar select').inputValue(),'src/full_station.py');
  assert.match(await $('.rv-srcrow.rv-hot').textContent(),/mj_step2/);
  await $('[data-version=guide]').click();
  assert.equal(await $('.rv-guide section').count(),7);
  await $('[data-version=trace]').click();
  await $('.speed select').selectOption('4');
  await $('.toggle').click();
  await wait(()=>Number(document.querySelector('#lab .bench')?.dataset.tick)>536,120000);
  await $('.toggle').click();await idle();
  assert.equal((await dataset()).playing,'false');
  await snap('pressure');
  const tick=(await dataset()).tick;
  await $('.dish-actions select').selectOption('hand');await snap('hand','.stage');
  await $('.dish-dots').click();
  assert.equal(await $('.dish-dots').getAttribute('aria-pressed'),'false');
  await $('.dish-dots').click();await $('.dish-motors select').selectOption('20');
  await $('.dish-calls summary').click();assert.ok(await $('.dish-calls button').count()>5);
  await $('.dish-calls summary').click();
  assert.equal((await dataset()).tick,tick);
  await $('.dish-actions select').selectOption('work');
  await $('.rv-prev').click();assert.ok(+(await dataset()).tick<+tick);
  await $('.step').click();assert.equal((await dataset()).tick,tick);
  await $('.dish-results').click();await snap('log');
  assert.equal(await $('.dish-table table:nth-child(1)').count(),2);
  await $('.dish-table button').click();
  await page.setViewportSize({width:390,height:844});await snap('phone');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  await $('[data-version=guide]').click();await snap('guide','.editor');
  await $('[data-version=raw]').click();await snap('raw','.editor');
  await $('[data-version=trace]').click();
  await page.setViewportSize({width:1400,height:900});
  await $('.rv-seek').evaluate(el=>{el.value=788;el.dispatchEvent(new Event('change'))});
  await wait(()=>document.querySelector('#lab .bench').dataset.tick==='788'&&document.querySelector('#lab .bench').dataset.playing==='false',60000);
  await snap('pinch');
  if(kind==='full'){
    await $('.rv-end').click();
    for(const target of [748,904,14370,16150]){
      await page.waitForFunction(n=>Number(document.querySelector('#lab .bench').dataset.tick)>=n,target,{timeout:600000});
      await snap('at'+target);
    }
    await done();await snap('completed');
    const s=await dataset();
    assert.equal(s.torqueDigest,expected.both.sha256.torques);
    assert.equal(+s.rear,expected.both.rear);
    await $('.dish-results').click();await snap('measured');
    await $('.dish-table button').click();
  }
  await $('.dish-condition').selectOption('raised');
  await wait(()=>document.querySelector('#lab .bench').dataset.ready==='true'&&
    document.querySelector('#lab .bench').dataset.wash==='raised'&&document.querySelector('#lab .bench').dataset.done==='false',60000);
  await $('.rv-end').click();await done();
  assert.equal((await dataset()).torqueDigest,expected.raised.sha256.torques);
  await $('.dish-results').click();await snap('counter');
  await $('.dish-table button').click();
  await $('.reset').click();await idle();
  assert.equal((await dataset()).tick,'0');
  await $('.g1-skill').selectOption('11');
  await page.waitForFunction(()=>location.hash==='#g1-snowboard'&&!location.search.includes('wash='));
  assert.deepEqual(errors,[]);
  console.log('PASS '+lang+' '+kind);
} catch(e){
  console.error((await page.locator('#lab').innerText()).slice(0,430));
  throw e;
}finally{await browser.close()}
