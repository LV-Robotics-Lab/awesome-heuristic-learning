// Check the actual Tabletop controls, original source, worker packets and
// renderer. The listeners below observe live state and never supply poses.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright');
const base=process.argv[2]||'http://127.0.0.1:47317/';
const dir=process.env.SNAPSHOTS;
if(dir)await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.env.CHANNEL||'chrome',
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
const errors=[];
const page=await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block',viewport:{width:1440,height:940}});
page.setDefaultTimeout(45000);
await page.route('**/*',route=>{
  const u=new URL(route.request().url());
  return u.origin===new URL(base).origin||u.protocol==='data:'||u.protocol==='blob:'?route.continue():route.abort();
});
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.status()>=400&&r.url().includes('/lab/pz3/'))errors.push(r.url())});
await page.addInitScript(()=>{
  const W=window.Worker;
  window.Worker=class extends W{
    constructor(...args){
      super(...args);
      this.addEventListener('message',({data:s})=>{
        if(s.error)window.issue=s.error;
        if(!s.pz3)return;
        if(s.start)window.init=s;
        window.received=(window.received||0)+1;
        window.current=s;
      });
    }
  };
});
const node=s=>page.locator(s);
async function picture(name){
  if(dir)await node('.bench').screenshot({path:dir+'/'+name+'.png'});
}
async function snapshot(){
  return page.evaluate(()=>{
    const {pz3:a,time,score,line,piperStep,pushStep,trace,pos,rot}=window.current;
    const badge=document.querySelector('.pzm-status');
    const range=CSS.highlights.get('piper-current');
    return {a,time,score,piperStep,pushStep,mask:window.current.mask,pos:Array.from(pos),rot:Array.from(rot),
      calls:trace.ops.at(-1)?.calls?.map(c=>c.path)||[],last:init.lines[line],label:badge.textContent,
      step:Number(badge.dataset.step),raw:document.querySelector('.watch output').textContent,
      highlighted:range?[...range][0].toString():null,row:a.at?init.raw.split('\n')[a.at.line-1]:null};
  });
}
async function update(selector,value){
  const was=await page.evaluate(()=>window.received);
  if(value===undefined)await node(selector).click();
  else await node(selector).selectOption(String(value));
  await page.waitForFunction(i=>window.issue||window.received>i&&
    (window.current.done||document.querySelector('.jepa4plus1 .step:enabled')),was);
  assert.equal(await page.evaluate(()=>window.issue),undefined);
  const a=await snapshot();
  assert.equal(a.piperStep,a.step);
  return a;
}
async function layout(width){
  await page.setViewportSize({width,height:940});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const issues=await page.evaluate(()=>{
    const els=[...document.querySelectorAll('.jepa4plus1 .stage-head select,.jepa4plus1 .stage-head .elapsed,'+
      '.jepa4plus1 .measure>span,.jepa4plus1 .viewport button,.jepa4plus1 .home,.pzm-status')].filter(x=>x.offsetHeight);
    const list=[];
    for(const el of els){
      const a=el.getBoundingClientRect();
      if(a.right>innerWidth+.5||a.left<0||el.scrollWidth>el.clientWidth+2)list.push([el.className,'clip']);
      for(const y of els.slice(els.indexOf(el)+1)){
        const b=y.getBoundingClientRect();
        if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&
           Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)list.push([el.className,y.className]);
      }
    }
    if(document.documentElement.scrollWidth>innerWidth+1)list.push('body');
    return list;
  });
  assert.deepEqual(issues,[],width+' '+JSON.stringify(issues));
}
const widths=[320,375,434,768,915,1024,1220,1440];
async function ready(rev,task){
  await page.waitForFunction(({rev,task})=>window.issue||window.current?.start&&
    document.querySelector('.pz3 .step:enabled')&&
    document.querySelector('.table-revision')?.value===rev&&
    document.querySelector('.table-task')?.value===task,{rev,task});
  assert.equal(await page.evaluate(()=>window.issue),undefined);
  assert.equal(await node('.table-source').inputValue(),'jepa4plus1');
  assert.equal(await node('.program-size').textContent(),rev==='state'?'1,449 B':'4,391 B');
  assert(await page.evaluate(()=>current.piperStep===0&&current.score==null&&current.line===-1));
}
async function origin(a){
  if(!a.a.at)return;
  const num=a.a.at.line??a.a.at;
  const selected=await page.evaluate(num=>{
    const raw=init.raw,split=raw.startsWith('# v3/sim/policy_aoi.py');
    const section=(num< -10000?'disturbance.py':num<0?'aoi/__init__.py':'v3/sim/policy_aoi.py');
    const i=Math.abs(num)%10000;
    const text=split?raw.split('# '+section+'\n')[1]:raw;
    return {name:(split?section.split('/').at(-1):'policy.py')+' · L'+i,row:text.split('\n')[i-1]};
  },num);
  assert.equal(a.raw,selected.name);
  assert.equal(a.highlighted,a.a.at.span?selected.row.slice(...a.a.at.span):selected.row);
}
async function finish(){
  const a=await update('.pool-finish');
  assert(a.score&&a.piperStep>0);
  assert.equal(a.piperStep,Math.round(a.score.seconds*500));
  if(a.score.dual_steps!==undefined){
    const values=await node('.measure').first().innerText();
    assert(values.includes(a.score.dual_steps+' / 540'),values);
    assert(values.includes(a.score.degrees.toFixed(3)+'°'),values);
  }
  return a;
}
async function testPair(task,lang){
  const step={pods:325,marker:650,cube:325}[task];
  await ready('aoi',task);
  await node('[data-version="raw"]').click();
  let last=await snapshot(),checks=0;
  for(let i=0;i<18;i++){
    const s=await update('.step');
    if(s.a.at){await origin(s);checks++}
    if(s.last==='mj_step(m, d)'){
      assert.equal(s.piperStep,last.piperStep+1);
      break;
    }
    assert.equal(s.piperStep,last.piperStep);
    assert.deepEqual(s.pos,last.pos);
    assert.deepEqual(s.rot,last.rot);
    last=s;
  }
  assert(checks>1);
  const a=await update('.pzm-jump');
  await node('[data-version="raw"]').click();await origin(await snapshot());
  assert.equal(a.piperStep,step);
  assert.equal(a.a.scans,step/325+1);
  assert(a.a.shift&&a.a.decision&&a.a.objects.length);
  assert(await node('.pz-photo').isVisible());
  await node('[data-version="trace"]').click();
  for(const w of widths)await layout(w);
  await picture(lang+'-'+task);
  await node('.pz-photo').click();
  assert.equal(await node('.pz-frame').getAttribute('width'),'400');
  await picture(lang+'-'+task+'-sensor');
  await node('.pz-photo').click();
  const rescanned=await finish();
  assert(rescanned.score.passed);
  await node('.pzm-other').click();
  await ready('first',task);
  await node('[data-version="raw"]').click();
  for(let i=0;i<4;i++)await origin(await update('.step'));
  const kept=await update('.pzm-jump');
  assert.equal(kept.a.scans,1);
  await node('[data-version="trace"]').click();
  const initial=await finish();
  assert.equal(initial.a.scans,1);
  assert(!initial.score.passed);
  assert(await node('.pzm-pair').isVisible());
  for(const w of widths)await layout(w);
  await picture(lang+'-'+task+'-first');
  console.log(lang,task,a.piperStep,a.a.decision.correction,initial.label);
}
try{
  for(const lang of ['en','zh']){
    await page.goto(base+'?lang='+lang+'#jepa4plus1',{waitUntil:'domcontentloaded'});
    await testPair('pods',lang);
    await node('.pzm-other').click();await ready('aoi','pods');
    await node('.table-task').selectOption('cube');
    await testPair('cube',lang);
    await node('.pzm-other').click();await ready('aoi','cube');
    await node('.table-task').selectOption('marker');
    await testPair('marker',lang);
    await node('.table-revision').selectOption('state');
    await ready('state','marker');
    await node('.table-task').selectOption('jepa');
    await ready('state','jepa');
    await node('.table-layout').selectOption('state-jepa-410-BANANA-normal');
    await ready('state','jepa');
    assert.equal(await node('.table-layout').inputValue(),'state-jepa-410-BANANA-normal');
    await node('[data-version="raw"]').click();
    const hold=await update('.pzm-jump');
    await node('[data-version="raw"]').click();await origin(await snapshot());
    assert(hold.a.decision);
    for(const w of widths)await layout(w);
    await picture(lang+'-state');
    await node('.pzm-wide').click();
    assert((await finish()).score.passed);
    await picture(lang+'-word');
    await node('.table-revision').selectOption('v2');
    await page.waitForSelector('.jepa4plus1:not(.pz3) .step:enabled');
    assert.equal(await node('.program-size').textContent(),'23,423 B');
    await node('.table-revision').selectOption('aoi');
    await ready('aoi','jepa');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
