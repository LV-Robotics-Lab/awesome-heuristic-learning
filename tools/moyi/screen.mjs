// Exercise production controls and listen to the worker with no substitute state.
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const site=process.argv[2]||'http://127.0.0.1:4216/';
const dir=process.env.SNAPSHOTS;
if(dir)await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
const errors=[],page=await browser.newPage({reducedMotion:'reduce',viewport:{width:1440,height:940}});
page.setDefaultTimeout(60000);
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.status()>=400&&r.url().includes('/lab/moyi/'))errors.push(r.url())});
await page.addInitScript(()=>{
  const W=window.Worker;
  window.Worker=class extends W{
    constructor(...args){
      super(...args);
      this.addEventListener('message',({data})=>{
        if(data.error)window.issue=data.error;
        if(data.moyi){
          if(data.start)window.init=data;
          window.seq=(window.seq||0)+1;
          window.s=data;
        }
      });
    }
  };
});
const q=a=>page.locator(a);
async function shot(name){
  if(dir)await q('.bench').screenshot({path:dir+'/'+name+'.png'});
}
async function update(selector,value){
  const seq=await page.evaluate(()=>window.seq||0);
  if(value===undefined)await q(selector).click();
  else await q(selector).selectOption(String(value));
  await page.waitForFunction(n=>window.issue||window.seq>n&&document.querySelector('.moyi .step')&&
    (s.done||document.querySelector('.moyi .step:enabled')),seq);
  assert.equal(await page.evaluate(()=>window.issue),undefined);
  return snapshot();
}
async function snapshot(){
  return page.evaluate(()=>{
    const {moyi:a,line,time,score,piperStep,pushStep,lid,lidContact,trace}=s;
    return {a,line,time,score,piperStep,pushStep,lid,lidContact,calls:trace.ops.at(-1)?.calls?.map(c=>c.path),
      last:init.lines[line],path:document.querySelector('.watch output').textContent,
      step:+document.querySelector('.moyi-phase').dataset.step,caption:document.querySelector('.moyi-phase').textContent};
  });
}
async function layout(width){
  await page.setViewportSize({width,height:920});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const bad=await page.evaluate(()=>{
    const sel='.moyi .stage-head select,.moyi .stage-head .elapsed,.moyi .measure>span,.moyi-jump,.moyi .pool-finish,.moyi .home,.moyi .moyi-phase';
    const els=[...document.querySelectorAll(sel)].filter(x=>x.offsetHeight);
    const rect=x=>x.getBoundingClientRect();
    const list=[];
    for(const el of els){
      const a=rect(el);
      if(a.right>innerWidth+.5||a.left<0||el.scrollWidth>el.clientWidth+2)list.push(el.className);
      for(const y of els.slice(els.indexOf(el)+1)){
        const b=rect(y);
        if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&
           Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)list.push([el.className,y.className]);
      }
    }
    if(document.documentElement.scrollWidth>innerWidth+1)list.push('body');
    return list;
  });
  assert.deepEqual(bad,[],String(width)+' '+JSON.stringify(bad));
}
try{
  for(const lang of ['en','zh']){
    await page.goto(site+'?lang='+lang+'#jepa2985');
    await page.waitForFunction(()=>window.issue||window.init&&document.querySelector('.moyi .step:enabled'));
    assert.equal(await page.evaluate(()=>window.issue),undefined);
    assert.equal(await page.evaluate(()=>new TextEncoder().encode(init.raw).length),2985);
    await q('[data-version="raw"]').click();
    let a=await update('.bench .step');
    assert.equal(a.line,0);assert.equal(a.time,'0.000 s');
    a=await update('.bench .step');assert.equal(a.a.at.line,14);
    assert.equal(a.path,'policy.py · L14');
    a=await update('.bench .step');assert.equal(a.a.at.line,37);
    assert(a.calls.includes('tick › Policy.step › run › pick › F'));
    assert.equal(a.path,'policy.py · L37');
    a=await update('.bench .step');assert.equal(a.a.at.line,43);
    assert(a.calls.includes('tick › Policy.step › run › M'));
    await q('[data-version="trace"]').click();
    for(let i=0;i<3;i++)a=await update('.bench .step');
    assert.equal(a.last,'mj_step(m, d)');assert.equal(a.time,'0.002 s');
    assert.equal(a.step,1);
    for(const width of [1440,1210,995,830,768,535,390,350,320]){
      await layout(width);
      if([1440,320].includes(width))await shot(lang+'-start-'+width);
    }
    await layout(1400);
    a=await update('.moyi-jump');
    assert(a.a.reason&&a.a.reason.includes('k = 1 · l = 1'));
    assert(a.caption.includes(a.a.change));assert(a.piperStep>a.pushStep);
    await shot(lang+'-push');
    a=await update('.pool-finish');assert(a.score.passed);
    assert.equal(a.score.push_target,'active');assert.equal(a.score.push_mm,39.09);
    await update('.table-layout',2);
    a=await update('.moyi-jump');assert.match(a.a.reason,/k = 1 · l = 2/);
    a=await update('.pool-finish');assert.equal(a.score.push_target,'placed');assert(a.score.passed);
    await update('.table-layout',1);
    await update('.table-task','pods');
    a=await update('.moyi-jump');assert(a.lidContact);assert(a.lid<1.93);
    await shot(lang+'-touch');
    a=await update('.pool-finish');
    assert(a.score.passed&&a.score.lid_contact&&a.score.lid_gap_deg<=4);
    await shot(lang+'-closed');
    await layout(320);
    await shot(lang+'-closed-320');
    await update('.table-revision',5);assert.equal(new URL(page.url()).searchParams.get('shift'),'5');
    if(lang==='en')for(const task of ['cube','marker','jepa']){
      await update('.table-task',task);
      a=await update('.moyi-jump');assert(a.piperStep>0);
      await layout(320);await layout(1250);await shot(lang+'-'+task);
      a=await update('.pool-finish');assert(a.score.passed);
    }
    console.log(lang,'verified source, calls, physics, checkpoints, 2 pushes, lid, offsets and layout');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
