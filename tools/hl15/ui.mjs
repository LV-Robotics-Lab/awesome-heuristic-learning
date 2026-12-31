import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const base=new URL(process.argv[2]||'http://127.0.0.1:4313/');
assert.ok(['127.0.0.1','localhost','[::1]'].includes(base.hostname));
const screenshots=process.argv[3];
const browser=await chromium.launch({channel:'chrome',args:['--disable-default-apps','--disable-sync',
  '--disable-extensions','--disable-background-networking','--disable-component-update',
  '--enable-unsafe-swiftshader','--renderer-process-limit=1','--num-raster-threads=1']});
const page=await browser.newPage({viewport:{width:1360,height:980},reducedMotion:'reduce'});
const errors=[],bench=page.locator('.bench.hl15');
const q=s=>bench.locator(s),act=s=>q(s).click();
const save=async suffix=>{if(screenshots)await bench.screenshot({path:join(screenshots,suffix+'.png')})};
const hash=b=>createHash('sha256').update(b).digest('hex');
const wait=fn=>page.waitForFunction(fn,null,{timeout:25000});
const seq=async()=>page.evaluate(()=>window.posts);
async function sync(){
  const s=await page.evaluate(()=>{
    const b=document.querySelector('.bench.hl15'),s=window.snapshot,idx=[...b.querySelectorAll('.listing .statement')].findIndex(el=>el.parentElement.classList.contains('on'));
    return {line:s.line,idx,done:s.done,ops:s.trace.ops,clicked:s.values[s.line],label:b.querySelector('.watch output').textContent,
      time:s.time,stamp:b.querySelector('.elapsed').textContent,actor:s.hl15.actor,clock:s.myjepa.step,
      retries:s.myjepa.retries,errors:s.myjepa.errors,pose:[...s.pos],current:window.initial.lines[s.line]};
  });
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
  await wait(()=>!!window.snapshot?.hl15);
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
    const els=[...b.querySelectorAll('.stage-head select,.stage-head .mj-number,.elapsed,.hl15-actor,.hl15-pairs,.hl15-reading,.mj-photo,.pool-finish,.home,.mj-event')].filter(e=>rect(e).width&&rect(e).height);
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
          if(!data.hl15)return;
          if(data.start){window.initial=data;window.generation++}
          window.snapshot=data;window.posts++;
        });
      }
    };
  });
  await page.goto(base+'?task=jepa&layout=77#hl15');await ready();
  assert.equal(await page.locator('.lab-tabs a[href="#hl15"]').count(),0);
  assert.equal(await q('.table-source').inputValue(),'hl15');
  assert.equal(await q('.hl15-pairs option').count(),16);
  const initial=await sync();
  let s;
  for(let n=0;n<70;n++){
    s=await post('.step');
    if(s.current?.startsWith('m = min('))break;
  }
  assert.ok(s.ops.at(-1).calls.some(c=>c.path.endsWith('margin › wrist6')&&c.n===99));
  await q('.mj-photo:visible').waitFor();
  assert.equal(await q('.mj-pixels').evaluate(c=>c.width),2048);
  await save('jepa');
  await act('.mj-photo');assert.equal(await q('.mj-photo').getAttribute('aria-expanded'),'true');
  await act('.mj-photo');
  await act('[data-version=guide]');assert.ok((await q('.scrollcode').innerText()).includes('33'));
  await act('[data-version=raw]');
  await wait(()=>document.querySelector('.hl15 .compact')?.textContent.includes('def choose_yaws'));
  const raw=await q('.compact').evaluate(e=>e.firstChild.data);
  assert.equal(hash(raw),'151b4db00cd76c3f8799fc827999771e2947996cf03bbaa00e91bed3aab1ac1f');
  await act('[data-version=trace]');
  await act('.toggle');await wait(()=>window.snapshot.myjepa.step>60);await act('.toggle');
  await page.waitForTimeout(90);
  const paused=await sync();
  assert.notDeepEqual(initial.pose,paused.pose);
  await page.waitForTimeout(120);assert.deepEqual(paused.pose,(await sync()).pose);
  s=await finish();assert.deepEqual(s.errors,[]);assert.equal(s.actor,'hl');
  await reload(()=>act('[data-actor=ref]'));
  assert.deepEqual(initial.pose,(await sync()).pose);
  s=await finish();assert.ok(s.errors.includes('joint6'));assert.equal(s.actor,'ref');
  await save('baseline');
  await reload(()=>q('.hl15-pairs').selectOption('push/1758'));
  s=await finish();assert.ok(s.errors.includes('timeout'));
  await reload(()=>act('[data-actor=hl]'));s=await finish();assert.deepEqual(s.errors,[]);assert.ok(s.retries>=2);
  console.log('Paired outcomes, motion, stepping, pause, source and reset passed');
  for(const task of ['cube','marker','buds']){
    await reload(()=>q('.table-task').selectOption(task));
    s=await finish();assert.deepEqual(s.errors,[]);
  }
  await page.goto(base+'?lang=zh&task=push&layout=559#hl15');await ready();
  for(let j=0;j<2;j++)await post('.step');
  assert.ok((await q('[data-actor=hl]').textContent()).includes('改进'));
  for(const width of [1440,1280,1100,940,840,821,820,710,600,480,430,390,354,320])await layout(width);
  await layout(390);await save('mobile');
  await reload(()=>q('.table-layout').fill('5000').then(()=>q('.table-layout').press('Enter')));
  assert.equal(await q('.table-layout').inputValue(),'5000');
  await reload(()=>q('.mj-neighbor').last().click());assert.equal(await q('.table-layout').inputValue(),'1');
  assert.deepEqual(errors,[]);console.log('Both languages, five tasks and 14 widths passed');
}catch(e){
  console.error(errors,await page.locator('.failure,.runstate').allTextContents());
  if(await bench.count())await save("ui-error").catch(()=>{});
  throw e;
}finally{await browser.close()}
