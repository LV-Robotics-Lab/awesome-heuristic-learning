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
page.on('response',r=>{if(r.status()>=400&&r.url().includes('/lab/jepa4plus1/'))errors.push(r.url())});
await page.addInitScript(()=>{
  const W=window.Worker;
  window.Worker=class extends W{
    constructor(...args){
      super(...args);
      this.addEventListener('message',({data:s})=>{
        if(s.error)window.issue=s.error;
        if(!s.pzm)return;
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
    const {pzm:a,time,score,line,piperStep,pushStep,trace,pos,rot}=window.current;
    const badge=document.querySelector('.pzm-status');
    const range=CSS.highlights.get('piper-current');
    return {a,time,score,piperStep,pushStep,mask:window.current.mask,pos:Array.from(pos),rot:Array.from(rot),
      calls:trace.ops.at(-1)?.calls?.map(c=>c.path)||[],last:init.lines[line],label:badge.textContent,
      step:Number(badge.dataset.step),raw:document.querySelector('.watch output').textContent,
      highlighted:range?[...range][0].toString():null,row:a.at?init.raw.split('\n')[a.at.line-1]:null};
  });
}
async function ready(){
  await page.waitForFunction(()=>window.issue||window.current?.start&&document.querySelector('.jepa4plus1 .step:enabled'));
  assert.equal(await page.evaluate(()=>window.issue),undefined);
  assert.equal(await node('.table-source').inputValue(),'jepa4plus1');
  const rev=await node('.table-revision').inputValue();
  const hash=rev==='v1'?'004333a71b88c6891b05b093addd19d3206a730b':'5a00756bd0161f524bd21f2a29b2ae99c5649360';
  assert.equal(await node('.program-size').textContent(),rev==='v1'?'20,956 B':'23,423 B');
  assert.equal(await node('.original-link').getAttribute('href'),
    'https://github.com/PzMNo1/solved-jepa-4plus1-hl/blob/'+hash+'/sim/policy.py');
  assert(await node('.pzm-pair').isHidden());
  assert(await node('.pzm-other').isHidden());
  assert.equal(await node('.table-layout option').count(),200);
  assert(await page.evaluate(()=>new TextEncoder().encode(init.raw).length===(document.querySelector(".table-revision").value==="v1"?20956:23423)&&
    !init.score&&!init.pzm.decision&&!init.piperStep&&init.line===-1&&init.copula.bodies>=21));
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
async function cursor(a,n){
  assert.equal(a.a.at?.line,n,JSON.stringify({n,a:a.a.at,last:a.last,calls:a.calls}));
  assert.equal(a.raw,'policy.py · L'+n);
  assert.equal(a.highlighted,a.a.at.span?a.row.slice(...a.a.at.span):a.row);
  assert(await page.evaluate(()=>{
    const [r]=CSS.highlights.get('piper-current');
    const a=r.getBoundingClientRect(),b=document.querySelector('.scrollcode').getBoundingClientRect();
    return Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top);
  }),'current Python line is off screen');
}
async function line(n,call){
  const old=await snapshot(),a=await update('.step');
  assert.equal(a.score,null);
  if(call)assert(a.calls.includes(call),JSON.stringify({n,calls:a.calls}));
  if(n==='auto')await cursor(a,a.a.at.line);
  else if(n)await cursor(a,n);
  else assert.equal(a.highlighted,null);
  if(a.last!=='mj_step(m, d)'){
    assert.equal(a.time,old.time);assert.deepEqual(a.pos,old.pos);assert.deepEqual(a.rot,old.rot);
  }else{
    assert.equal(a.piperStep,old.piperStep+1);
    assert.equal(a.time,(a.piperStep*.002).toFixed(3)+' s');
    // Holding a static pose can leave rounded rotation matrices unchanged.
    assert(a.rot.some(Number.isFinite));
  }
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
async function evidence(){
  await node('.check-toggle').click();
  const panel=node('#run-checks');
  assert.match(await panel.innerText(),/540/);
  const links=await panel.locator('a').evaluateAll(a=>a.map(x=>x.href));
  for(const file of ['results.csv','README.md'])assert(links.some(x=>x.endsWith('/tools/jepa4plus1/'+file)));
  await node('.check-toggle').press('Escape');
}
async function raw(){await node('[data-version="raw"]').click()}
async function trace(){await node('[data-version="trace"]').click()}
async function speedTest(){
  await node('.speed select').selectOption('0.25');
  await node('.toggle').click();
  await page.waitForFunction(()=>current.piperStep>20);
  await node('.toggle').click();
  await page.waitForTimeout(180);
  const a=await snapshot();
  await page.waitForTimeout(140);
  const b=await snapshot();
  assert.equal(b.piperStep,a.piperStep);
  assert.deepEqual(b.pos,a.pos);
  assert(!b.score);
}
async function checkCheckpoint(lang,task,phase,at){
  assert.equal(await node('.table-task').inputValue(),task);
  const a=await update('.pzm-jump');
  assert(a.a.decision,JSON.stringify(a.a));
  assert.equal(a.a.decision.phase,phase);
  assert.equal(a.a.at.line,at);
  assert.equal(a.score,null);
  assert(await node('.pzm-pair').isHidden());
  await raw();await cursor(await snapshot(),at);
  await layout(320);await cursor(await snapshot(),at);
  await layout(1440);await trace();
  await picture(lang+'-'+task+'-'+phase);
  return a;
}
try{
  for(const lang of ['en','zh']){
    await page.goto(base+'?lang='+lang+'&revision=v2#jepa4plus1',{waitUntil:'domcontentloaded'});
    await ready();await observer();
    assert.equal(await node('.table-layout').inputValue(),'v1-57');
    assert.equal(await node('.table-revision').inputValue(),'v2');
    const a=await snapshot();
    assert.equal(await page.evaluate(()=>init.copula.seed),1778688832831675);
    await evidence();
    await raw();
    await line(527);
    await line(511);
    const ik='tick › Policy.step › Policy._plan › Policy._plan_cube › Policy._seq › Policy._ik_best › Policy._ik';
    const hit=await line(176,ik+' › mj_jac');
    assert(hit.calls.includes(ik+' › numpy.linalg.solve'));
    const meshCheck=await page.evaluate(()=>[metrics.frames,metrics.bodies,metrics.issues.length]);
    assert(meshCheck[0]>0&&meshCheck[1]>=21&&meshCheck[2]===0,'Missing PiPER body transforms '+meshCheck);
    await picture(lang+'-ik');
    await layout(320);await cursor(await snapshot(),176);await layout(1440);
    await trace();await node('.exec-button').click();
    assert((await node('.exec-list').innerText()).includes(ik));
    await picture(lang+'-calls');await node('.exec-button').click();await raw();
    let next=hit,n=1;
    while(n<30&&!next.last.startsWith('ctrl =')){
      next=await line('auto');
      n++;
    }
    assert.equal(n,15);
    await line(null,'tick › ctrl.set');
    const physics=await line(null,'tick › mj_step');
    assert.equal(physics.time,'0.002 s');
    await node('[data-version="guide"]').click();
    assert.match(await node('.guide-text').innerText(),/540/);
    await trace();
    await speedTest();
    await update('.reset');
    for(const width of [1440,1210,1024,830,768,535,390,350,320]){
      await layout(width);
      if([1440,320].includes(width))await picture(lang+'-'+width);
    }
    await layout(1440);
    const turn=await checkCheckpoint(lang,'cube','turn',584);
    assert.equal(turn.piperStep,480);
    await node('.pzm-wide').click();await picture(lang+'-wide');
    await node('.pzm-wide').click();
    const b=await update('.pool-finish');
    assert.equal(b.piperStep,2105);
    assert(b.score.passed&&b.score.dual_steps===700);
    assert(await node('.pzm-pair').isHidden());
    await update('.pzm-other');await ready();
    assert.equal(await node('.table-layout').inputValue(),'v1-57');
    assert.equal(await node('.table-revision').inputValue(),'v1');
    assert.equal(await page.evaluate(()=>init.copula.seed),1778688832831675);
    const old=await snapshot();
    assert.deepEqual(old.pos.slice(57),a.pos.slice(57));
    assert.deepEqual(old.rot.slice(171),a.rot.slice(171));
    assert.notDeepEqual(old.rot,a.rot);
    const attempt=await checkCheckpoint(lang+'-v1','cube','turn',529);
    assert.equal(attempt.piperStep,430);
    const c=await update('.pool-finish');
    assert.equal(c.piperStep,1735);
    assert(!c.score.passed&&c.score.dual_steps===288&&c.score.degrees>90);
    assert.match(await node('.pzm-pair').innerText(),/v1.*288[\s\S]*v2.*700/);
    await picture(lang+'-compare');
    await layout(320);await picture(lang+'-compare-320');await layout(1440);
    const clear=await update('.reset');
    assert(!clear.score&&!clear.a.at&&!clear.a.decision&&!clear.piperStep);
    assert(await node('.pzm-pair').isHidden());
    if(lang==='en'){
      await update('.table-task','disturb');await ready();
      assert.equal(await node('.table-layout').inputValue(),'v1-1');
      const react=await checkCheckpoint(lang,'disturb','recover',529);
      assert(react.piperStep>react.pushStep);
      const d=await update('.pool-finish');
      assert(d.score.passed&&d.score.push_target==='active'&&d.score.push_mm===36.83);
      await update('.table-layout','v1-5');await ready();
      const later=await checkCheckpoint(lang,'disturb','approach',529);
      assert(later.piperStep>later.pushStep);
      const e=await update('.pool-finish');
      assert(e.score.passed&&e.score.push_target==='placed'&&e.score.push_mm===33.45);
      await update('.table-revision','v2');await ready();
      assert.equal(await node('.table-layout').inputValue(),'v1-5');
      await update('.table-layout','v2-1');await ready();
      for(const [task,phase,at] of [['jepa','lift',584],['marker','transfer',584],['pods','transfer',240]]){
        await update('.table-task',task);await ready();
        assert.equal(await node('.table-layout').inputValue(),'v2-1');
        await checkCheckpoint(lang,task,phase,at);
        const result=await update('.pool-finish');
        assert(result.score.passed);
      }
      await update('.table-layout','v2-100');await ready();
      assert.equal(await node('.table-layout').inputValue(),'v2-100');
      assert((await update('.pool-finish')).score.passed);
    }
    const m=await page.evaluate(()=>window.metrics);
    assert(m.frames>=20&&m.bodies>=420,JSON.stringify(m));assert.deepEqual(m.issues,[]);
    console.log(lang,m.frames,'frames',m.bodies,'body transforms checked');
  }
  await page.goto(base+'?task=disturb&draw=v2&layout=3&revision=v2#jepa4plus1',{waitUntil:'domcontentloaded'});
  await ready();
  assert.equal(await node('.table-task').inputValue(),'disturb');
  assert.equal(await node('.table-layout').inputValue(),'v2-3');
  assert.equal(await page.evaluate(()=>init.copula.seed),518480113311905);
  await node('.table-source').selectOption('five4564');
  await page.waitForFunction(()=>location.hash==='#five4564');
  const url=new URL(page.url());
  for(const key of ['task','draw','layout','revision'])assert(!url.searchParams.has(key));
  assert.deepEqual(errors,[]);
  console.log('Verified both layouts and programs, checkpoints on all tasks and Tabletop navigation.');
}finally{await browser.close()}
