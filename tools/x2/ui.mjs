// Exercise the real worker, stage, controls and visible trace. No simulation
// state is supplied by this harness.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.env.SITE||'http://127.0.0.1:8080/');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:1360,height:950}});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('favicon'))errors.push(m.text())});
  page.setDefaultTimeout(25000);
  await page.addInitScript(()=>{
    const Native=window.Worker;
    window.framesX2=[];
    window.Worker=class extends Native{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data:s})=>{
          if(!s.x2)return;
          const {line,x2,pos,rot,time}=s;
          framesX2.push({line,x2,pos:[...pos],rot:[...rot],time,ops:s.trace.ops.length,
            label:s.values[line],calls:s.trace.ops.at(-1)?.calls||[]});
        });
      }
    };
  });
  const $=s=>page.locator(s);
  const current=()=>page.evaluate(()=>framesX2.at(-1));
  const size=()=>page.evaluate(()=>framesX2.length);
  const next=async(fn)=>{
    const n=await size();await fn();
    await page.waitForFunction(v=>framesX2.length>v,n);
    const a=await current();
    const displayed=await page.evaluate(()=>({
      line:[...document.querySelectorAll('.listing .statement')].findIndex(el=>el.parentElement.classList.contains('on')),
      time:document.querySelector('.elapsed').textContent,value:document.querySelector('.watch output').textContent}));
    assert.deepEqual(displayed,{line:a.line,time:a.time,value:a.label});
    const bodies=a.x2.clip?{unitree_g1:31,unitree_h1:21,t2:33,x2_ultra:35,booster_t1_29dof:29,engineai_pm01:26}[a.x2.clip]:35;
    assert.equal(a.pos.length,6*bodies);
    assert.equal(a.rot.length,18*bodies);
    return a;
  };
  const open=async suffix=>{
    await page.goto('about:blank');
    await page.goto(new URL(suffix+'#cbwbt',base).href,{waitUntil:'domcontentloaded'});
    await $('.step:enabled').waitFor();
    assert.equal(await $('.lab-tabs a[aria-current]').getAttribute('href'),'#envpool');
    assert.equal(await $('.x2-robot').count(),1);
    assert.equal(await $('.listing .statement').count(),30);
    assert.equal(await $('.program-size').textContent(),'82,355 B');
    assert.equal((await current()).x2.key,'E135');
  };
  async function layout(width){
    await page.setViewportSize({width,height:width>1000?930:832});
    const issues=await page.evaluate(()=>{
      const nodes=[...document.querySelectorAll('.stage-head select,.stage-head .elapsed,.x2-overlay>*,'+
        '.stage .home,.pool-finish,.measure>span')].filter(el=>el.offsetWidth&&el.offsetHeight);
      const stage=document.querySelector('.stage').getBoundingClientRect();
      const problems=[];
      for(let i=0;i<nodes.length;i++){
        const x=nodes[i].getBoundingClientRect();
        if(x.left<stage.left-1||x.right>stage.right+1)problems.push(nodes[i].className+' outside');
        for(let j=i+1;j<nodes.length;j++){
          const y=nodes[j].getBoundingClientRect();
          if(Math.min(x.right,y.right)>Math.max(x.left,y.left)+1&&Math.min(x.bottom,y.bottom)>Math.max(x.top,y.top)+1)
            problems.push(i+' overlaps '+j);
        }
      }
      if(document.documentElement.scrollWidth>innerWidth+1)problems.push('page width');
      return problems;
    });
    assert.deepEqual(issues,[],String(width)+'px '+issues.join(', '));
  }
  if(!process.env.CROSS_ONLY){
  await open('?tracker=82');
  const initial=await current();
  assert.equal(initial.x2.lag,40);
  for(const width of [320,375,821,1000,1360])await layout(width);
  const before=await $('.x2-robot').screenshot();
  const sequence=['E138','E139','C80','C89','C91','C93','C97','C170','C173','C184','C191','C103','E143','E149','E151','E152','E158','E159'];
  for(const key of sequence){
    const a=await next(()=>$('.step').click());
    assert.equal(a.x2.key,key);
    if(key==='E159'){
      assert.equal(a.time,'0.005 s');
      assert.notDeepEqual(a.pos.slice(0,105),initial.pos.slice(0,105));
      assert.deepEqual(a.pos.slice(105),initial.pos.slice(105));
      assert.notDeepEqual(await $('.x2-robot').screenshot(),before);
    }else{
      assert.deepEqual(a.pos,initial.pos);
      assert.deepEqual(a.rot,initial.rot);
    }
    if(key==='C173'){
      assert.ok(a.calls.some(c=>c.path.endsWith('Planner.act › plan.run › plan.advance')&&c.n>=3));
      await $('.exec-button').click();
      const calls=await $('#exec-calls').innerText();
      for(const text of ['Controller.act','Planner.act','estimator.f','plan.backward'])assert.ok(calls.includes(text),text);
      await $('.exec-button').click();
      assert.deepEqual(await $('.x2-robot').screenshot(),before);
    }
  }
  await $('.x2-align').click();
  assert.equal(await $('.x2-align').getAttribute('aria-pressed'),'true');
  await $('.x2-align').click();
  await $('[data-version=raw]').click();
  const source=await $('.compact').textContent();
  for(const text of ['class Planner','int f(mjModel','int run(mjModel','int8[26, 10]','float32[2, 38]','int16[10, 29]'])assert.ok(source.includes(text),text);
  await $('.x2-source select').selectOption({label:'plan.c'});
  assert.ok(await $('.scrollcode').evaluate(e=>e.scrollTop>400));
  await $('[data-version=trace]').click();
  await $('.toggle').click();
  await page.waitForFunction(()=>framesX2.at(-1)?.x2.step>=4);
  await $('.toggle').click();
  await page.waitForTimeout(240);
  const paused=await current();await page.waitForTimeout(160);
  assert.deepEqual(await current(),paused);
  assert.ok(paused.x2.sim>=16&&paused.x2.issued>1);
  assert.equal(Math.round(parseFloat(paused.time)/.005),paused.x2.sim);
  await $('.step').click();
  await $('.x2-clip select').selectOption('dance');
  await $('.step:enabled').waitFor();
  assert.equal((await current()).x2.available,701);
  await $('.x2-condition select').selectOption('push');
  await $('.step:enabled').waitFor();
  assert.ok((await current()).x2.pushAt>0);
  await $('.pool-finish').click();
  await page.waitForFunction(()=>!!framesX2.at(-1)?.x2.result);
  const completed=await current();
  assert.equal(completed.x2.result.done,1);
  assert.equal(completed.x2.hit,completed.x2.pushAt);
  assert.equal(completed.x2.sim,2000);
  await $('.check-toggle').click();
  assert.ok((await $('#run-checks').textContent()).includes('15,000'));
  await $('.check-toggle').click();
  await open('?tracker=82&lang=zh&clip=dance&condition=official&budget=wall&seed=2');
  assert.equal((await current()).x2.lag,0);
  assert.equal((await current()).x2.seed,2);
  for(const width of [1360,900,768,390,320])await layout(width);
  assert.ok((await $('.blurb').textContent()).includes('参考动作'));
  await $('.x2-budget select').selectOption('full');
  await $('.step:enabled').waitFor();
  assert.ok(page.url().endsWith('#cbwbt')&&page.url().includes('budget=full'));
  await $('.seed select').selectOption('0');
  await page.waitForFunction(()=>framesX2.at(-1)?.x2.seed===0);
  await $('.pool-scene select').selectOption('double');
  await $('.step:enabled').waitFor();
  assert.ok(page.url().endsWith('#envpool')&&!page.url().includes('condition=')&&!page.url().includes('clip='));
  await $('.pool-scene select').selectOption('x2');
  await $('.step:enabled').waitFor();
  assert.ok(page.url().endsWith('#cbwbt'));
  assert.equal((await current()).x2.available,501);
  }
  await (await import('./cross/ui.mjs')).check({base,page,$,current,next,layout});
  assert.deepEqual(errors,[]);
  console.log('X2 UI · step/branches, call paths, pause, source, overlay, push through step 500, two languages and picker route passed');
}finally{await browser.close()}
