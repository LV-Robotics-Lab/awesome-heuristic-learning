// Exercise the normal Tabletop UI, the real simulation worker and source pane.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.env.BASE||'http://127.0.0.1:4198/';
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:1440,height:940},serviceWorkers:'block'});
page.setDefaultTimeout(45000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='warning'&&!m.text().includes('WebGL'))console.warn(m.text())});
if(process.env.DOCK_ROOT){
  assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(base).hostname));
  const files=['scene.py','experiment.py','policy.py','characters/policy499.py','characters/score.py','characters/locked.json'];
  for(const name of files)await page.route(base+'media/sources/pods499/'+name,async r=>
    r.fulfill({body:await readFile(resolve(process.env.DOCK_ROOT,'docklab',name))}));
}
if(process.env.NETWORK)await page.route(base+'media/sources/**',r=>r.fulfill({status:404,body:''}));
await page.addInitScript(()=>{
  const Worker=globalThis.Worker;
  window.Worker=class extends Worker{
    constructor(...args){
      super(...args);
      this.addEventListener('message',({data:s})=>{
        if(s.error)window.dockError=s.error;
        if(!s.dock)return;
        if(s.start)window.opening=s;
        window.received=(window.received||0)+1;
        window.current=s;
      });
    }
  };
});
const node=name=>page.locator(name);
async function picture(name,selector='.bench'){
  if(process.env.SCREENS)await node(selector).screenshot({path:resolve(process.env.SCREENS,'pods-'+name+'.png')});
}
async function ready(k){
  await page.waitForFunction(seed=>window.dockError||
    document.querySelector('.pods499 .step:enabled')&&window.current?.start&&window.current?.dock.seed===seed,k);
  assert.equal(await page.evaluate(()=>window.dockError),undefined);
  assert.equal(await node('.table-source').inputValue(),'airpods499');
  assert.equal(await node('.table-layout').inputValue(),String(k));
  assert.ok(await page.evaluate(()=>{
    const {dock:s,shapes,done,line}=window.current;
    return !s.result&&!s.eye&&!s.target&&!s.moves&&!s.reads&&s.op==='boot'&&
      s.attempts.flat().length===0&&!done&&line===-1&&shapes.length>200&&
      ['shoulder','elbow','wrist','ear0','ear1','dock'].every(name=>shapes.some(o=>o.body===name));
  }));
  assert.equal(await node('.pods-byte.used').count(),0);
  assert.equal(await node('.pods-byte').count(),11);
}
async function click(selector,value){
  const was=await page.evaluate(()=>window.received);
  if(value!==undefined)await node(selector).selectOption(String(value));
  else await node(selector).click();
  await page.waitForFunction(n=>window.dockError||window.received>n,was);
  assert.equal(await page.evaluate(()=>window.dockError),undefined);
}
async function source(){
  const expected=await page.evaluate(()=>{
    const {dock:s,line}=window.current;
    const id=s.line;
    const which=id>0?'policy499.py':id< -s.scoreOffset?'score.py':'experiment.py';
    const n=id>0?id:Math.abs(id)-(which==='score.py'?s.scoreOffset:0);
    const raw=document.querySelector('.compact').firstChild.data;
    const row=raw.split('# '+which+'\n')[1].split('\n')[n-1];
    const mark=[...CSS.highlights.get('piper-current')][0].toString();
    const shown=document.querySelector('.watch output').textContent;
    return [row.length>0,mark===row,row.trim()===window.opening.lines[line],
      shown===which+' · L'+n,s.lines.includes(id)];
  });
  assert.ok(expected.every(Boolean),'Source cursor '+JSON.stringify(expected));
}
async function step(op,call){
  const old=await page.evaluate(()=>[window.current.time,Array.from(window.current.pos)]);
  await click('.step');
  const now=await page.evaluate(()=>{
    const {dock:s,time,done,trace,pos}=window.current;
    const visits=trace.ops.at(-1);
    return {s,time,done,calls:visits.calls.map(r=>r.path),pos:Array.from(pos)};
  });
  assert.equal(now.s.op,op);assert.equal(now.s.result,null);assert.equal(now.done,false);
  if(call)assert.ok(now.calls.some(p=>p.endsWith(call)),JSON.stringify(now.calls));
  if(op!=='move'){
    assert.equal(now.time,old[0]);assert.deepEqual(now.pos,old[1]);
  }else assert.ok(Math.abs(parseFloat(now.time)-parseFloat(old[0])-.01)<1e-9);
  if(await node('[data-version="raw"]').getAttribute('aria-pressed')==='true')await source();
  return now.s;
}
async function evidence(){
  await node('.check-toggle').click();
  const panel=node('#run-checks');await panel.waitFor();
  const words=await panel.innerText();
  assert.match(words,/499/);assert.match(words,/512/);
  const links=await panel.locator('a').evaluateAll(list=>list.map(a=>a.href));
  for(const file of ['README.md','checks.json'])assert.ok(links.some(x=>x.endsWith('/tools/pods499/'+file)));
  await node('.check-toggle').press('Escape');await panel.waitFor({state:'hidden'});
}
async function widths(){
  const box=node('.pods-search');
  await box.click();assert.equal(await box.getAttribute('aria-expanded'),'true');
  for(const width of [1440,1150,1024,850,720,530,390,360,320]){
    await page.setViewportSize({width,height:940});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const data=await page.evaluate(()=>{
      const viewport=document.querySelector('.viewport').getBoundingClientRect();
      const box=document.querySelector('.pods-search');
      const card=box.getBoundingClientRect();
      const within=card.left>=viewport.left-1&&card.right<=viewport.right+1&&
        card.top>=viewport.top-1&&card.bottom<=viewport.bottom+1;
      const row=document.querySelector('.stage-head');
      return [document.documentElement.scrollWidth<=innerWidth+1,row.scrollWidth<=row.clientWidth+1,
        within,box.scrollWidth<=box.clientWidth+1];
    });
    assert.ok(data.every(Boolean),'Viewport '+width+' '+JSON.stringify(data));
    if([320,1440].includes(width))await picture(width);
  }
  await box.press('Escape');assert.equal(await box.getAttribute('aria-expanded'),'false');
  await picture('phone');
  await page.setViewportSize({width:1440,height:940});
}
async function finish(ok,count,timeout=false){
  await click('.pool-finish');
  const s=await page.evaluate(()=>window.current.dock);
  assert.equal(s.result.ok,ok);assert.equal(s.result.timeout,timeout);
  assert.equal(s.moves,count);assert.equal(s.result.steps,10*count);
  assert.equal(s.measures.length,2);
  assert.ok(await page.evaluate(()=>window.current.done));
  await node('[data-version="raw"]').click();await source();
  return s;
}
try{
  await page.goto(base+'#airpods499',{waitUntil:'domcontentloaded'});
  await ready(3);await evidence();
  assert.equal(await node('.table-layout option').count(),224);
  assert.match(await node('.original-link').getAttribute('href'),/\/policy499\.py$/);
  await picture('start');await picture('stage','.viewport');
  await picture('layout','.lab-note');
  const look=await step('look','trial › observe');
  assert.equal(look.eye.length,3);assert.ok(look.eye.every(row=>row.length===3));
  await node('.pods-search').click();
  assert.equal(await node('.pods-poses > span').count(),12);
  await picture('eye');await node('.pods-search').press('Escape');
  await node('[data-version="raw"]').click();await source();
  for(const [op,call] of [['select','drive › play'],['aim','play › exp'],['elbow','play › arccos'],
    ['shoulder','play › angle'],['grip'],['interpolate','play › linspace']])await step(op,call);
  assert.equal(await node('.pods-byte.used').count(),1);
  const command=await step('command','drive › play');assert.equal(command.target.length,6);
  const applied=await step('apply','measure › trial');assert.deepEqual(applied.applied,command.target);
  await step('move','trial › mj_step');await step('contacts','trial › mj_forward');
  await node('[data-version="trace"]').click();
  await click('.pods-jump');
  const at=await page.evaluate(()=>window.current.dock);
  assert.equal(at.op,'contacts');assert.equal(at.j,6);assert.equal(at.sample,at.ts[6]);
  assert.deepEqual(at.attempts,[[[0,0,0]],[]]);assert.equal(at.reads,0);assert.equal(at.result,null);
  assert.ok(await page.evaluate(()=>{
    const box=document.querySelector('.scrollcode').getBoundingClientRect();
    const line=document.querySelector('.listing .on>.statement').getBoundingClientRect();
    return line.top>=box.top-1&&line.bottom<=box.bottom+1;
  }),'Go to probe should keep the highlighted operation in view');
  await picture('first');
  await node('.pods-view').click();await picture('dock','.viewport');
  await node('.pods-view').click();await picture('jaws','.viewport');
  await node('.home').click();
  await node('[data-version="raw"]').click();
  for(const op of ['select','aim','elbow','shoulder','grip','interpolate'])await step(op);
  const probe=await step('probe','play › z');
  assert.deepEqual(probe.probe,[at.lift]);assert.equal(probe.reads,1);
  const emit=await step('command');
  assert.equal(emit.target[2],at.lift-.0003);assert.equal(emit.sample,1);
  await node('[data-version="trace"]').click();await node('.exec-button').click();
  assert.match(await node('#exec-calls').innerText(),/play/);
  await picture('calls');await node('.exec-button').click();
  await widths();
  const final=await finish(true,2396);
  assert.equal(final.reads,506);assert.deepEqual(final.attempts.map(a=>a.length),[10,1]);
  await picture('done');
  await node('[data-version="trace"]').click();
  await node('.speed select').selectOption('1');
  await click('.toggle');
  await page.waitForFunction(()=>window.current.dock.moves>2&&!window.current.dock.result);
  await node('.toggle').click();
  await page.waitForFunction(()=>document.querySelector('.runstate').innerText.includes('Paused'));
  await page.waitForTimeout(320);
  const pause=await page.evaluate(()=>[window.received,window.current.time,window.current.dock.op]);
  await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(()=>[window.received,window.current.time,window.current.dock.op]),pause);
  await click('.reset');
  assert.ok(await page.evaluate(()=>!window.current.dock.eye&&!window.current.dock.result&&!window.current.dock.moves));
  await click('.table-task','test');await ready(30000);
  assert.equal(await node('.table-layout option').count(),512);
  await click('.table-layout',30007);await ready(30007);
  await finish(false,1370);await picture('failure');
  await click('.table-layout',30237);await ready(30237);
  await finish(false,4000,true);
  await page.goto(base+'?task=stress&layout=40000&lang=zh#airpods499',{waitUntil:'domcontentloaded'});
  await ready(40000);await evidence();
  assert.equal(await node('.table-layout option').count(),128);
  assert.match(await node('.pods-jump').innerText(),/探孔/);
  await step('look');await picture('zh');
  await finish(true,1370);
  assert.deepEqual(errors,[]);
  console.log('Verified commands, movement, contacts, initial estimate, probe feedback, live source in three files, calls, two cameras, pause, loop, reset, pass, failure, timeout, Chinese and nine widths.');
} catch (e) {
  console.error(await page.evaluate(()=>[window.dockError,window.current?.dock?.op,document.querySelector('.runstate')?.textContent]),errors);
  if(process.env.SCREENS)await page.screenshot({path:resolve(process.env.SCREENS,'pods-error.png')});
  throw e;
}finally{await browser.close()}
