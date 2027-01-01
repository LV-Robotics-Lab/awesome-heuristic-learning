// Run against a private local copy of the gallery. One disposable Chromium process.
import {chromium} from 'playwright-core';
import {readFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const [address='http://127.0.0.1:4306/',shots]=process.argv.slice(2);
const base=new URL(address);
assert(['127.0.0.1','localhost','[::1]'].includes(base.hostname));
assert.equal(base.protocol,'http:');
const remote=!process.env.DUCK_LOCAL;
if(shots)mkdirSync(shots,{recursive:true});
const archived=JSON.parse(readFileSync(new URL('./hardware.json',import.meta.url))).archived_supervisor;
const saved=readFileSync(new URL('./results.csv',import.meta.url),'utf8').trim().split('\n');
const fields=saved.shift().split(',');
const runs=saved.map(line=>Object.fromEntries(line.split(',').map((v,i)=>[fields[i],v])));
const chrome=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||'chrome',
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
try{
  const ctx=await chrome.newContext({serviceWorkers:'block',viewport:{width:1440,height:940},reducedMotion:'reduce'});
  const external=new Set(['raw.githubusercontent.com','cdn.jsdelivr.net','gcore.jsdelivr.net','fastly.jsdelivr.net']);
  const errors=[],reached=new Set();
  await ctx.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin===base.origin){
      if(remote&&/^\/media\/sources\/(kwduck|pyodide-0\.26\.4)\//.test(url.pathname))
        return r.fulfill({status:404,body:''});
      return r.continue();
    }
    if(remote&&url.protocol==='https:'&&external.has(url.hostname))return r.continue();
    return r.abort();
  });
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{
    const url=new URL(r.url());
    if(r.ok()&&external.has(url.hostname))reached.add(url.href);
  });
  page.setDefaultTimeout(45000);
  const box=page.locator('.bench.kwduck');
  const $=s=>box.locator(s);
  const click=s=>$(s).click();
  const set=(s,v)=>$(s).selectOption(String(v));
  const tab=key=>click('[data-version="'+key+'"]');
  const pause=ms=>page.waitForTimeout(ms);
  const ready=async()=>{
    await page.waitForFunction(()=>{
      const e=document.querySelector('.kwduck');
      return e&&(e.dataset.ready==='true'&&!e.dataset.busy||!e.querySelector('.kd-wait button').hidden);
    },null,{timeout:165000});
    const state=await data();
    assert.equal(state.ready,'true',await $('.kd-wait').textContent());
    return state;
  };
  const data=()=>box.evaluate(b=>({...b.dataset,lanes:Array.from(b.querySelectorAll('.kd-lane'),x=>({...x.dataset}))}));
  const shot=async name=>{
    if(shots){
      await pause(180);
      await box.screenshot({path:join(shots,name+'.png'),animations:'disabled'});
    }
  };
  async function opened(zh){
    const u=new URL(base);
    if(zh)u.searchParams.set('lang','zh');
    u.hash='microduck-kaiwen';
    await page.goto(u.href,{waitUntil:'domcontentloaded'});
    await box.waitFor();
    const state=await ready();
    assert.equal(state.op,'B108');
    assert.equal(state.done,'false');
    assert.equal(state.lanes[0].distance,'');
    assert.equal(await $('.walking-picker').inputValue(),'microduck-kaiwen');
    assert.equal(await page.locator('.lab-tabs a[aria-current]').getAttribute('href'),'#go2');
    await page.locator('.check-toggle').click();
    assert.match(await page.locator('#run-checks').textContent(),/1,836/);
    await page.locator('.check-toggle').press('Escape');
    console.log('Opened',zh?'zh':'en',chrome.version());
  }
  async function closed(){
    await click('.kd-end');
    const state=await ready();
    assert.equal(state.done,'true');
    const [reset,stage,surface,start_pose,s]=state.case.split('/');
    const seed=s==='0'?'fixed':s;
    for(const lane of state.lanes){
      const row=runs.find(r=>r.reset===reset&&r.stage===stage&&r.surface===surface
        &&r.start_pose===start_pose&&r.seed===seed&&r.arm===lane.arm);
      assert.ok(row,state.case);
      assert.equal(lane.op,'B163');
      assert.equal(lane.pass,row.chrome_pass==='1'?'true':'false');
      assert.equal(lane.stop,row.chrome_stop);
      assert.equal(Number(lane.distance),Number(row.chrome_distance_cm));
      assert.equal(Number(lane.finish),Number(row.chrome_finish_cm));
      assert.equal(Number(lane.t),Number(row.chrome_calls));
    }
    console.log(state.case,state.lanes.map(l=>[l.arm,l.stop,l.t,l.distance,l.wood]));
  }
  async function scrub(n){
    await $('.kd-seek').evaluate((e,n)=>{
      e.value=n;e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'));
    },n);
    return ready();
  }
  async function widths(lang){
    for(const width of [1440,1024,821,820,530,430,375,320]){
      await page.setViewportSize({width,height:880});
      await pause(90);
      const excess=await box.evaluate(b=>{
        const parts=[document.documentElement,b,...b.querySelectorAll('.stage,.editor,.stage-head,.kd-field,.kd-head,.kd-lane,.kd-data,.measure,.tools,.editor-head,.version,.kd-stack,.kd-panels,.kd-source,[data-panel]:not([hidden])')];
        return parts.filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>[x.className,x.scrollWidth,x.clientWidth]);
      });
      assert.deepEqual(excess,[],lang+' '+width+' '+JSON.stringify(excess));
      if(width===375||width===1440||width===320)await shot(lang+'-'+width);
    }
  }
  await opened(false);
  const first=await data();
  let sineSites=0;
  for(let n=1;n<=64;n++){
    await click('.step');
    const z=await ready();
    assert.equal(+z.events,+first.events+n);
    assert.equal(z.time,'0.000');
    const on=await $('.kd-src.kd-at').getAttribute('data-at');
    assert.equal(on,z.op);
    if(z.op==='W37'&&(await $('.kd-probe div').textContent()).includes('Hip sine term')){
      assert.notEqual(+z.lanes[0].sine,0);assert.equal(+z.lanes[1].sine,0);
      assert.match(await $('.kd-stack').textContent(),/Gait.step.*leg/);
      sineSites++;await shot('hip');
      await click('[data-lane="1"]');
      assert.equal((await data()).focus,'B');
      assert.match(await $('.kd-probe pre').textContent(),/^0/);
      await click('[data-lane="0"]');
      await tab('raw');
      assert.equal(await $('[data-panel=raw] select').inputValue(),'walk.py');
      assert.match(await $('[data-panel=raw] small').textContent(),/2,054 B/);
      assert.match(await $('[data-panel=raw] a').getAttribute('href'),/#L37$/);
      await tab('trace');
    }
    if(z.op==='W46'){
      assert.match(await $('.kd-stack').textContent(),/goal.*clip/);
      await shot('clip');
      await click('.step');await ready();
      await click('.step');await ready();
      await click('.step');await ready();
      await click('.step');await ready();
      assert.equal((await data()).op,'W49');
      await tab('guide');
      const partial=await $('.kd-grid tbody tr td:nth-child(4)').allTextContents();
      assert.equal(partial.filter(x=>x!=='—').length,1);
      await tab('trace');break;
    }
    if(n===64)throw Error('Missing clip invocation');
  }
  assert.equal(sineSites,2);
  await click('.kd-tick');assert.equal((await ready()).op,'B137');
  const visit=[];
  for(let i=0;i<3;i++){await click('.step');visit.push((await ready()).op)}
  assert.deepEqual(visit,['E225','P178','P186']);
  assert.equal((await data()).time,'0.005');
  await click('.kd-brake');const brake=await ready();
  assert.equal(brake.cursor,'64');
  assert.equal(brake.lanes[0].distance,'');
  await set('.kd-camera','feet');await shot('feet');
  await set('.kd-camera','side');await shot('side');await click('.kd-home');
  await closed();await shot('finish');
  await tab('score');assert.match(await $('[data-panel=score]').textContent(),/5\.57/);
  await tab('records');await $('[data-packets="698"]').waitFor({timeout:120000});
  for(const [id,n,total] of [[13,51,'0.94'],[14,176,'3.44'],[16,201,'3.92'],[15,270,'5.32']]){
    await click('[data-record=live'+id+']');
    assert.equal(+(await $('[data-panel=records] input').getAttribute('max')),n-1);
    const ref=archived['live'+id],caps=await $('.kd-caps b').allTextContents();
    assert.deepEqual(caps,[total+' s',String(ref.lifts),ref.projected_cm.toFixed(1)+' cm',ref.yaw_deg.toFixed(1)+'°']);
    assert.equal(await $('.kd-chart circle').count(),ref.lifts);
    assert.ok((await $('.kd-outcome').textContent()).includes(ref.max_gap_seconds.toFixed(2)+' s'));
  }
  await $('.kd-chart svg').click();
  const picked=Number(await $('[data-panel=records] input').inputValue());
  assert.ok(picked>100&&picked<175);
  await $('[data-panel=records] input').press('Home');
  assert.match(await $('.kd-packet').textContent(),/^#1\/270/);
  assert.ok(await $('.kd-chart svg').evaluate(x=>x.clientHeight>75));
  await shot('hardware');
  await tab('trace');
  // Partial and completed walks must agree with a clean re-run. The archived
  // packet scorer uses its own third MuJoCo model.
  const again=await scrub(64);assert.deepEqual(again.lanes,brake.lanes);
  await closed();
  for(let i=1;i<=6;i++){
    await set('.kd-preset',i);await ready();await closed();
    if(i===1){await tab('score');await shot('counter');await tab('trace')}
    if(i===2){
      await tab('score');
      const cells=await $('[data-panel=score] table:first-of-type tbody tr td:nth-child(2)').allTextContents();
      assert.deepEqual(cells,['Guard stop','Pass','Pass','Fail']);
      await tab('trace');
    }
  }
  await click('.kd-config');
  await set('select[name=pair]','initial');
  assert.equal(await $('select[name=noise] option').count(),9);
  await set('select[name=noise]','9288');
  await click('.kd-apply');await ready();await closed();
  await set('.kd-preset','0');await ready();
  await set('.speed select','auto');await click('.toggle');
  await page.waitForFunction(()=>document.querySelector('.kwduck')?.dataset.op==='W37');
  await click('.toggle');await ready();
  const frozen=await data();await pause(220);
  assert.deepEqual(await data(),frozen);
  await click('.toggle');
  await page.waitForFunction(()=>document.querySelector('.kwduck')?.dataset.done==='true',null,{timeout:100000});
  assert.deepEqual((await data()).lanes,(await closedState()).lanes);
  async function closedState(){await click('.reset');await ready();await closed();return data()}
  await scrub(64);await widths('en');
  if(remote)assert.ok(reached.size>=68,'Expected all model, code, records, and Python files from upstream');
  else{
    await opened(true);
    await set('.kd-preset','2');await ready();await closed();
    await tab('score');await widths('zh');
    await click('.kd-config');await shot('zh-settings');await click('.kd-cancel');
    await click('.enlarge');assert.equal(await page.locator('body.big-lab').count(),1);
    await page.keyboard.press('Escape');
    await set('.walking-picker','walk977');
    await page.waitForFunction(()=>location.hash==='#walk977');
    assert.equal(await box.count(),0);
    assert.deepEqual([...new URL(page.url()).searchParams.keys()].filter(x=>x.startsWith('kw')),[]);
  }
  assert.deepEqual(errors,[]);
  console.log('Complete. External successes',reached.size);
}finally{await chrome.close()}
