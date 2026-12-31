// Public UI only. No worker injection, fixture scores or manual scene changes.
import {createRequire} from 'node:module';
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {plan} from '../../../docs/lab/pen/stages/options.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const base=process.env.SITE||'http://127.0.0.1:4292/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
const p=await browser.newPage({viewport:{width:1400,height:932},reducedMotion:'reduce'});
p.setDefaultTimeout(52000);
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
const q=s=>p.locator('.bench '+s), click=s=>q(s).click();
const visible=s=>q(s).waitFor({state:'visible'});
const text=s=>q(s).innerText();
const read=s=>q(s).textContent();
async function ready(grip,seed){
  await p.waitForFunction(g=>location.search.includes('grip='+g)&&
    document.querySelector('.bench .pool-finish:enabled')&&document.querySelector('.bench .step:enabled'),grip);
  assert.equal(new URL(p.url()).searchParams.get('grip'),grip);
  assert.equal(await q('.opening-seed select').inputValue(),String(seed));
  if(await q('.toggle').evaluate(b=>b.closest('.bench').classList.contains('playing')))await click('.toggle');
  await p.locator('.bench:not(.playing) .toggle').waitFor();
}
async function load(grip,seed,zh=false,explicit=true){
  await p.goto(base+'?grip='+grip+(explicit?'&seed='+seed:'')+(zh?'&lang=zh':'')+'#pen',{waitUntil:'domcontentloaded'});
  await ready(grip,seed);
}
async function step(n=1){
  for(let i=0;i<n;i++){
    const before=await read('.watch');
    await click('.step');
    await p.waitForFunction(b=>document.querySelector('.bench .watch').textContent!==b,before,{timeout:8000});
  }
}
async function finish(outcome,turns){
  await click('.pool-finish');
  await q('.pool-finish').waitFor({state:'hidden'});
  await p.waitForFunction(s=>document.querySelector('.bench .measure')?.textContent.includes(s),outcome);
  if(turns)assert((await read('.measure')).includes(turns),await text('.measure'));
}
async function geom(mode,widths=[1400,1050,900,710,540,460,420,390,360,320]){
  for(const width of widths){
    await p.setViewportSize({width,height:932});
    await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
    const issues=await q('.stage').evaluate(el=>{
      const errs=[];
      const find=s=>[...el.querySelectorAll(s)];
      if(document.documentElement.scrollWidth>innerWidth+1)errs.push('page');
      for(const n of find('.stage-head,.measure'))if(n.scrollWidth>n.clientWidth+2)errs.push(n.className);
      const rect=s=>find(s).map(n=>[n.className,n.getBoundingClientRect()]).filter(([,r])=>r.width&&r.height);
      const boxes=rect('.stage-head strong,.opening-seed,.opening-picker,.elapsed,.pen-grip,.opening-jump,.opening-strip,.pool-finish,.home,.measure');
      for(const [i,[k,a]] of boxes.entries()){
        const e=el.getBoundingClientRect();
        if(a.right>e.right+1||a.left<e.left-1)errs.push(k+' clipped');
        for(const [l,b] of boxes.slice(0,i))if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
          errs.push(k+' / '+l);
      }
      return errs;
    });
    if(issues.length)errors.push([mode,width,issues]);
  }
  await p.setViewportSize({width:1400,height:932});
}
async function packed(grip,col,first,offset){
  await click('[data-version="raw"]');
  const original=await read('.opening-raw');
  assert.equal(createHash('sha256').update(original).digest('hex'),plan(grip).digest);
  const stride=plan(grip).key==='spin'?32:8;
  const table=await q('.opening-raw>span').evaluateAll(spans=>spans.map(n=>n.className));
  assert.equal(table.length,22*stride);
  assert.equal(table.filter(s=>s.includes('active-param')).length,22);
  assert.equal(table.filter(s=>s.includes('active-shift')).length,offset==null?0:22);
  for(let j=0;j<22;j++){
    assert(table[j*stride+first+col].includes('active-param'),[grip,j,col,table.findIndex(s=>s.includes('active-param')),await read('.opening-strip .lit')].join('/'));
    if(offset!=null)assert(table[j*stride+offset+col].includes('active-shift'));
  }
  await click('[data-version="trace"]');
}
try{
  await load('catch995',845239,false,false);
  await step(6);
  assert.match(await text('.exec-path'),/play/);
  assert.equal(await q('.opening-strip').isVisible(),false);
  await step(4);
  assert.equal(await text('.opening-strip b'),'Catch');
  assert.equal(await text('.opening-strip .lit'),'1');
  await packed('catch995',1,8,16);
  await step();
  assert.match(await text('.exec-path'),/substep.*mj_step/);
  await click('.exec-button');
  assert.match(await text('.exec-list'),/mj_step\)? ×4/);
  await click('.exec-button');
  await click('[data-version="guide"]');
  assert.match(await text('.opening-equation'),/packed\[9\][\s\S]+packed\[17\]/);
  await q('.opening-angles select').selectOption('21');
  assert.match(await text('.opening-equation'),/packed\[681\][\s\S]+packed\[689\]/);
  await click('.opening-angles summary');
  assert.equal(await q('.opening-angles tbody tr').count(),22);
  await click('[data-version="trace"]');
  await geom('catch');
  await step(71);
  assert.equal(await text('.opening-strip b'),'Adjust');
  await packed('catch995',1,24,16);
  await click('.opening-jump');
  await p.waitForFunction(()=>document.querySelector('.opening-strip b')?.textContent==='Spin');
  assert.match(await text('.elapsed'),/0\.960/);
  await packed('catch995',Number(await text('.opening-strip .lit')),0);
  await finish('Pass');
  await click('[data-test-grip="catch995-base"]');
  await ready('catch995-base',845239);
  await finish('Dropped');
  console.log('Catch and adjustment, target indices, raw text, calls, control ticks and baseline OK');
  await load('settle',845241,false,false);
  await step(10);
  assert.equal(await read('.opening-strip b'),'Hold');
  await packed('settle',1,0);
  await geom('wait');
  await click('.opening-jump');
  await p.waitForFunction(()=>document.querySelector('.opening-strip b')?.textContent==='Spin');
  assert.match(await text('.elapsed'),/0\.620/);
  await finish('Pass','26.03');
  await click('[data-test-grip="settle-skip"]');
  await ready('settle-skip',845241);
  await finish('Dropped','0.03');
  assert.match(await text('.elapsed'),/1\.730/);
  await q('.pen-grip select').selectOption('catch995-wide');
  await ready('catch995-wide',845241);
  await click('.opening-jump');
  await visible('.opening-strip:not([hidden])');
  await geom('wide');
  await q('.opening-seed select').selectOption('845346');
  await ready('catch995-wide',845346);
  await finish('Pass','30.58');
  await click('[data-test-grip="catch995-wide-thick"]');
  await ready('catch995-wide-thick',845346);
  await click('.opening-jump');
  await p.waitForFunction(()=>document.querySelector('.elapsed')?.textContent.includes('0.000')&&
    document.querySelector('.opening-strip:not([hidden]) .lit')&&document.querySelector('.step:enabled'));
  await packed('catch995-wide-thick',Number(await text('.opening-strip .lit')),0);
  console.log('Optional hold, ablation, wide baseline, same seed and pass at 845346 OK');
  await load('look',1845240,true);
  await click('.opening-jump');
  await visible('.opening-strip:not([hidden])');
  await geom('sensor');
  await finish('落地');
  assert.match(await text('.measure'),/28/);
  await q('.opening-picker select').selectOption('look-direction');
  await ready('look-direction',1845240);
  await finish('通过','30.77');
  assert.match(await text('.measure'),/29/);
  await q('.opening-seed select').selectOption('1845257');
  await ready('look-direction',1845257);
  await finish('落地');
  await q('.opening-picker select').selectOption('look');
  await ready('look',1845257);
  await finish('通过','30.75');
  console.log('Camera masks, change of outcome in both directions and Chinese controls OK');
  assert.deepEqual(errors,[]);
}catch(err){
  console.error('Last state',p.url(),await text('.measure'),await text('.watch'),errors);
  throw err;
}finally{await browser.close()}
