// Check the actual Tabletop controls, original source, worker packets and
// renderer. The listeners below observe live state and never supply poses.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4385/';
const dir=process.env.SNAPSHOTS;
if(dir)await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.env.CHANNEL||'chrome',
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
const errors=[];
const page=await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block',viewport:{width:1440,height:940}});
page.setDefaultTimeout(90000);
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{if(r.status()>=400&&r.url().includes('/lab/five4564/'))errors.push(r.url())});
await page.addInitScript(()=>{
  const W=window.Worker;
  window.Worker=class extends W{
    constructor(...args){
      super(...args);
      this.addEventListener('message',({data:s})=>{
        if(s.error)window.issue=s.error;
        if(!s.five4564)return;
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
    const {five4564:a,time,score,line,piperStep,pushStep,trace,pos,rot}=window.current;
    const badge=document.querySelector('.f46-phase');
    const range=CSS.highlights.get('piper-current');
    return {a,time,score,piperStep,pushStep,mask:window.current.mask,pos:Array.from(pos),rot:Array.from(rot),
      calls:trace.ops.at(-1)?.calls?.map(c=>c.path)||[],last:init.lines[line],label:badge.textContent,
      step:Number(badge.dataset.step),raw:document.querySelector('.watch output').textContent,
      highlighted:range?[...range][0].toString():null,row:a.at?init.raw.split('\n')[a.at.line-1]:null};
  });
}
async function ready(){
  await page.waitForFunction(()=>window.issue||window.current?.start&&document.querySelector('.five4564 .step:enabled'));
  assert.equal(await page.evaluate(()=>window.issue),undefined);
  assert.equal(await node('.table-source').inputValue(),'five4564');
  assert.equal(await node('.table-layout option').count(),100);
  assert(await page.evaluate(()=>new TextEncoder().encode(init.raw).length===10333&&
    !init.score&&!init.five4564.decision&&!init.piperStep&&init.line===-1&&init.copula.bodies>=21));
}
async function update(selector,value){
  const was=await page.evaluate(()=>window.received);
  if(value===undefined)await node(selector).click();
  else await node(selector).selectOption(String(value));
  await page.waitForFunction(i=>window.issue||window.received>i&&
    (window.current.done||document.querySelector('.five4564 .step:enabled')),was);
  assert.equal(await page.evaluate(()=>window.issue),undefined);
  const a=await snapshot();
  assert.equal(a.piperStep,a.step);
  return a;
}
async function cursor(a,n){
  assert.equal(a.a.at.line,n);
  assert.equal(a.raw,'minified_policy.py · L'+n);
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
    // The earbud's first command is the zero home pose. A valid physics
    // step can leave all Float32 rotation entries unchanged.
    if(await node('.table-task').inputValue()!=='pods')assert.notDeepEqual(a.rot,old.rot);
  }
  return a;
}
async function layout(width){
  await page.setViewportSize({width,height:940});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const issues=await page.evaluate(()=>{
    const els=[...document.querySelectorAll('.five4564 .stage-head select,.five4564 .stage-head .elapsed,'+
      '.five4564 .measure>span,.five4564 .viewport button,.five4564 .home,.f46-phase')].filter(x=>x.offsetHeight);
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
  assert.match(await panel.innerText(),/4,564/);
  const links=await panel.locator('a').evaluateAll(a=>a.map(x=>x.href));
  for(const file of ['checks.json','README.md'])assert(links.some(x=>x.endsWith('/tools/five4564/'+file)));
  await node('.check-toggle').press('Escape');
}
try{
  for(const lang of ['en','zh']){
    await page.goto(base+'?lang='+lang+'#five4564',{waitUntil:'domcontentloaded'});
    await ready();await observer();
    assert.equal(await node('.table-layout').inputValue(),'4');
    await evidence();
    await node('[data-version="raw"]').click();
    await line(null,'tick › disturb');
    await line(48);
    const ik='tick › Policy.step › LettersPolicy.begin › LettersPolicy.pickplan › IK.solve';
    const hit=await line(14,ik);
    assert(hit.calls.includes(ik+' › IK.fk › mj_kinematics'));
    assert(hit.calls.includes(ik+' › numpy.linalg.solve'));
    await picture(lang+'-ik');
    await layout(320);await cursor(await snapshot(),14);await layout(1440);
    await node('[data-version="trace"]').click();await node('.exec-button').click();
    assert((await node('.exec-list').innerText()).includes(ik));
    await picture(lang+'-calls');await node('.exec-button').click();await node('[data-version="raw"]').click();
    let next=hit,k=1;
    while(k<32&&next.a.at.line!==23){
      next=await line('auto');
      if(next.a.at.line===23)break;
      assert([14,17].includes(next.a.at.line)&&next.calls.includes(ik));
      k++;
    }
    assert(k>=4&&k<32);
    assert(next.calls.includes('tick › Policy.step › LettersPolicy.begin › LettersPolicy.motion'));
    await line(71);
    await line(null,'tick › ctrl.set');
    const physics=await line(null,'tick › mj_step');
    assert.equal(physics.time,'0.002 s');
    await line(null,'tick › measure');
    await line(null,'tick › disturb');
    await line(48);
    await line(71);
    await node('[data-version="guide"]').click();
    assert.match(await node('.guide-text').innerText(),lang==='en'?/push/:/字母/);
    await node('[data-version="trace"]').click();
    await update('.reset');
    for(const width of [1440,1210,1024,830,768,535,390,350,320]){
      await layout(width);
      if([1440,320].includes(width))await picture(lang+'-'+width);
    }
    await layout(1440);
    const a=await update('.f46-jump');
    assert.equal(a.a.decision.kind,'recover');assert.equal(a.a.at.line,23);
    assert.equal(a.piperStep,449);assert.equal(a.pushStep,188);assert.equal(a.a.focus,0);
    assert.equal(a.score,null);
    await picture(lang+'-recover');
    await node('[data-version="raw"]').click();await cursor(await snapshot(),23);
    await node('[data-version="trace"]').click();
    await node('.f46-wide').click();await picture(lang+'-wide');
    await node('.f46-wide').click();
    await layout(320);await picture(lang+'-recover-320');await layout(1440);
    const b=await update('.pool-finish');
    assert(b.score.passed&&b.score.push_target==='active'&&b.score.push_mm===33.6);
    assert.equal(b.piperStep,13464);
    if(lang==='en'){
      await update('.table-layout',2);await ready();
      const c=await update('.f46-jump');
      assert.equal(c.a.decision.kind,'revisit');assert.equal(c.a.at.line,47);
      assert.equal(c.piperStep,14289);assert.equal(c.pushStep,11153);assert.equal(c.score,null);
      await picture(lang+'-revisit');
      const d=await update('.pool-finish');
      assert(d.score.passed&&d.score.push_target==='placed'&&d.score.push_mm===32.04);
      for(const [task,at] of [['cube',136],['jepa',40],['pods',123]]){
        await update('.table-task',task);await ready();
        assert.equal(await node('.table-layout').inputValue(),'1');
        if(task==='pods'){
          await node('[data-version="raw"]').click();
          await line(110);
          await line(14,'tick › Policy.step › EarbudPolicy.run › EarbudPolicy.move › IK.solve');
          await line(117);
          await line(114);
          await line(null);await line(null);await line(null);await line(110);
          const resumed=await line(117,'tick › Policy.step › EarbudPolicy.run › EarbudPolicy.move');
          assert(resumed.calls.includes('tick › Policy.step › EarbudPolicy.run'));
          await node('[data-version="trace"]').click();
        }
        const e=await update('.f46-jump');
        assert.equal(e.a.at.line,at);assert.equal(e.score,null);
        await layout(320);await picture(lang+'-'+task+'-320');
        await node('[data-version="raw"]').click();await cursor(await snapshot(),at);
        await layout(1440);await cursor(await snapshot(),at);
        await node('[data-version="trace"]').click();await picture(lang+'-'+task);
        const f=await update('.pool-finish');assert(f.score.passed);
      }
    }
    await update('.table-task','marker');await ready();
    await update('.table-condition','shifted');await ready();
    assert(await page.evaluate(()=>init.copula.shifts.every(d=>Math.abs(Math.hypot(...d)-5)<1e-9)));
    await update('.table-layout',13);await ready();
    assert.equal(await page.evaluate(()=>init.copula.seed),3934075752061555);
    const move=await update('.f46-jump');
    assert.equal(move.a.at.line,76);assert.equal(move.score,null);
    assert.equal(move.piperStep,2310);
    const f=await update('.pool-finish');
    assert(!f.score.passed);assert.equal(f.score.reason,'wrong arm on marker');
    assert((f.mask[0]&12)||(f.mask[1]&3));
    assert.equal(f.score.seconds,17.748);
    assert.match(f.label,/R7.*1.*\[4, 0\]/);
    console.log('Failure mask',f.mask);
    await layout(320);await picture(lang+'-marker-320');
    await layout(1440);await picture(lang+'-marker');
    const clear=await update('.reset');
    assert(!clear.score&&!clear.a.at&&!clear.a.decision&&!clear.piperStep);
    const m=await page.evaluate(()=>window.metrics);
    assert(m.frames>=20&&m.bodies>=420,JSON.stringify(m));assert.deepEqual(m.issues,[]);
    console.log(lang,m.frames,'frames',m.bodies,'body transforms checked');
  }
  await page.goto(base+'?seed=3934075752061555#five4564',{waitUntil:'domcontentloaded'});
  await ready();
  assert.equal(await node('.table-task').inputValue(),'marker');
  assert.equal(await node('.table-condition').inputValue(),'shifted');
  assert.equal(await node('.table-layout').inputValue(),'13');
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
