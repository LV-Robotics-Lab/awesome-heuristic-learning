// This test serves a private preview, blocks external access and uses an
// empty, disposable Chrome profile. Optional PNGs never enter the demo.
import {launch} from './browser.mjs';
import {input} from '../../docs/lab/hlr6/trials.js';
import manifest from '../../docs/lab/hlr6/manifest.js';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const [root,target,images,log,mode]=process.argv.slice(2);
const rows=log&&log!=='-'?new Map(readFileSync(log,'utf8').trim().split('\n').map(r=>{
  const a=JSON.parse(r);return [a.case,a];
})):null;
const {page,browser}=await launch(root),checks=[],errors=[],widths=[];
page.setDefaultTimeout(25000);
page.on('pageerror',e=>errors.push(e.message));
const records=[];
page.on('request',r=>{if(/\/hlr6\/(?:pilot-)?outcomes\.js\b/.test(r.url()))records.push(r.url())});
page.on('console',e=>{if(e.type()==='error'&&!e.text().includes('net::ERR_FAILED'))console.warn(e.text().slice(0,350))});
await page.emulateMedia({reducedMotion:'reduce'});
const pick=s=>page.locator('.bench.hlr6 '+s).first(),click=s=>pick(s).click();
async function resize(width=1440){
  await page.setViewportSize({width,height:width<800?860:930});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
}
async function snap(name,cls='.stage'){
  if(!images||images==='-')return;
  mkdirSync(images,{recursive:true});
  const elem=cls==='.bench'?page.locator('.bench.hlr6').first():pick(cls);
  await elem.screenshot({path:join(images,name+'.png'),animations:'disabled'});
}
async function ready(){
  await page.waitForFunction(()=>document.querySelector('.bench.hlr6 .step:enabled')||
    /Unavailable|不可用/.test(document.querySelector('.runstate')?.textContent));
  if(!await pick('.step').isEnabled())throw Error(await pick('.viewport').textContent());
  assert.deepEqual(errors,[]);
}
async function state(){
  return page.evaluate(()=>{
    const d=document.querySelector('.bench.hlr6'),q=s=>d.querySelector(s);
    return {...q('.r6-deck').dataset,time:q('.elapsed').textContent,layer:q('.r6-view').dataset.layer,
      active:q('.listing .on b')?.textContent,label:q('.r6-status strong').textContent,
      detail:q('.r6-status span').textContent,path:q('.exec-path')?.textContent,
      ready:!q('.step').disabled,mode:q('.r6-status').dataset.mode};
  });
}
async function waitLine(n){
  await page.waitForFunction(n=>Number(document.querySelector('.r6-deck')?.dataset.line)===n,n);
  const r=await state();
  assert.equal(+r.line,n);assert.equal(+r.active,n);
  return r;
}
async function open(lang='en',id,sight='live'){
  const d=input(id||'1-672');
  const url=new URL(root);url.hash='jepa4993';
  if(id)url.searchParams.set('layout',id);
  if(sight!=='live')url.searchParams.set('sight',sight);
  url.searchParams.set('lang',lang);
  console.log('open',url.href);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await ready();
  assert.equal(await pick('.table-source').inputValue(),'jepa4993');
  assert.equal(await pick('.table-task').inputValue(),d.task);
  assert.equal(await pick('.table-layout').inputValue(),d.layout);
  assert.equal(await pick('.table-layout').locator('option').count(),200);
  assert.equal(await pick('.table-shift').inputValue(),d.extra?'5':'0');
  if(d.index<2)assert.equal(await pick('.table-sight').inputValue(),sight);
  const first=await state();
  assert.equal(first.time,'0.000 s');assert.equal(first.mode,'ready');
  assert(await pick('.r6-view').isHidden());
  assert.equal(await pick('.toggle').textContent(),lang==='zh'?'运行':'Run');
  assert.equal(await page.locator('.bench.hlr6 .listing>div:not([hidden])').count(),162);
  return first;
}
async function next(){
  const i=+(await state()).images;
  await click('.r6-next');
  await page.waitForFunction(i=>+(document.querySelector('.r6-deck')?.dataset.images)>i,i);
  return waitLine(159);
}
async function shot(){
  return page.evaluate(async()=>{
    const rgba=document.querySelector('.r6-image').getContext('2d').getImageData(0,0,384,384).data;
    const rgb=rgba.filter((_,i)=>i%4!==3);
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',rgb)),x=>x.toString(16).padStart(2,'0')).join('');
  });
}
async function choose(selector,value){
  const old=await pick(selector).elementHandle();
  await pick(selector).selectOption(value);
  await page.waitForFunction(e=>!e.isConnected,old);
  await ready();
  assert.equal(await pick(selector).inputValue(),value);
  assert.equal((await state()).images,'0');
}
async function measure(w){
  await resize(w);
  const result=await page.evaluate(()=>{
    const root=document.querySelector('.bench.hlr6');
    const rect=s=>root.querySelector(s).getBoundingClientRect();
    const stage=rect('.stage'),view=rect('.viewport'),warnings=[];
    for(const sel of ['.stage-head select','.r6-camera','.r6-stamp','.r6-deck','.r6-actions button','.r6-actions select','.r6-view','.r6-clocks','.measure b']){
      for(const el of root.querySelectorAll(sel)){
        const b=el.getBoundingClientRect();
        if(!b.width)continue;
        if(b.left<stage.left-2||b.right>stage.right+2||b.top<stage.top-2||b.bottom>stage.bottom+2||
           el.tagName==='BUTTON'&&el.scrollWidth>el.clientWidth+3)warnings.push([sel,el.className,b.x,b.y,b.width,b.height]);
      }
    }
    return {width:innerWidth,page:document.documentElement.scrollWidth,view:[Math.round(view.width),Math.round(view.height)],warnings};
  });
  widths.push(result);
  console.log(result);
  if(mode!=='quick'){
    assert.deepEqual(result.warnings,[]);
    assert(result.view[1]>=190&&result.page<=w+2);
  }
  if([320,390,820,1024,1440].includes(w))await snap('ui-'+w);
}
async function finish(id,reference=true){
  await click('.pool-finish');
  await page.waitForFunction(()=>document.querySelector('.r6-deck')?.dataset.done==='true');
  const r=await state();
  console.log(id,r.mode,r.label,r.time,r.arena);
  if(reference&&rows?.has(id)){
    const row=rows.get(id);
    assert.equal(+r.arena,row.steps);
    assert.equal(r.mode,row.result.passed?'pass':'fail');
    assert.equal(+r.images,row.trace.length);
  }
  assert.deepEqual(errors,[]);
  return r;
}
function save(){
  writeFileSync(target,JSON.stringify({version:browser.version(),checks,widths,errors},null,2)+'\n');
}
try{
  await resize();
  const first=await open();
  await snap('ui-ready','.bench');
  const one=await next(),initial=await shot();
  assert.equal(one.time,'0.000 s');
  if(rows?.has('1-672'))assert.equal(initial,rows.get('1-672').trace[0].sha256);
  await click('.step');await waitLine(236);
  await click('[data-version="guide"]');
  assert(await pick('.guide-text h3').isVisible());
  await click('[data-version="raw"]');
  const sha=createHash('sha256').update(await pick('.compact').evaluate(e=>e.firstChild.data)).digest('hex');
  assert.equal(sha,manifest.source);
  await click('.step');
  await waitLine(237);
  await snap('ui-source','.bench');
  await click('[data-version="trace"]');
  await click('.r6-jump');
  const jump=await waitLine(270);
  assert.equal(+jump.arena,3898);
  await snap('ui-push','.bench');
  for(const w of [1440,1180,1024,821,820,700,430,390,360,320])await measure(w);
  await resize();
  const correction=await next();
  assert.equal(+correction.arena,4221);
  if(rows?.has('1-672'))assert.equal(await shot(),rows.get('1-672').trace[2].sha256);
  await click('.r6-photo');await snap('ui-inset');
  await click('.r6-photo');
  const end=await finish('1-672');
  assert.equal(end.time,'38.544 s');assert.equal(end.mode,'pass');
  await snap('ui-end','.bench');
  assert.equal(records.length,0,'Did not expect a result asset before inspection');
  await click('.r6-clocks');
  assert(await pick('.r6-details').isVisible());
  assert.equal(await page.locator('.r6-details tbody tr').count(),14);
  await pick('.r6-details [data-outcome]').waitFor();
  assert.equal(records.length,1);
  assert.equal(await page.locator('.r6-details [data-outcome]').count(),3);
  assert.deepEqual(await page.locator('.r6-details [data-outcome]').evaluateAll(list=>list.map(e=>e.dataset.outcome)),['pass','pass','pass']);
  assert.deepEqual(await page.locator('.r6-details [data-outcome] span:last-child').allTextContents(),['38.544 s','38.544 s','38.544 s']);
  assert.equal(await page.locator('.r6-details a[href*="cue=repair"]').count(),+end.fix);
  await snap('ui-joints','.r6-details');
  await click('.r6-details button');
  await click('[data-layer="fit"]');
  assert.equal((await state()).layer,'fit');
  await click('[data-layer="mask"]');
  assert.equal((await state()).layer,'mask');
  await click('.reset');
  await page.waitForFunction(()=>document.querySelector('.r6-deck')?.dataset.images==='0');
  assert(await pick('.r6-view').isHidden());
  checks.push({id:'1-672',first,one,initial,sha,jump,correction,end});save();

  if(mode!=='quick'){
    await choose('.table-sight','stale');
    await next();const frozen=await shot();
    await next();assert.equal(await shot(),frozen);
    await click('[data-layer="now"]');assert.notEqual(await shot(),frozen);
    const alt=await finish('1-672',false);
    assert.equal(alt.mode,'fail');assert.equal(alt.time,'38.800 s');
    await snap('ui-frozen');
    await choose('.table-shift','5');
    assert.equal(await pick('.table-layout').inputValue(),'1-672');
    await choose('.table-block','7');
    assert.equal(await pick('.table-layout').inputValue(),'7-672');
    await choose('.table-task','marker');
    assert.equal(await pick('.table-layout').inputValue(),'7-4');
    await choose('.table-layout','7-5');
    assert.equal(await pick('.table-shift').inputValue(),'5');
    checks.push({id:'1-672',sight:'stale',end:alt});save();
    await resize(390);await open('zh','7-2');
    await next();await measure(320);await measure(390);
    await snap('ui-zh');
    await resize(1220);
    for(const [id,lang] of [['1-2','zh'],['1-4','en'],['1-6','zh'],['1-8','en'],['1-0','zh']]){
      await open(lang,id);
      await click('.r6-jump');
      await page.waitForFunction(()=>+document.querySelector('.r6-deck')?.dataset.arena>0);
      const at=await state();
      await snap('ui-at-'+id);
      const end=await finish(id);
      checks.push({id,lang,at,end});save();
    }
  }
}catch(e){
  console.error(e,errors);
  console.error(await page.evaluate(()=>document.querySelector('.runstate')?.textContent));
  await page.screenshot({path:target+'.png'});
  save();throw e;
}finally{await browser.close()}
