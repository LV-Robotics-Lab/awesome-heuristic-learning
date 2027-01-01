// Exercise the public controls and inspect what the gallery itself rendered.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {mkdirSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const [root='http://127.0.0.1:4176/']=process.argv.slice(2);
const url=new URL(root);
if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Use a local preview');
const dest=process.env.SNAPSHOTS;
if(dest)mkdirSync(dest,{recursive:true});
const sha=data=>createHash('sha256').update(data).digest('hex');
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader',
  '--num-raster-threads=1','--renderer-process-limit=1']});
const p=await b.newPage({reducedMotion:'reduce',viewport:{width:1396,height:900}});
const issues=[];
p.setDefaultTimeout(45000);
await p.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort());
p.on('pageerror',err=>issues.push(err.message));
p.on('response',r=>{if(r.status()>=400&&r.url().includes('lab/'))issues.push(r.status()+' '+r.url())});
const snap=(name,sel='.bench')=>dest&&p.locator(sel).screenshot({path:dest+'/'+name+'.png',animations:'disabled'});
async function load(layout,arm,revision='adapt'){
  await p.waitForFunction(([id,a,r])=>document.querySelector('.bench .step:enabled')&&
    document.querySelector('.table-revision')?.value===r&&document.querySelector('.table-layout')?.value===id&&
    document.querySelector('.table-arm')?.value===a&&document.querySelector('.ger-masks'),[layout,arm,revision]);
  if(await p.locator('.bench').evaluate(e=>e.classList.contains('playing')))await p.click('.toggle');
  await p.click('.reset');
  await p.waitForFunction(()=>!document.querySelector('.ger-see:not([hidden])'));
  assert.equal(await p.locator('.table-layout').evaluate(s=>s.length),2100);
  assert.equal(await p.locator('.table-layout').evaluate(s=>new Set([...s.options].map(o=>o.value)).size),2100);
  assert.equal(await p.textContent('.program-size'),revision==='adapt'?'2,974 B':'2,880 B');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const start=await p.locator('.table-layout').getAttribute('title');
  console.log(start,arm,revision);
  return start;
}
async function finish(expected){
  await p.click('.pool-finish');
  await p.waitForSelector('.pool-finish[hidden]',{state:'attached',timeout:90000});
  const measure=await p.textContent('.measure');
  assert.ok(measure.includes(expected),measure);
  console.log(measure);
}
async function wrist(layout,lang,seed){
  await p.goto(root+'?lang='+lang+'&calls=1&layout='+layout+'&revision=adapt#jepa1827',{waitUntil:'domcontentloaded'});
  const start=await load(layout,'all');
  assert(start.includes(seed));
  if(lang==='en'){
    await p.click('[data-version=raw]');await p.waitForSelector('.compact:visible');
    assert.equal(sha(await p.locator('.compact').evaluate(e=>e.firstChild.data)),
      '2afb726a2643de1ffdde8bcc6a31c73bfa657a5f4c541147dfd93ae4088ea45b');
    const bytes=await p.locator('.compact a[download]').evaluate(async a=>
      Array.from(new Uint8Array(await (await fetch(a.href)).arrayBuffer())));
    assert.equal(sha(Buffer.from(bytes)),'5b50f9c9ed31cd57469b0917585d1b47020424eb964e77ab9e0cab8720db6b41');
    await p.click('.step');await p.waitForFunction(()=>CSS.highlights.get('piper-current')?.size>0);
    await p.click('[data-version=guide]');assert((await p.textContent('.guide-text')).includes('ea'));
    await p.click('[data-version=trace]');
  }
  if(lang==='en')await p.click('.toggle');
  else await p.click('.ger-jump');
  await p.waitForSelector('.ger-see.empty:visible');
  await p.waitForSelector('.ger-focus:visible');
  assert.equal(await p.textContent('.runstate'),lang==='en'?'Paused':'已暂停');
  const reason=await p.textContent('.ger-focus strong');
  assert(reason.includes(lang==='en'?'cleanup':'遮角'),reason);
  assert.equal(await p.locator('.ger-crops canvas').count(),3);
  const time=await p.textContent('.elapsed');
  assert.equal((await p.textContent('.ger-see strong')).trim(),'A · 0 px');
  assert((await p.textContent('.piper-camera span')).includes('198'));
  await snap(layout);
  await p.click('.ger-see');
  const dlg=p.locator('.ger-dialog[open]');
  const caption=await dlg.locator('p').last().innerText();
  console.log(time,caption);
  assert(caption.endsWith('→ 0 px'));
  assert.equal(await dlg.locator('select').evaluate(e=>e.length),9);
  assert(await dlg.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  assert.equal(await dlg.locator('canvas').count(),2);
  await snap(layout+'-mask','.ger-dialog[open]');
  await dlg.locator('select').selectOption('8');
  assert((await dlg.locator('figcaption').first().innerText()).includes(lang==='en'?'Head':'头部'));
  await dlg.locator('.ger-options button').nth(4).click();
  assert(!(await dlg.locator('p').last().innerText()).endsWith('→ 0 px'));
  await p.keyboard.press('Escape');
  assert.equal(await p.textContent('.elapsed'),time);
  await finish('ValueError');
  await p.selectOption('.table-arm','other');assert.equal(await load(layout,'other'),start);
  await finish(lang==='zh'?'通过':'Pass');
}
try{
  console.log('Chrome',b.version());
  await wrist('all-299','en','2752549031804795129');
  await p.setViewportSize({width:360,height:780});
  await wrist('all-570','zh','9047282449833789838');
  await p.selectOption('.table-layout','table-2');
  const same=await load('table-2','table');
  await p.click('.ger-next');
  await p.waitForSelector('.ger-see:visible');
  assert((await p.textContent('.piper-camera span')).includes('198'));
  await snap('table-adapt');
  await finish('通过');
  await p.selectOption('.table-revision','masked');
  assert.equal(await load('table-2','table','masked'),same);
  await p.click('.ger-next');await p.waitForSelector('.ger-see:visible');
  assert((await p.textContent('.piper-camera span')).includes('175'));
  await snap('table-masked');
  await finish('ValueError');
  await p.selectOption('.table-arm','original');
  assert.equal(await load('table-2','original','masked'),same);
  await finish('通过');
  assert.deepEqual(issues,[]);
} catch(error) {
  console.error(issues,await p.evaluate(()=>[location.href,document.querySelector('.runstate')?.textContent,
    document.querySelector('.lab-loading')?.textContent,document.querySelector('.measure')?.textContent,
    document.querySelector('.blurb')?.textContent]));
  if(dest)await p.screenshot({path:dest+'/failure.png'});
  throw error;
} finally {await b.close()}
