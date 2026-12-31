import {createRequire} from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const [base,lang='en']=process.argv.slice(2);
const origin=new URL(base);
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname));
origin.searchParams.set('lang',lang);origin.hash='g1world';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--num-raster-threads=1',
  '--renderer-process-limit=1','--disable-background-networking','--enable-unsafe-swiftshader']});
const mobile=lang==='zh';
const page=await browser.newPage({viewport:mobile?{width:390,height:850}:{width:1380,height:920},
  serviceWorkers:'block',reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,760))});
page.on('requestfailed',r=>console.error(r.url().split('/').at(-1),r.failure()?.errorText));
page.on('console',e=>{if(e.type()==='error')console.error(e.text().slice(0,360))});
const $=s=>page.locator('#lab '+s);
const dataset=()=>$('.bench').evaluate(el=>({...el.dataset}));
const idle=async()=>{
  await page.waitForFunction(()=>document.querySelector('.rv-wait small')||
    ['pending','playing'].every(k=>document.querySelector('.bench')?.dataset[k]==='false'),null,{timeout:120000});
  assert.equal((await dataset()).ready,'true',await $('.rv-wait').textContent())
};
async function snap(tag,selector='.bench'){
  await page.waitForTimeout(150);
  if(process.env.GW_SHOTS){
    await $(selector).screenshot({path:path.join(process.env.GW_SHOTS,lang+'-'+tag+'.png')})
  }
  const x=await dataset();console.log(tag,x.trial,x.seed,x.frame,x.gaps,x.mode,x.verified);
  const bad=await page.evaluate(()=>['.stage-head','.gw-navigation','.gw-sensors','.editor-head','.watch','.measure'].filter(sel=>{
    const el=document.querySelector('#lab '+sel);return el.scrollWidth>el.clientWidth+1
  }));
  assert.deepEqual(bad,[])
}
async function target(n){
  await $('.gw-target').fill(String(n));await $('.gw-target').press('Enter');await idle();
  assert.equal(Number((await dataset()).frame),n)
}
async function end(key){
  await $('.rv-end').click();await idle();
  const d=await dataset();assert.equal(d.done,'true');
  assert.equal(d.trial+'-'+d.seed,key);
  const checks=JSON.parse(fs.readFileSync(new URL('../../docs/lab/g1world/checks.json',import.meta.url)));
  assert.equal(String(!!checks[key][2][0]),d.verified);
  if(process.env.GW_BASELINE){
    const row=JSON.parse(fs.readFileSync(path.join(process.env.GW_BASELINE,key+'.json')));
    assert.equal(d.controls,row.final.controls)
  }
  await snap('end-'+key)
}
try{
  await page.goto(origin.href,{waitUntil:'domcontentloaded'});
  await idle();
  assert.equal(await $('.g1-skill').inputValue(),'16');
  assert.equal((await dataset()).trial,'gentle');
  assert.equal((await dataset()).frame,'0');
  await snap('initial');
  await $('.step').click();await idle();assert.equal((await dataset()).frame,'1');
  await $('.gw-list').click();assert.ok(await $('.gw-tree button').count()>3);
  assert.match(await $('.gw-tree').textContent(),/IK\.solve/);
  await $('.gw-tree button').filter({hasText:'IK.solve'}).last().click();
  await $('.gw-line-tools button').nth(1).click();
  await $('.rv-location').click();
  assert.equal(await $('.rv-rawbar select').inputValue(),'policy.py');
  assert.ok(await $('.rv-srcrow.rv-hot').count());
  await $('[data-version=guide]').click();
  assert.equal(await $('.rv-guide section').count(),5);
  await $('[data-version=trace]').click();
  await $('.speed select').selectOption('4');await $('.toggle').click();
  await page.waitForFunction(()=>Number(document.querySelector('.bench')?.dataset.frame)>=9);
  await $('.toggle').click();await idle();
  await snap('pause');
  await target(162);await snap('carry');
  await $('.gw-camera select').selectOption('body');await snap('full','.stage');
  await $('.gw-camera select').selectOption('work');
  await $('.gw-jump').selectOption('247');await idle();
  assert.equal((await dataset()).frame,'247');assert.equal((await dataset()).gaps,'0');
  await snap('gentle');
  await $('.gw-camera select').selectOption('edge');await snap('close','.stage');
  await $('.gw-switch').click();await idle();
  assert.equal((await dataset()).frame,'247');assert.equal((await dataset()).trial,'original');
  assert.equal((await dataset()).gaps,'1');await snap('loss');
  await end('original-2');
  await $('.gw-switch').click();await idle();
  assert.equal((await dataset()).verified,'true');
  await $('.gw-results').click();await $('.gw-report table').waitFor();
  assert.equal(await $('.gw-report table button').count(),32);await snap('report','.stage');
  assert(await $('.gw-report article').evaluate(el=>el.clientWidth===el.scrollWidth));
  await $('.gw-report header button').click();
  await $('.gw-mode').selectOption('seated');await idle();assert.equal((await dataset()).verified,'true');
  await $('.gw-mode').selectOption('tactile');
  await page.waitForFunction(()=>document.querySelector('.bench')?.dataset.ready==='true');
  await $('.toggle').click();await idle();
  await target(1211);
  assert.equal((await dataset()).gaps,'1');await snap('tactile');
  await $('.gw-switch').click();await idle();assert.equal((await dataset()).frame,'1211');
  assert.equal((await dataset()).gaps,'0');await snap('load');
  for(const view of ['track','torso','body','work']){
    await $('.gw-camera select').selectOption(view);await snap('cart-'+view,'.stage')
  }
  await $('.gw-list').click();
  assert.match(await $('.gw-tree').textContent(),/LoadGrip\.act/);
  await $('.gw-list').click();
  await target(1860);await snap('pivot');
  await end('load_grip-302');
  for(const view of ['edge','torso','track','work']){
    await $('.gw-camera select').selectOption(view);await snap('rack-'+view,'.stage')
  }
  await $('.gw-switch').click();await idle();
  assert.equal((await dataset()).gaps,'2');assert.equal((await dataset()).verified,'false');
  await $('.gw-sensors button').last().click();await idle();assert.equal((await dataset()).frame,'1211');
  await $('.reset').click();await idle();assert.equal((await dataset()).frame,'0');
  await $('.gw-results').click();await $('.gw-report table').waitFor();
  assert.equal(await $('.gw-report table button').count(),52);
  await $('.gw-report header button').click();
  await $('.gw-seed').selectOption('303');
  await page.waitForFunction(()=>document.querySelector('.bench')?.dataset.ready==='true');
  await end('tactile-303');
  assert.equal((await dataset()).verified,'false');
  await $('.gw-switch').click();await idle();
  assert.equal((await dataset()).verified,'false');
  await $('.g1-skill').selectOption('15');
  await page.waitForFunction(()=>location.hash==='#g1-dishes');
  assert(!new URL(page.url()).searchParams.has('carton'));
  assert.deepEqual(errors,[]);
  console.log('UI passed',lang);
} catch(error){
  console.log('location',page.url());
  console.log('state',await dataset().catch(()=>null));
  console.error(await $('.rv-wait').textContent({timeout:1000}).catch(()=>null));
  throw error
} finally {await browser.close()}
