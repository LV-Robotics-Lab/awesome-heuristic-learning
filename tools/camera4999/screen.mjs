// Observe the gallery worker, DOM and Three renderer. No injected actions or poses.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4384/';
const dir=process.env.SNAPSHOTS;
if(dir)await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,channel:process.env.CHANNEL||'chrome',
  args:['--enable-unsafe-swiftshader','--use-angle='+(process.env.CAMERA_ANGLE||'swiftshader'),'--num-raster-threads=1',
        '--renderer-process-limit=1','--disable-gpu-shader-disk-cache']});
const errors=[];
const page=await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block',viewport:{width:1440,height:940}});
page.setDefaultTimeout(75000);
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'||m.type()==='warning'&&m.text().includes('camera4999'))console.log(m.text().slice(0,240))});
page.on('response',r=>{if(r.status()>=400&&r.url().includes('/lab/camera4999/'))errors.push(r.url())});
await page.addInitScript(()=>{
  const W=window.Worker;
  window.Worker=class extends W{
    constructor(...args){
      super(...args);
      this.addEventListener('message',({data:s})=>{
        if(s.error)window.issue=s.error;
        if(!s.camera4999)return;
        if(s.start)window.init=s;
        if(s.reset)window.exposure=null;
        if(s.camera4999.shot)window.exposure=s.camera4999.shot;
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
    window.metrics={frames:0,geoms:0,images:new Set(),issues:[]};
    Scene.prototype.onBeforeRender=function(renderer,...args){
      if(renderer.domElement.classList.contains('robot-view')&&window.current){
        const m=window.metrics,s=window.current;
        const nodes=this.children.filter(o=>o.isMesh&&!o.matrixAutoUpdate);
        m.frames++;m.geoms+=nodes.length;
        function matches(){
          if(!nodes.length||nodes.length!==init.shapes.length)return false;
          for(let j=0;j<nodes.length;j++){
            const a=nodes[j].matrix.elements,i=init.shapes[j].i;
            for(let y=0;y<3;y++){
              if(a[12+y]!==s.pos[3*i+y])return false;
              for(let x=0;x<3;x++)if(a[4*x+y]!==s.rot[9*i+3*y+x])return false;
            }
          }
          return true;
        }
        if(!matches()&&m.issues.length<5)m.issues.push([s.time,s.camera4999.op,nodes.length,init.shapes.length]);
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
    const {camera4999:{shot,...a},time,line,trace,pos,rot,done}=window.current;
    const badge=document.querySelector('.camera-status'),sensor=document.querySelector('.piper-camera');
    const range=CSS.highlights.get('piper-current');
    if(window.exposure){
      if(sensor.hidden)throw Error('Sensor hidden after camera read');
      const canvas=sensor.querySelector('canvas');
      const rgba=canvas.getContext('2d').getImageData(0,0,640,480).data;
      const {rgb,serial}=window.exposure;
      for(let i=0,j=0;i<rgb.length;i+=3,j+=4){
        if(rgba[j]!==rgb[i]||rgba[j+1]!==rgb[i+1]||rgba[j+2]!==rgb[i+2])throw Error('Wrong inset pixels');
      }
      if(a.reads!==serial)throw Error('Outdated sensor frame');
      metrics.images.add(window.exposure);
    }else if(!sensor.hidden)throw Error('Image before see()');
    return {a,time,done,pos:Array.from(pos),rot:Array.from(rot),
      calls:trace.ops.at(-1)?.calls?.map(c=>c.path)||[],last:init.lines[line],label:badge.textContent,
      step:Number(badge.dataset.step),raw:document.querySelector('.watch output').textContent,
      highlighted:range?[...range][0].toString():null,row:a.at?init.raw.split('\n')[a.at.line-1]:null};
  });
}
async function ready(){
  await page.waitForFunction(()=>window.issue||window.current?.start&&document.querySelector('.camera4999 .step:enabled'));
  assert.equal(await page.evaluate(()=>window.issue),undefined);
  assert.equal(await node('.table-source').inputValue(),'camera4999');
  assert.equal(await node('.table-layout option').count(),500);
  assert(await page.evaluate(()=>new TextEncoder().encode(init.raw).length===4999&&
    !init.camera4999.result&&!init.camera4999.shot&&!init.camera4999.op&&!init.camera4999.tick&&init.line===-1));
}
async function update(selector,value){
  const was=await page.evaluate(()=>window.received);
  if(value===undefined)await node(selector).click();
  else await node(selector).selectOption(String(value));
  await page.waitForFunction(i=>window.issue||window.received>i&&
    (window.current.done||document.querySelector('.camera4999 .step:enabled')),was);
  assert.equal(await page.evaluate(()=>window.issue),undefined);
  const a=await snapshot();
  assert.equal(a.a.tick,a.step);
  return a;
}
function cursor(r){
  const {at}=r.a;
  assert(at);
  assert.equal(r.raw,'policy.py · L'+at.line);
  assert.equal(r.highlighted,at.span?r.row.slice(...at.span):r.row);
}
async function line(op,call){
  const old=await snapshot(),r=await update('.step');
  assert.equal(r.a.result,null);
  assert.equal(r.a.op,op);
  if(call)assert(r.calls.some(c=>c.endsWith(call)),JSON.stringify({op,calls:r.calls}));
  cursor(r);
  if(op!=='physics'){
    assert.equal(r.time,old.time);assert.deepEqual(r.pos,old.pos);assert.deepEqual(r.rot,old.rot);
  }else{
    assert.equal(r.step,old.step+1);assert.notDeepEqual(r.rot,old.rot);
  }
  return r;
}
async function layout(width){
  await page.setViewportSize({width,height:940});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const issues=await page.evaluate(()=>{
    const els=[...document.querySelectorAll('.camera4999 .stage-head select,.camera4999 .stage-head .elapsed,'+
      '.camera4999 .measure>span,.camera4999 .viewport button,.camera4999 .home,.camera-status')];
    const visible=els.filter(x=>x.offsetHeight&&getComputedStyle(x).visibility==='visible');
    const list=[];
    for(const el of visible){
      const a=el.getBoundingClientRect();
      if(a.right>innerWidth+.5||a.left<0||el.scrollWidth>el.clientWidth+2)
        list.push([el.className,'clip',a.left,a.right,el.scrollWidth,el.clientWidth]);
      if(el.closest('.viewport')){
        const box=el.closest('.viewport').getBoundingClientRect();
        if(a.left<box.left-.5||a.right>box.right+.5||a.top<box.top-.5||a.bottom>box.bottom+.5)
          list.push([el.className,'stage',a.width,a.height,box.width,box.height]);
      }
      for(const y of visible.slice(visible.indexOf(el)+1)){
        const b=y.getBoundingClientRect();
        if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&
           Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)list.push([el.className,y.className]);
      }
    }
    const mark=CSS.highlights.get('piper-current');
    if(mark&&!document.querySelector('.compact').hidden){
      const text=[...mark][0].getBoundingClientRect(),outer=document.querySelector('.scrollcode').getBoundingClientRect();
      if(text.top<outer.top-1||text.bottom>outer.bottom+1)list.push(['Original cursor',text.top,text.bottom,outer.top,outer.bottom]);
    }
    if(document.documentElement.scrollWidth>innerWidth+1)list.push('body');
    return list;
  });
  assert.deepEqual(issues,[],width+' '+JSON.stringify(issues));
}
async function evidence(){
  await node('.check-toggle').click();
  const panel=node('#run-checks');
  assert.match(await panel.innerText(),/4,999/);
  const links=await panel.locator('a').evaluateAll(a=>a.map(x=>x.href));
  for(const file of ['checks.json','README.md'])assert(links.some(x=>x.endsWith('/tools/camera4999/'+file)));
  await node('.check-toggle').press('Escape');
}
try{
  for(const lang of ['en','zh']){
    await page.goto(base+'?lang='+lang+'#camera4999',{waitUntil:'domcontentloaded'});
    await ready();await observer();
    assert.equal(await node('.table-layout').inputValue(),'500');
    await evidence();
    await picture(lang+'-start');
    await node('[data-version="raw"]').click();
    const first=await line('see','play › I › Handle.see › Stage.render');
    assert.equal(first.highlighted,'r.see()');
    const view=await node('.robot-view').boundingBox();
    const before=await page.evaluate(()=>[window.received,metrics.frames]);
    await page.mouse.move(view.x+view.width*.45,view.y+view.height*.5);
    await page.mouse.down();
    await page.mouse.move(view.x+view.width*.62,view.y+view.height*.58,{steps:3});
    await page.mouse.up();await node('.camera4999 .home').click();
    const after=await page.evaluate(()=>[window.received,metrics.frames]);
    assert(after[1]>before[1]);assert.equal(after[0],before[0]);
    const stable=await snapshot();
    assert.deepEqual(stable.pos,first.pos);assert.deepEqual(stable.rot,first.rot);cursor(stable);
    await line('masks','I › np.rollaxis');
    await line('solve','play › np.linalg.solve');
    await line('blue');
    const select=await line('four');assert.equal(select.a.selected,'letters');
    await line('see','play › I › Handle.see');
    await picture(lang+'-sensor');
    await node('[data-version="trace"]').click();await node('.exec-button').click();
    assert((await node('.exec-list').innerText()).includes('play › I › Handle.see'));
    await picture(lang+'-calls');await node('.exec-button').click();await node('[data-version="raw"]').click();
    await line('masks');
    for(let i=0;i<4;i++)await line('axis','play › B');
    await line('goal','G › Handle.L');
    await line('run','Episode.advance › Controller.duration_for');
    await line('control','Controller.solve › np.linalg.solve');
    const physics=await line('physics','Episode.tick › mj_step');
    assert.equal(physics.time,'0.02 s');
    await line('judge','Episode.tick › Episode.contacts');
    await node('.toggle').click();
    await page.waitForFunction(()=>current.camera4999.tick>2);
    await node('.toggle').click();
    await page.waitForFunction(()=>!document.querySelector('.camera4999.playing'));
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const stopped=await snapshot();
    await page.waitForTimeout(120);
    const still=await snapshot();
    assert.equal(still.time,stopped.time);
    assert.deepEqual(still.pos,stopped.pos);assert.deepEqual(still.rot,stopped.rot);
    await node('[data-version="guide"]').click();
    assert.match(await node('.guide-text').innerText(),lang==='en'?/finger gap/:/指间距/);
    await node('[data-version="trace"]').click();
    for(const width of [1440,1210,1024,830,768,535,390,350,320]){
      await layout(width);
      if([1440,320].includes(width))await picture(lang+'-'+width);
    }
    await node('.piper-camera').click();await layout(320);await picture(lang+'-zoom-320');
    await layout(1440);await picture(lang+'-zoom');await node('.piper-camera').click();
    await update('.reset');
    const a=await update('.camera-jump');
    assert.equal(a.a.kicks,1);assert.equal(a.a.op,'judge');assert.equal(a.a.result,null);
    assert(a.calls.some(p=>p.endsWith('LetterPushes.step › World.kick')));assert(a.last.startsWith('world.kick('));
    await picture(lang+'-flick');
    await node('[data-version="raw"]').click();cursor(await snapshot());
    await node('[data-version="trace"]').click();
    await layout(320);await picture(lang+'-flick-320');await layout(1440);
    const b=await update('.pool-finish');
    assert(b.a.result.success&&b.done&&b.a.op==='result');
    assert.equal(b.a.tick,2599);
    await picture(lang+'-done');
    await update('.table-task','letters');await ready();
    const c=await update('.camera-jump');
    assert.equal(c.a.op,'width');assert.equal(c.a.at.line,63);assert.equal(c.a.result,null);
    assert(c.calls.some(p=>p.endsWith('Handle.width › Controller.measured_width')));
    await node('[data-version="raw"]').click();
    const g=await snapshot();cursor(g);assert(g.highlighted.startsWith('r.width'));
    await layout(320);await picture(lang+'-gap-320');await layout(1440);await picture(lang+'-gap');
    await update('.table-layout','999');await ready();assert.equal((await snapshot()).a.seed,999);
    await update('.table-layout','500');await ready();
    if(lang==='en')for(const task of ['cube','markers','earbuds']){
      await update('.table-task',task);await ready();
      const e=await update('.camera-jump');
      assert.equal(e.a.at.line,14);assert.equal(e.a.result,null);
      await layout(320);await picture(lang+'-'+task+'-320');
      await layout(1440);await picture(lang+'-'+task);
      const f=await update('.pool-finish');assert(f.a.result.success);
    }
    const m=await page.evaluate(()=>({...metrics,images:metrics.images.size}));
    assert(m.frames>=20&&m.geoms>=420&&m.images>=4,JSON.stringify(m));assert.deepEqual(m.issues,[]);
    console.log(lang,m.frames,'frames',m.geoms,'geom transforms',m.images,'insets checked');
  }
  // Tamper with a single HTTP response in this private test context.
  // A bad SHA must stop the worker before it emits any simulation state.
  const policy=url=>url.pathname.endsWith('/camera4999/policy.py.txt');
  const context=page.context();
  await context.route(policy,async route=>{
    const response=await route.fetch(),body=Buffer.from(await response.body());
    assert.equal(body.length,4999);body[0]^=1;
    await route.fulfill({response,body});
  });
  await page.goto(base+'?lang=en&task=cube#camera4999',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.issue||window.current);
  assert.equal(await page.evaluate(()=>window.issue),'Source digest mismatch');
  assert(await page.evaluate(()=>!window.current));
  await context.unroute(policy);await page.evaluate(()=>{window.issue=undefined});
  await node('.failure button').click();
  await ready();
  assert.equal(await node('.table-task').inputValue(),'cube');
  console.log('Blocked incorrect source before start. Retry loaded the verified file.');
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
