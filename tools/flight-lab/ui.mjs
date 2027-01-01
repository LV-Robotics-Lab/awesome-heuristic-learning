// HP_BROWSER=chrome node tools/flight-lab/ui.mjs http://127.0.0.1:4198/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
try{
  const base=process.argv[2]||'http://127.0.0.1:4198/';
  const p=await browser.newPage({viewport:{width:1400,height:920},reducedMotion:'reduce'});
  const q=s=>p.locator(s),click=s=>q(s).click();
  const read=()=>q('.air-race').evaluate(el=>({...el.dataset}));
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&r.url().includes('/lab/flight-lab/'))errors.push(r.url())});
  p.setDefaultTimeout(16000);
  async function open(query,lang='en'){
    await p.goto(base+'?lang='+lang+'&'+query+'#flight-lab',{waitUntil:'domcontentloaded'});
    await q('.air-race[data-ready="true"]').waitFor();
    assert.equal(await q('.pool-scene select').inputValue(),'flight-lab');
  }
  await open('flight=perf&airSeed=43010&flyAt=83');
  assert.equal((await read()).gates,'1');
  await click('.ar-plan');
  const f=await read();
  assert.deepEqual([f.tick,f.time,f.op,f.forecasts,f.committed],['84','83','259','1','false']);
  assert.equal(await q('.rv-row.on b').innerText(),'259');
  assert.equal(await q('.exec-bar').getAttribute('data-operations'),f.visit);
  assert.equal(await q('.rv-row.on output').textContent(),'#1 · 84 × 10 ms');
  await click('.exec-button');
  assert.equal(await q('.exec-list li').count(),Number(f.visit));
  assert.match(await q('.exec-list li').last().innerText(),/control ×84/);
  await q('.exec-list li').last().locator('button').click();
  assert.equal((await read()).visit,f.visit);
  await click('[data-version=guide]');
  assert.match(await q('.rv-guide .rv-hot').innerText(),/private model/);
  await click('[data-version=raw]');
  assert.match(await q('.rv-rawbar a').getAttribute('href'),/hl_racing_perf.hpp#L259$/);
  assert.equal(await q('.rv-raw pre .rv-hot i').textContent(),'259');
  await click('[data-version=trace]');
  for(let j=2;j<=5;j++){
    await click('.ar-plan');const r=await read();
    assert.equal(r.tick,'84');assert.equal(r.time,'83');assert.equal(r.forecasts,String(j));
  }
  assert.match(await q('.ar-chip span').textContent(),/423/);
  await click('.ar-observe');
  const values=await q('.ar-data code').allTextContents();
  assert.equal(values.join(' ').trim().split(/\s+/).length,20);
  await click('.ar-observe');
  await click('.ar-tick');
  assert.equal((await read()).time,'84');
  const motors=await q('.ar-drives output').allTextContents();
  await click('.exec-button');
  const firstMotor=q('.exec-list li button').filter({hasText:'L237'}).first();
  await firstMotor.click();
  const written=await q('.ar-drives output').allTextContents();
  assert.deepEqual(written,[motors[0],'—','—','—']);
  assert.equal((await read()).time,'83');
  await click('.step');assert.equal((await q('.ar-drives output').allTextContents())[1],motors[1]);
  await click('.rv-prev');assert.deepEqual(await q('.ar-drives output').allTextContents(),written);
  await click('.ar-tick');assert.deepEqual(await q('.ar-drives output').allTextContents(),motors);
  for(const cam of ['track','fpv','gate','follow'])await q('.ar-camera').selectOption(cam);
  await q('.ar-steps button').nth(9).click();
  assert.equal((await read()).gates,'10');
  await q('.ar-steps button').nth(0).click();
  assert.equal((await read()).tick,'83');
  await click('.ar-compare');
  await q('[data-pilot=perf]').waitFor();
  const rows=await q('.ar-table button').allInnerTexts();
  assert(rows[0].includes('22.44 s')&&rows[1].includes('31.87 s'));
  await click('[data-pilot=compact]');
  const c=await read();
  assert.deepEqual([c.gates,c.tick,c.status],['33','3187','1']);
  await click('.reset');await click('.ar-plan');assert.equal((await read()).op,'49');
  await click('.rv-end');assert.equal((await read()).tick,'3187');
  await q('.ar-pilot').selectOption('perf');
  assert.equal((await read()).tick,'2244');
  console.log('Same start',rows);
  for(const [course,seed,stress,steps,status] of [['stress',43010,0,2202,1],['dev',620005,0,3352,1],
    ['slalom_loop',910008,0,2964,2],['slalom_loop',910009,1,264,2]]){
    await open('course='+course+'&airSeed='+seed+'&airStress='+stress);
    await click('.rv-end');
    const r=await read();
    assert.deepEqual([+r.status,+r.tick],[status,steps]);
    if(status===2)assert.deepEqual([r.committed,r.error],['false','1']);
    console.log(course,seed,'tick',r.tick,'outcome',r.status);
  }
  for(const lang of ['zh','en']){
    await open('flyAt=43',lang);
    for(const width of [1440,1050,821,812,400,360,320]){
      await p.setViewportSize({width,height:950});
      await p.waitForTimeout(65);
      const bad=await p.evaluate(()=>['.air-race','.stage-head','.ar-drives','.ar-btns','.ar-room','.ar-steps','.tools','.measure','.editor-head']
        .filter(sel=>{const el=document.querySelector(sel);return el.scrollWidth>el.clientWidth+2}));
      assert.deepEqual(bad,[],lang+' '+width+' overflow '+bad.join());
    }
  }
  await p.setViewportSize({width:1366,height:956});
  await p.emulateMedia({reducedMotion:'no-preference'});
  await open('airSeed=43010');
  await p.waitForFunction(()=>document.querySelector('.air-race').dataset.op==='259');
  const first=await read();
  assert.equal(first.tick,'84');
  await p.waitForFunction(()=>document.querySelector('.air-race').dataset.op==='237');
  assert.equal((await read()).time,'83');
  await q('.speed select').selectOption('4');
  await p.waitForFunction(()=>document.querySelector('.air-race').dataset.done==='true');
  assert.equal((await read()).tick,'2244');
  await q('.pool-scene select').selectOption('q4flight');
  await q('.bench.q4').waitFor();assert(!p.url().includes('airSeed='));
  await q('.pool-scene select').selectOption('flight-lab');
  await q('.air-race[data-ready=true]').waitFor();
  assert.deepEqual(errors,[]);
  console.log('Trace, controls, measurements, views, guided playback and widths verified');
}finally{await browser.close()}
