import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

import {join} from 'node:path';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {published} from '../../docs/lab/hl15mw/published.js';
import {settings} from '../../docs/lab/hl15mw/tasks.js';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const base=new URL(process.argv[2]||'http://127.0.0.1:4313/');
assert.ok(['127.0.0.1','localhost','[::1]'].includes(base.hostname));
const screenshots=process.argv[3];
// Verify all displayed comparisons against the separately recorded reference
// columns. Neither the reports nor the reference module enter the runner.
const reports=process.argv[4]||fileURLToPath(new URL('.',import.meta.url));
let checked=0;
for(const filename of ['suite.csv','paired.csv']){
  const [header,...records]=readFileSync(join(reports,filename),'utf8').trim().split(/\r?\n/);
  const keys=header.split(',');
  const field=(r,key)=>r[keys.indexOf(key)];
  for(const row of records){
    const parts=row.split(',');
    const task=field(parts,'task')||'Basketball',kind=field(parts,'group')||'quality';
    const trial=+field(parts,'trial');
    const signed=published[kind==='quality'?task:kind][trial-1];
    const config=settings(new URLSearchParams({task,actor:kind,layout:trial}));
    assert.equal(config.seed,+field(parts,'seed'));
    assert.equal(+(signed!==0),+field(parts,'published_any'));
    assert.equal(Math.abs(signed),+field(parts,'published_first'));
    assert.equal(+(signed>0),+field(parts,'published_final'));
    checked++;
  }
}
assert.equal(checked,6000);
console.log('Validated reference labels for',checked,'rows');
const browser=await chromium.launch({channel:'chrome',args:['--disable-default-apps','--disable-sync',
  '--disable-extensions','--disable-background-networking','--disable-component-update',
  '--enable-unsafe-swiftshader','--renderer-process-limit=1','--num-raster-threads=1']});
const page=await browser.newPage({viewport:{width:1360,height:980},reducedMotion:'reduce'});
const errors=[],bench=page.locator('.bench.hl15mw');
const q=s=>bench.locator(s),act=s=>q(s).click();
const save=async suffix=>{if(screenshots)await bench.screenshot({path:join(screenshots,suffix+'.png')})};
const note=async suffix=>{
  if(screenshots)await page.locator('.lab-note:has(.mw-paper)').screenshot({path:join(screenshots,suffix+'.png')});
};
async function camera(index){
  const info=await q('.mw-pixels').evaluate((canvas,i)=>{
    const frame=window.images[i];
    if(!frame)return {missing:true};
    const rgba=canvas.getContext('2d').getImageData(0,0,384,384).data;
    for(let pixel=0;pixel<384*384;pixel++){
      for(let c=0;c<3;c++)if(rgba[4*pixel+c]!==frame.rgb[3*pixel+c])return {pixel,c};
      if(rgba[4*pixel+3]!==255)return {alpha:pixel};
    }
    return {k:frame.k,role:frame.role,camera:frame.camera};
  },index);
  assert.ok(Number.isInteger(info.k),JSON.stringify(info));
  return info;
}
const wait=fn=>page.waitForFunction(fn,null,{timeout:25000});
const seq=async()=>page.evaluate(()=>window.posts);
async function sync(){
  const s=await page.evaluate(()=>{
    const b=document.querySelector('.bench.hl15mw'),s=window.snapshot,idx=[...b.querySelectorAll('.listing .statement')].findIndex(el=>el.parentElement.classList.contains('on'));
    // Read the actual rendered meshes, including site markers. Every
    // translation and basis component must match the same worker frame.
    const models=window.sawyer?.children.filter(x=>x.isMesh)??[];
    const pose=s.mw.pose;
    let max=0;
    for(const [j,m] of models.entries()){
      const g=window.initial.shapes[j],R=g.site?pose.orientation:pose.r,P=g.site?pose.site:pose.x;
      const matrix=m.matrixWorld.elements;
      for(let row=0;row<3;row++){
        max=Math.max(max,Math.abs(matrix[12+row]-P[g.i*3+row]));
        for(let col=0;col<3;col++)max=Math.max(max,Math.abs(matrix[col*4+row]-R[g.i*9+row*3+col]));
      }
    }
    return {max,models:models.length,expected:window.initial.shapes.length,
      line:s.line,idx,done:s.done,ops:s.trace.ops,clicked:s.values[s.line],label:b.querySelector('.watch output').textContent,
      time:s.time,stamp:b.querySelector('.elapsed').textContent,clock:s.mw.step,stage:s.mw.stage,origin:s.mw.origin,
      result:s.mw.result,error:s.mw.error,pose:[...s.mw.pose.x],current:window.initial.lines[s.line]};
  });
  assert.ok(s.expected>0);
  assert.equal(s.models,s.expected);
  assert.equal(s.max,0,'Rendered transforms differ from the measured operation');
  assert.equal(s.line,s.idx);
  if(s.line>=0){
    assert.equal(s.ops.at(-1).line,s.line);
    assert.equal(s.ops.at(-1).value,s.clicked);
    assert.ok(s.ops.at(-1).owner);
  }
  assert.equal(s.time,s.stamp);
  return s;
}
async function ready(){
  await q('.step:enabled').waitFor();
  await wait(()=>!!window.snapshot?.mw);
  await page.evaluate(async()=>{
    if(window.haveObserver)return;
    const {Scene}=await import('./lab/vendor/three.module.min.js');
    const update=Scene.prototype.updateMatrixWorld;
    // Only observe the result of Three's existing update. No pose or
    // scene data is supplied to the viewer by this test.
    Scene.prototype.updateMatrixWorld=function(...args){
      const result=update.apply(this,args);
      if(this.children.filter(x=>x.isMesh).length===window.initial?.shapes.length)window.sawyer=this;
      return result;
    };
    window.haveObserver=true;
  });
  if(await page.locator('.bench.playing').count())await act('.toggle');
  await page.waitForTimeout(120);
  await reset();
}
async function post(button){
  const k=await seq();await act(button);await page.waitForFunction(n=>window.posts>n,k);return sync();
}
async function reset(){
  const s=await post('.reset');
  assert.equal(s.line,-1);assert.equal(s.clock,0);assert.equal(s.done,false);
  return s;
}
async function finish(){
  await act('.pool-finish');await wait(()=>window.snapshot?.finished);
  return sync();
}
async function reload(call){
  const generation=await page.evaluate(()=>window.generation);
  await call();
  await page.waitForFunction(g=>window.generation>g,generation);
  await ready();
}
async function layout(width){
  await page.setViewportSize({width,height:960});
  await page.waitForTimeout(55);
  const issues=await bench.evaluate(b=>{
    const issues=[],rect=e=>e.getBoundingClientRect();
    const els=[...b.querySelectorAll('.stage-head select,.stage-head .mj-number,.elapsed,.mw-variant,.mw-reading,.mw-seed,.mw-jump,.mw-sensor,.mw-marker,.mw-view,.mw-step,.pool-finish,.home')].filter(e=>rect(e).width&&rect(e).height);
    for(const [i,el] of els.entries()){
      const a=rect(el);
      if(a.left<rect(b).left-1||a.right>rect(b).right+1)issues.push(el.className+' outside');
      for(const other of els.slice(i+1)){
        const c=rect(other);
        if(Math.min(a.right,c.right)-Math.max(a.left,c.left)>1&&Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top)>1)
          issues.push([el.className,other.className]);
      }
    }
    if(document.documentElement.scrollWidth>window.innerWidth+1)issues.push('body overflow');
    return issues;
  });
  assert.deepEqual(issues,[],String(width)+' '+JSON.stringify(issues));
}
try{
  page.setDefaultTimeout(25000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='warning'&&!/WebGL|GPU|preload/.test(m.text()))console.warn(m.text().slice(0,150))});
  await page.addInitScript(()=>{
    window.posts=window.generation=0;
    const WorkerClass=window.Worker;
    window.Worker=class extends WorkerClass{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data})=>{
          if(!data.mw)return;
          if(data.start){window.initial=data;window.generation++}
          if(data.reset)window.images=[];
          if(data.mw.photos.length)window.images.push(...data.mw.photos);
          window.snapshot=data;window.posts++;
        });
      }
    };
  });
  await page.goto(base+'?task=Basketball&actor=timed&layout=1#hl15mw');await ready();
  assert.equal(await page.locator('.lab-tabs a[href="#hl15mw"]').count(),0);
  assert.equal(await q('.table-source').inputValue(),'hl15mw');
  assert.equal(await q('.table-task option').count(),10);
  assert.ok((await page.locator('.mw-paper').innerText()).includes('First #497 · Final ✓'));
  const initial=await sync();
  let s=await post('.step');
  assert.equal(s.stage,'action');assert.equal(s.origin[0],'basketball_terminal.py');
  assert.ok(s.ops.at(-1).calls.some(c=>c.path.includes('basketball_terminal.actions')));
  assert.deepEqual(initial.pose,s.pose);
  await act('[data-version=raw]');
  const selected=()=>page.evaluate(()=>[...CSS.highlights.get('piper-current')][0].toString().trim());
  assert.equal(await selected(),s.origin[2]);
  await act('.step');await wait(()=>window.snapshot.mw.stage==='ctrl');
  assert.deepEqual(initial.pose,await page.evaluate(()=>[...window.snapshot.mw.pose.x]));
  await act('[data-version=trace]');
  s=await post('.step');assert.equal(s.stage,'physics');
  assert.notDeepEqual(initial.pose,s.pose);
  assert.ok(s.ops.at(-1).calls.some(o=>o.n===5&&o.path.endsWith('mj_step')));
  s=await post('.step');assert.equal(s.stage,'success');assert.equal(s.clock,1);
  await act('.toggle');await wait(()=>window.snapshot.mw.reads>0);await act('.toggle');
  await page.waitForTimeout(140);
  const paused=await sync();await page.waitForTimeout(190);
  assert.deepEqual(paused.pose,(await sync()).pose);
  await q('.mw-zoom:visible').waitFor();
  assert.equal(await q('.mw-pixels').evaluate(c=>c.width),384);
  await save('observed');
  await act('.mw-zoom');assert.equal(await q('.mw-zoom').getAttribute('aria-expanded'),'true');
  await act('.mw-zoom');
  await act('[data-version=guide]');assert.ok((await q('.scrollcode').innerText()).includes('488'));
  await act('[data-version=trace]');
  await act('.mw-jump');
  await wait(()=>window.snapshot.checkpoint);
  s=await sync();
  assert.equal(s.clock,488);assert.equal(s.stage,'pre');
  assert.equal(await q('.mw-history option').count(),3);
  assert.deepEqual(await camera(2),{k:488,role:'before',camera:4});
  await act('[data-version=raw]');
  assert.equal(await selected(),s.origin[2]);
  await act('[data-version=trace]');
  await save('pre-release');
  s=await post('.step');assert.equal(s.stage,'ctrl');assert.equal(s.clock,488);
  s=await post('.step');assert.equal(s.stage,'physics');assert.equal(s.clock,489);
  s=await finish();
  assert.equal(s.result.first,497);assert.equal(s.result.release,489);
  assert.ok(s.result.last&&s.result.proxy&&s.result.openStreak===4);
  assert.equal(await q('.mw-history option').count(),4);
  assert.deepEqual(await camera(3),{k:500,role:'end',camera:4});
  await act('.mw-zoom');await q('.mw-history').selectOption('0');
  assert.equal(await q('.mw-caption').innerText(),'RGB 0 · 55');
  assert.deepEqual(await camera(0),{k:55,role:'policy',camera:0});
  await act('.mw-zoom');
  await save('timed');
  await act('.mw-view');await save('overview');
  assert.deepEqual(s.pose,(await sync()).pose,'Switching spectator camera moved the simulation');
  await act('.home');
  for(const width of [1440,1280,1100,940,840,821,820,710,600,480,430,390,354,320])await layout(width);
  await layout(1360);
  await reload(()=>q('.mw-variant').selectOption('paired'));
  assert.deepEqual(initial.pose,(await sync()).pose);
  s=await finish();
  assert.equal(s.result.first,205);assert.ok(s.result.any&&!s.result.last);
  await save('regular');
  await reload(()=>q('.mw-variant').selectOption('quality'));
  assert.notDeepEqual(initial.pose,(await sync()).pose);
  assert.equal((await finish()).result.first,199);
  console.log('Two releases, separate suite, pose, stepping, pause, source, photos and reset passed');
  await page.goto(base+'?task=Basketball&actor=timed&layout=254&draw=vertex#hl15mw');await ready();
  s=await finish();
  assert.ok((await page.locator('.mw-paper').innerText()).includes('Verdict differs'));
  assert.equal(s.result.seed,18599633);assert.ok(!s.result.any&&!s.result.last&&!s.error);
  await act('.mw-zoom');await q('.mw-history').selectOption('0');
  const pixels=()=>q('.mw-pixels').evaluate(async canvas=>{
    const data=canvas.getContext('2d').getImageData(0,0,384,384).data;
    return new Uint8Array(await crypto.subtle.digest('SHA-256',data)).toHex();
  });
  const raw=await pixels();
  await act('.mw-mask');assert.equal(await q('.mw-mask').getAttribute('aria-pressed'),'true');
  const mask=await pixels();assert.notEqual(mask,raw);
  await save('mask');
  await act('.mw-mask');assert.equal(await pixels(),raw);
  assert.deepEqual(await camera(0),{k:55,role:'policy',camera:0});
  await q('.mw-history').selectOption('3');await act('.mw-mask');
  assert.equal(await q('.mw-history').inputValue(),'1');
  await page.setViewportSize({width:354,height:870});await page.waitForTimeout(200);
  const fit=await bench.evaluate(b=>{
    const sensor=b.querySelector('.mw-sensor').getBoundingClientRect();
    const view=b.querySelector('.viewport').getBoundingClientRect();
    return sensor.bottom<=view.bottom&&sensor.right<=view.right;
  });
  assert.ok(fit,'expanded sensor outside viewport');
  assert.ok(!await q('.mw-jump').isVisible()&&!await q('.mw-marker').isVisible());
  assert.ok(await q('.mw-mask').isVisible());
  await save('mask-mobile');await note('mask-mobile-labels');
  await act('.mw-zoom');
  const optics=page.locator('.lab-caption .mw-lens');
  assert.equal(await optics.inputValue(),'vertex');
  await page.setViewportSize({width:1360,height:980});
  await reload(()=>optics.selectOption('classic'));
  s=await finish();
  assert.equal(s.result.seed,18599633);assert.ok(s.result.any&&s.result.last&&!s.error);
  assert.equal(s.result.lens,'classic');
  assert.ok(!(await page.locator('.mw-paper').innerText()).includes('Verdict differs'));
  assert.ok(!new URL(page.url()).searchParams.has('draw'));
  await act('.mw-zoom');await q('.mw-history').selectOption('0');await act('.mw-mask');
  assert.notEqual(mask,await pixels());
  await save('mask-classic');await act('.mw-zoom');
  await reload(()=>page.locator('.lab-caption .mw-example').last().click());
  assert.equal(await q('.table-layout').inputValue(),'1');
  console.log('Paired #254 normals, both masks, raw RGB and reset checked');
  await page.goto(base+'?lang=zh&task=StickPull&layout=83#hl15mw');await ready();
  assert.ok((await q('.mw-variant option').first().textContent()).includes('未达标'));
  assert.equal(await q('.mw-variant option').count(),15);
  assert.ok((await page.locator('.mw-paper').innerText()).includes('末步 ×'));
  await act('.mw-jump');await wait(()=>window.snapshot.checkpoint);
  s=await sync();assert.equal(s.clock,85);assert.equal(s.stage,'image');
  assert.equal(await q('.mw-history option').count(),1);
  s=await finish();assert.ok(!s.result.any&&!s.result.last&&!s.error);
  for(const width of [1440,1280,1100,940,840,821,820,710,600,480,430,390,354,320])await layout(width);
  await layout(390);await save('mobile');await note('stick-mobile-labels');
  await reload(()=>q('.table-layout').fill('500').then(()=>q('.table-layout').press('Enter')));
  assert.equal(await q('.table-layout').inputValue(),'500');
  await reload(()=>q('.mj-neighbor').last().click());assert.equal(await q('.table-layout').inputValue(),'1');
  await layout(1360);
  for(const task of ['Assembly','Disassemble','BinPicking','BoxClose','PegInsertSide','StickPush','PickPlaceWall','ShelfPlace']){
    await reload(()=>q('.table-task').selectOption(task));
    s=await finish();assert.ok(s.result.any&&s.result.last&&!s.error);
    await save(task);
  }
  await page.goto(base+'?task=Assembly&layout=8#hl15mw');await ready();
  for(const [n,ref,actual] of [[8,323,319],[46,299,304]]){
    if(n===46)await reload(()=>page.locator('.lab-caption .mw-example').last().click());
    s=await finish();
    assert.equal(s.result.index,n);
    assert.equal(s.result.first,actual);
    const label=await page.locator('.mw-paper').innerText();
    assert.ok(label.includes('First #'+ref)&&label.includes('Timing differs'));
    await act('[data-version=raw]');
    assert.equal(await selected(),s.origin[2]);
    await act('[data-version=trace]');
  }
  await page.goto(base+'?task=StickPull&layout=74&revision=loss#hl15mw');await ready();
  assert.equal(await page.locator('.mw-stop').inputValue(),'loss');
  await act('.mw-jump');await wait(()=>window.snapshot.checkpoint);
  s=await sync();assert.equal(s.clock,467);assert.equal(s.stage,'success');
  const value=await page.evaluate(()=>window.snapshot.mw.status);
  assert.ok(!value.inserted&&value.gap<=.12&&!value.ok);
  assert.ok((await q('.mw-hit').innerText()).includes('Tip out'));
  assert.ok((await page.locator('.mw-paper').innerText()).includes('Final ✓'));
  assert.equal(await q('.mw-variant').inputValue(),'74');
  await save('first-loss');await note('first-loss-labels');
  await page.setViewportSize({width:390,height:960});
  await page.waitForTimeout(100);await save('first-loss-mobile');
  await page.setViewportSize({width:1360,height:980});
  s=await finish();assert.ok(s.result.any&&!s.result.last&&s.result.first===284);
  await reload(()=>page.locator('.mw-stop').selectOption('hit'));
  await act('.mw-jump');await wait(()=>window.snapshot.checkpoint);
  s=await sync();assert.equal(s.clock,284);assert.equal(s.stage,'success');
  assert.equal(await page.evaluate(()=>window.snapshot.mw.status.ok),true);
  await reload(()=>page.locator('.lab-caption .mw-example').first().click());
  s=await finish();
  assert.equal(s.result.index,43);assert.ok(s.result.any&&s.result.last);
  const label=await page.locator('.mw-paper').innerText();
  assert.ok(label.includes('Final ×')&&label.includes('Verdict differs'));
  await save('tip-gain');await note('tip-gain-labels');
  assert.deepEqual(errors,[]);console.log('Both languages, ten tasks, first success and loss, 14 widths passed');
}catch(e){
  console.error(errors,await page.locator('.failure,.runstate').allTextContents());
  if(await bench.count())await save('ui-error').catch(()=>{});
  throw e;
}finally{await browser.close()}
