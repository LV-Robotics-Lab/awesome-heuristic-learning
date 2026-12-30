// Check the actual Tabletop controls, original source, worker packets and
// renderer. The listeners below observe live state and never supply poses.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4338/';
const dir=process.env.SNAPSHOTS;
if(dir)await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.env.CHANNEL||'chrome',
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
const errors=[];
const page=await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block',viewport:{width:1440,height:940}});
page.setDefaultTimeout(90000);
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.status()>=400&&r.url().includes('/lab/piper3658/'))errors.push(r.url())});
await page.addInitScript(()=>{
  const W=window.Worker;
  window.Worker=class extends W{
    constructor(...args){
      super(...args);
      this.addEventListener('message',({data:s})=>{
        if(s.error)window.issue=s.error;
        if(!s.piper3658)return;
        if(s.start)window.init=s;
        window.received=(window.received||0)+1;
        window.current=s;
      });
    }
  };
});
async function observer(){
  await page.evaluate(async()=>{
    const {Scene}=await import('./lab/vendor/three.module.min.js');
    const onRender=Scene.prototype.onBeforeRender;
    window.metrics={frames:0,bodies:0,issues:[]};
    Scene.prototype.onBeforeRender=function(renderer,...args){
      if(renderer.domElement.classList.contains('robot-view')&&window.current){
        const m=window.metrics,s=window.current;
        const nodes=this.children.filter(o=>o.isGroup&&!o.matrixAutoUpdate);

        m.frames++;m.bodies+=nodes.length;
        function matches(s){
          if(!s||nodes.length!==s.pos.length/3)return false;
          for(let i=0;i<nodes.length;i++){
            const a=nodes[i].matrix.elements;
            for(let j=0;j<3;j++){
              if(a[12+j]!==s.pos[3*i+j])return false;
              for(let k=0;k<3;k++)if(a[4*k+j]!==s.rot[9*i+3*j+k])return false;
            }
          }
          return true;
        }
        if(!matches(s))m.issues.push({time:s.time,displayed:document.querySelector('.elapsed')?.textContent,
          step:s.piperStep,checkpoint:!!s.checkpoint});
      }
      return onRender?.call(this,renderer,...args);
    };
  });
}
const node=s=>page.locator(s);
async function picture(name){
  if(dir)await node('.bench').screenshot({path:dir+'/'+name+'.png'});
}
async function snapshot(){
  return page.evaluate(()=>{
    const {piper3658:a,time,score,line,piperStep,pushStep,trace,pos,rot}=window.current;
    const badge=document.querySelector('.p3658-phase');
    const range=CSS.highlights.get('piper-current');
    return {a,time,score,piperStep,pushStep,pos:Array.from(pos),rot:Array.from(rot),
      calls:trace.ops.at(-1)?.calls?.map(c=>c.path)||[],last:init.lines[line],label:badge.textContent,
      step:Number(badge.dataset.step),raw:document.querySelector('.watch output').textContent,
      highlighted:range?[...range][0].toString():null,row:a.at?init.raw.split('\n')[a.at.line-1]:null};
  });
}
async function ready(){
  await page.waitForFunction(()=>window.issue||window.current?.start&&document.querySelector('.piper3658 .step:enabled'));
  assert.equal(await page.evaluate(()=>window.issue),undefined);
  assert.equal(await node('.table-source').inputValue(),'piper3658');
  assert.equal(await node('.table-layout option').count(),500);
  assert(await page.evaluate(()=>new TextEncoder().encode(init.raw).length===3658&&
    !init.score&&!init.piper3658.decision&&!init.piperStep&&init.line===-1&&init.copula.bodies>=21));
}
async function update(selector,value){
  const was=await page.evaluate(()=>window.received);
  if(value===undefined)await node(selector).click();
  else await node(selector).selectOption(String(value));
  await page.waitForFunction(i=>window.issue||window.received>i&&
    (window.current.done||document.querySelector('.piper3658 .step:enabled')),was);
  assert.equal(await page.evaluate(()=>window.issue),undefined);
  const a=await snapshot();
  assert.equal(a.piperStep,a.step);
  return a;
}
async function cursor(a,n){
  assert.equal(a.a.at.line,n);
  assert.equal(a.raw,'policy.py · L'+n);
  assert.equal(a.highlighted,a.row);
}
async function line(n,call){
  const old=await snapshot(),a=await update('.step');
  assert.equal(a.score,null);
  if(call)assert(a.calls.includes(call),JSON.stringify({n,calls:a.calls}));
  if(n)await cursor(a,n);
  else assert.equal(a.highlighted,null);
  if(a.last!=='mj_step(m, d)'){
    assert.equal(a.time,old.time);assert.deepEqual(a.pos,old.pos);assert.deepEqual(a.rot,old.rot);
  }else{
    assert.equal(a.piperStep,old.piperStep+1);
    assert.notDeepEqual(a.rot,old.rot);
  }
  return a;
}
async function layout(width){
  await page.setViewportSize({width,height:940});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const issues=await page.evaluate(()=>{
    const els=[...document.querySelectorAll('.piper3658 .stage-head select,.piper3658 .stage-head .elapsed,'+
      '.piper3658 .measure>span,.piper3658 .viewport button,.piper3658 .home,.p3658-phase')].filter(x=>x.offsetHeight);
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
async function evidence(){
  await node('.check-toggle').click();
  const panel=node('#run-checks');
  assert.match(await panel.innerText(),/3,658/);
  const links=await panel.locator('a').evaluateAll(a=>a.map(x=>x.href));
  for(const file of ['checks.json','README.md'])assert(links.some(x=>x.endsWith('/tools/piper3658/'+file)));
  await node('.check-toggle').press('Escape');
}
try{
  for(const lang of ['en','zh']){
    await page.goto(base+'?lang='+lang+'#piper3658',{waitUntil:'domcontentloaded'});
    await ready();await observer();
    assert.equal(await node('.table-layout').inputValue(),'318');
    await evidence();
    await node('[data-version="raw"]').click();
    await line(null,'tick › disturb');
    await line(34);
    await line(72,'tick › Policy.step › run');
    await line(19,'tick › Policy.step › run › pick › ik');
    await picture(lang+'-ik');
    await node('[data-version="trace"]').click();await node('.exec-button').click();
    assert((await node('.exec-list').innerText()).includes('tick › Policy.step › run › pick › ik'));
    await picture(lang+'-calls');await node('.exec-button').click();await node('[data-version="raw"]').click();
    await line(50,'tick › Policy.step › run › go');
    await line(41);
    await line(null,'tick › ctrl.set');
    const physics=await line(null,'tick › mj_step');
    assert.equal(physics.time,'0.002 s');
    await line(null,'tick › measure');
    await line(null,'tick › disturb');
    await line(34);
    const resumed=await line(50);
    assert(resumed.calls.some(x=>x.endsWith(' › go')),JSON.stringify(resumed.calls));
    await node('[data-version="guide"]').click();
    assert.match(await node('.guide-text').innerText(),lang==='en'?/moved letter/:/字母/);
    await node('[data-version="trace"]').click();
    await update('.reset');
    for(const width of [1440,1210,1024,830,768,535,390,350,320]){
      await layout(width);
      if([1440,320].includes(width))await picture(lang+'-'+width);
    }
    await layout(1440);
    const a=await update('.p3658-jump');
    assert.equal(a.a.decision.kind,'regrip');assert.equal(a.a.at.line,72);
    assert.equal(a.piperStep,14440);assert.equal(a.pushStep,11001);assert.equal(a.a.focus,1);
    assert.equal(a.score,null);
    await picture(lang+'-regrip');
    await node('[data-version="raw"]').click();await cursor(await snapshot(),72);
    await node('[data-version="trace"]').click();
    await node('.p3658-wide').click();await picture(lang+'-wide');
    await node('.p3658-wide').click();
    await layout(320);await picture(lang+'-regrip-320');await layout(1440);
    const b=await update('.pool-finish');
    assert(b.score.passed&&b.score.push_target==='placed'&&b.score.push_mm===40.53);
    assert.equal(b.piperStep,18225);
    await picture(lang+'-placed');
    await update('.table-layout',296);await ready();
    const c=await update('.p3658-jump');
    assert.equal(c.a.decision.kind,'retry');assert.equal(c.a.at.line,87);
    assert.equal(c.piperStep,520);assert.equal(c.pushStep,147);assert.equal(c.score,null);
    await picture(lang+'-retry');
    const d=await update('.pool-finish');
    assert(d.score.passed&&d.score.push_target==='active'&&d.score.push_mm===41.19);
    if(lang==='en')for(const [task,layoutNo,at] of [['cube',2,61],['marker',3,103],['pods',5,103],['jepa',54,103]]){
      await update('.table-task',task);await ready();
      assert.equal(await node('.table-layout').inputValue(),String(layoutNo));
      const e=await update('.p3658-jump');
      assert.equal(e.a.at.line,at);assert.equal(e.score,null);
      await layout(320);await picture(lang+'-'+task+'-320');
      await layout(1440);await picture(lang+'-'+task);
      const f=await update('.pool-finish');assert(f.score.passed);
    }
    const m=await page.evaluate(()=>window.metrics);
    assert(m.frames>=20&&m.bodies>=420,JSON.stringify(m));assert.deepEqual(m.issues,[]);
    console.log(lang,m.frames,'frames',m.bodies,'body transforms checked');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
