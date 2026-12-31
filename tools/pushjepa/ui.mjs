import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const [site,lang='en',kind='short']=process.argv.slice(2);
const root=new URL(site);
assert(['localhost','127.0.0.1','[::1]'].includes(root.hostname));
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--num-raster-threads=1',
  '--renderer-process-limit=1','--disable-background-networking','--disable-sync','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1400,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
const page=await context.newPage(),errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
const $=s=>page.locator('#lab '+s);
const wait=(fn,timeout=60000)=>page.waitForFunction(fn,null,{timeout});
const state=()=>$('.bench').evaluate(e=>({...e.dataset}));
const idle=()=>wait(()=>document.querySelector('#lab .bench')?.dataset.pending==='false');
async function snap(name,selector='.bench'){
  if(process.env.PUSH_SHOTS){
    fs.mkdirSync(process.env.PUSH_SHOTS,{recursive:true});
    await page.waitForTimeout(80);
    await $(selector).screenshot({path:process.env.PUSH_SHOTS+'/'+lang+'-'+name+'.png'});
  }
  const s=await state();
  console.log(lang,name,s.phase,s.tick,s.pushes,s.file,s.line,s.reason||'');
}
async function pauseAt(test){
  await wait(test);
  if((await state()).playing==='true')await $('.toggle').click();
  await idle();
}
async function finish(){
  if((await state()).done!=='true')await $('.rv-end').click();
  await wait(()=>document.querySelector('#lab .bench').dataset.done==='true',420000);
}
try{
  root.searchParams.set('lang',lang);root.hash='pushjepa';
  await page.goto(root.href,{waitUntil:'domcontentloaded'});
  await wait(()=>document.querySelector('#lab .pushjepa')?.dataset.ready==='true'||document.querySelector('#lab .rv-wait small'),120000);
  assert.equal((await state()).ready,'true',await $('.rv-wait').textContent());
  assert.equal(await $('.table-source').inputValue(),'pushjepa');
  assert.equal((await state()).tick,'100');
  assert.equal((await state()).playing,'false');
  await snap('init');
  for(const line of [51,52,53,54,55,56,38,39,41]){
    await $('.step').click();await idle();
    const s=await state();
    assert.equal(+s.line,line);assert.equal(s.tick,'100');
  }
  assert.equal((await state()).file,'vision.py');
  assert.equal((await state()).capture,'1');
  await snap('mask');
  await $('.pj-current').click();
  assert.equal(await $('.rv-rawbar select').inputValue(),'vision.py');
  assert.match(await $('.rv-srcrow.rv-hot').textContent(),/mask =/);
  await $('.rv-rawbar select').selectOption('LICENSE');
  assert.match(await $('.rv-raw pre').textContent(),/NO CLAUDE/);
  await $('[data-version=guide]').click();
  assert.equal(await $('.rv-guide section').count(),8);
  await $('[data-version=trace]').click();
  await $('.speed select').selectOption('1');
  await $('.toggle').click();
  await pauseAt(()=>document.querySelector('#lab .bench')?.dataset.phase==='fit');
  await $('.pj-scan').click();
  await snap('fit','.stage');
  await $('.pj-scan').click();
  await $('.toggle').click();
  await pauseAt(()=>document.querySelector('#lab .bench')?.dataset.phase==='rank');
  assert((await $('.pj-calls button').count())>=2);
  await snap('rank');
  await $('.toggle').click();
  await pauseAt(()=>document.querySelector('#lab .bench')?.dataset.tip==='true');
  await snap('contact');
  const prev=await state();
  assert.equal(prev.file,'sim.py');assert.equal(prev.line,'143');
  await $('.step').click();await idle();
  assert.equal(+(await state()).tick,+prev.tick+1);
  await $('.pj-angle').selectOption('full');await snap('arm','.stage');
  await $('.pj-guides').click();assert.equal(await $('.pj-guides').getAttribute('aria-pressed'),'false');
  await $('.pj-guides').click();
  await $('.pj-angle').selectOption('board');
  await $('.rv-prev').click();assert.equal((await state()).tick,prev.tick);
  await $('.step').click();assert.equal(+(await state()).tick,+prev.tick+1);
  await $('.pj-one').click();await wait(()=>document.querySelector('#lab .bench')?.dataset.phase==='return');
  await idle();assert.equal((await state()).playing,'false');
  await page.setViewportSize({width:390,height:844});await snap('phone');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  await $('[data-version=guide]').click();await snap('guide','.editor');
  await $('[data-version=raw]').click();await snap('raw','.editor');
  await $('[data-version=trace]').click();
  await $('.pj-custom').click();await snap('editor','.stage');
  await $('.pj-goals').click();
  const b=await $('.pj-edit canvas').boundingBox();
  const k=Math.min(b.width/520,b.height/420),midX=b.x+b.width/2,midY=b.y+b.height/2;
  await page.mouse.move(midX-140*k,midY+115*k);await page.mouse.down();
  await page.mouse.move(midX-40*k,midY+115*k,{steps:5});await page.mouse.up();
  await $('.pj-apply').click();
  await wait(()=>/overlap|重叠/.test(document.querySelector('.pj-edit output')?.textContent));
  await $('.pj-goals').click();await $('.pj-apply').click();
  await wait(()=>document.querySelector('.pj-edit')?.hidden===true);
  await finish();
  const arrived=await state();
  assert.equal(arrived.reason,'success');assert.equal(+arrived.tick,300);assert.equal(+arrived.pushes,0);
  await snap('hold','.stage');
  await page.setViewportSize({width:1400,height:900});
  await $('.pj-seed select').selectOption('30000');await idle();
  await $('.pj-mode').selectOption('raw');await finish();
  assert.equal((await state()).reason,'unresolved silhouette');await snap('raw-noise');
  if(kind==='complete'){
    await $('.pj-mode').selectOption('level');await idle();await finish();
    assert.equal((await state()).reason,'success');
    await snap('level');
  }
  await $('.reset').click();await idle();
  assert.equal((await state()).tick,'100');
  assert.equal((await state()).done,'false');
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
