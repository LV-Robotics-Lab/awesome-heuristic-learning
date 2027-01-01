// HP_BROWSER=chrome node tools/lbg/satori/screen.mjs [site] [screenshot folder]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {choices} from '../../../docs/lab/classic/box/choices.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const [url='http://127.0.0.1:4198/',screens]=process.argv.slice(2);
const starts=JSON.parse(readFileSync(new URL('switching.json',import.meta.url))).verified;
const cases=JSON.parse(readFileSync(new URL('verification.json',import.meta.url))).example;
if(screens)mkdirSync(screens,{recursive:true});
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
const errors=[];
try{
  const p=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(45000);
  const q=s=>p.locator(s);
  const click=s=>q(s).click();
  const seed=q('.cl-controls select').nth(2);
  const mode=q('.lt-edit');
  const data=()=>q('.classic').evaluate(el=>({...el.dataset,hud:el.querySelector('.lt-hud').innerText}));
  const snap=async name=>{
    if(screens)await q('.bench').screenshot({path:join(screens,name+'.png')});
    assert.ok(await q('.bench').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  };
  const address='?env=lunar&policy=timing&start=72050&edit=20#classic';
  await p.goto(new URL(address,url).href,{waitUntil:'domcontentloaded'});
  await q('.lt-open .lt-edit').waitFor();
  assert.equal(await seed.locator('option').count(),1024);
  await click('.lt-split');
  const d=await data();
  assert.equal(d.split,'51');assert.equal(d.phase,'ready');assert.match(d.hud,/→ Coast/);assert.match(d.hud,/→ Main/);
  await snap('decision');
  await click('.step');
  assert.equal((await data()).phase,'moved');
  await snap('burn');
  await click('.lt-rule');assert.equal((await data()).rule,'117');await snap('contact');
  await click('.lt-finish');
  const f=await data();
  assert.equal(f.a,'impact');assert.equal(f.b,'landed');await snap('landed');
  await click('button.check-toggle');
  assert.match(await q('#run-checks').innerText(),/21,504/);
  await click('button.check-toggle');
  for(const c of cases){
    await mode.selectOption(String(c.id));
    await click('.lt-finish');
    const s=await data();
    assert.equal(s.edit,String(c.id));assert.equal(s.split,String(c.split));assert.equal(s.b==='landed',c.landed);
    assert.ok(s.hud.includes(c.score.toFixed(2)),s.hud);
  }
  console.log('Start 72050',cases.length,'controllers');
  await mode.selectOption('20');
  await seed.selectOption('72615');
  assert.match(await q('.blurb').first().innerText(),/16,650,617/);
  await click('.lt-split');assert.equal((await data()).split,'42');
  await click('.lt-rule');assert.equal((await data()).rule,'119');
  await click('.lt-finish');
  const late=await data();
  assert.equal(late.b,'landed');assert.equal(late.a,'impact');
  await snap('last-tree');
  await mode.selectOption('21');
  assert.equal(await seed.locator('option').count(),Object.keys(choices).length);
  for(const [id,path] of Object.entries(choices)){
    await seed.selectOption(id);
    await click('.lt-finish');
    const s=await data();
    assert.equal(s.b,'landed');assert.notEqual(s.a,'landed');
    assert.ok(s.hud.includes(starts[id].score.toFixed(2)));
    assert.ok((await q('.bench').textContent()).includes(path));
  }
  console.log('Offline switches',Object.keys(choices).length,'runs');
  await q('.cl-controls select').first().selectOption('walker');
  assert.equal(await q('.lt-open').count(),0);assert.equal(await seed.inputValue(),'1000');
  await q('.cl-controls select').first().selectOption('lunar');
  await q('.cl-controls select').nth(1).selectOption('timing');
  await mode.selectOption('20');
  await seed.selectOption('72050');
  await p.setViewportSize({width:320,height:872});
  await click('.lt-split');await snap('narrow');
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.goto(new URL(address.replace('?','?lang=zh&'),url).href,{waitUntil:'domcontentloaded'});
  await q('.lt-open .lt-edit').waitFor();
  await p.waitForFunction(()=>document.querySelector('.classic')?.dataset.split==='51');
  await p.waitForFunction(()=>document.querySelector('.classic')?.dataset.b==='landed');
  await snap('narrow-zh');
  assert.deepEqual(errors,[]);
  console.log('Step, seek, menus and autoplay passed');
}finally{await browser.close()}
