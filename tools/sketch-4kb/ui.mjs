// Lightweight end-to-end check. Numeric regression lives in browser.mjs.
import {createRequire} from 'node:module';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {hashes} from '../../docs/lab/sketch-4kb/pins.js';
const [site,checkout]=process.argv.slice(2),base=new URL(site);
assert(['127.0.0.1','localhost'].includes(base.hostname)&&checkout);
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--disable-software-rasterizer',
  '--disable-extensions','--disable-sync','--disable-background-networking','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage({viewport:{width:1390,height:940},serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==base.origin)return route.abort();
    const path=url.pathname.split('/media/sources/sketch-4kb/')[1];
    if(path&&Object.hasOwn(hashes,path))return route.fulfill({path:join(checkout,path)});
    return route.continue();
  });
  await page.addInitScript(()=>{
    window.inputs=[];
    const post=Worker.prototype.postMessage;
    Worker.prototype.postMessage=function(...args){
      if(args[0]?.type==='start')window.inputs.push(Object.keys(args[0].payload).sort().join(','));
      return post.apply(this,args);
    };
  });
  const board=page.locator('.bench.sketch-4kb'),el=q=>board.locator(q);
  const wait=async selector=>{
    await page.waitForSelector('.sketch-4kb'+selector+',.rv-wait small');
    assert.deepEqual(await page.locator('.rv-wait small').allTextContents(),[]);
  };
  const finish=async()=>{
    if(await el('.rv-end').isEnabled())await el('.rv-end').click();
    await wait('[data-checked=true]');
  };
  const fields=async()=>{
    const list=await page.evaluate(()=>window.inputs);
    assert(list.length&&list.every(k=>k==='hand,s'));
    console.log(list.length,'inputs containing only hand and s');
  };
  await page.goto(new URL('?lang=zh&sketchGroup=cat&sketchIndex=1&sketchCut=50#sketch-4kb',base).href);
  await wait('[data-ready=true]');
  await el('.reset').click();
  await el('.step').click();
  await wait('[data-cursor="0"][data-trace=unpack]');
  assert(await el('.sk-reveal').isDisabled());
  await el('.sk-parameters').click();
  assert.equal(await el('.sk-choice select').first().locator('option').count(),1);
  await page.keyboard.press('Escape');
  await finish();
  assert.equal(await board.getAttribute('data-match'),'65');
  assert((await el('.sk-result output').textContent()).includes('0.0183'));
  await el('.sk-reveal').click();
  await wait('[data-reveal=true]');
  await el('.rv-row[data-pos="5"] .statement').click();
  await wait('[data-trace=score][data-reveal=false][data-checked=false]');
  await el('[data-version=guide]').click();
  assert((await el('.rv-guide .rv-hot a').getAttribute('href')).endsWith('mix3_4096.js#L29'));
  await el('[data-version=raw]').click();
  await el('.rv-raw select').selectOption('programs/mix3_4096.js');
  assert.equal(await el('.rv-srcrow').count(),29);
  await el('[data-version=trace]').click();
  await el('.sk-free').click();
  await el('.sk-pad').scrollIntoViewIfNeeded();
  const r=await el('.sk-pad').boundingBox();
  assert(Math.abs(r.width-r.height)<.1);
  for(let k=0;k<=18;k++){
    const angle=k*Math.PI/9;
    await page.mouse.move(r.x+r.width*(.4+.13*Math.cos(angle)),r.y+r.height*(.4+.13*Math.sin(angle)));
    if(k===0)await page.mouse.down();
  }
  await page.mouse.up();
  await wait('[data-trace=append]');
  await el('.toggle').click();
  await finish();
  assert.equal(await el('.rv-row.on').getAttribute('data-pos'),'11');
  await el('.sk-clear').click();
  assert(await el('.sk-draw-run').isDisabled());
  await fields();
  await page.setViewportSize({width:390,height:844});
  await page.goto(new URL('?lang=en&sketchGroup=bicycle&sketchIndex=14&sketchCut=25#sketch-4kb',base).href);
  await wait('[data-ready=true]');
  await finish();
  assert.equal(await board.getAttribute('data-match'),'5');
  await el('.sk-task').selectOption('next');
  await finish();
  assert.equal(await board.getAttribute('data-match'),'7');
  assert((await el('.sk-result output').textContent()).includes('0.1404'));
  assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
  await fields();
  assert.deepEqual(errors,[]);
  console.log('Ink, next stroke, hand loop, inspection, source and controls passed');
}finally{await browser.close()}
