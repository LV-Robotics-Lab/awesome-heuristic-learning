// Test the same-frame comparison in the actual gallery worker.
import {local} from './local.mjs';
import assert from 'node:assert/strict';
const app=await local();
const base=new URL(app.origin+'/index.html');
try {
  const {page,errors}=app;
  await page.emulateMedia({reducedMotion:'reduce'});
  page.setDefaultTimeout(40000);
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
    const bodies=a.x2.revision?35:a.x2.clip?{unitree_g1:31,unitree_h1:21,t2:33,x2_ultra:35,booster_t1_29dof:29,engineai_pm01:26}[a.x2.clip]:35;
    assert.equal(a.pos.length,6*bodies);
    assert.equal(a.rot.length,18*bodies);
    return a;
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

  async function open(parameters=''){
    await page.goto('about:blank');
    await page.goto(new URL(parameters+'#cbwbt',base).href,{waitUntil:'domcontentloaded'});
    await $('.step:enabled').waitFor();
    assert.equal(await $('.x2-robot').count(),1);
    assert.equal(await $('.program-size').textContent(),'91,074 B');
    assert.equal(await $('.x2-tracker select').inputValue(),'91');
    console.log('opened',parameters,(await current()).x2.key);
  }
  async function checkLayout(tag){
    for(const width of [320,375,820,1024,1480]){
      await layout(width);
      if(process.env.SHOTS&&[320,375,1480].includes(width))
        await $('.bench').first().screenshot({path:process.env.SHOTS+'/'+tag+'-'+width+'.png'});
    }
  }
  await open();
  const initial=await current();
  assert.equal(initial.x2.key,'E159');
  assert.equal(initial.x2.lag,40);
  await checkLayout('init');
  let a=initial;
  const events=['E164','E165','C115','C117','C118','C122','C133','C134','C135','C140','C143','C148',
    'E169','E174','E180','E182','E183','E189','E190'];
  for(const key of events){
    a=await next(()=>$('.step').click());
    assert.equal(a.x2.key,key);
    if(key==='C140'){
      assert.ok(a.calls.some(c=>c.path.includes('plan.drive › estimator.estimate › estimator.f')));
      assert.ok(a.calls.some(c=>c.path.endsWith('plan.drive › plan.run › plan.advance')&&c.n>1));
      await $('.exec-button').click();
      const calls=await $('#exec-calls').innerText();
      for(const name of ['Controller.act','plan.drive','estimator.f','plan.backward'])assert.ok(calls.includes(name),name);
      await $('.exec-button').click();
    }
    if(key==='E190'){
      assert.equal(a.time,'0.005 s');
      assert.notDeepEqual(a.pos.slice(0,105),initial.pos.slice(0,105));
      assert.deepEqual(a.pos.slice(105),initial.pos.slice(105));
    }else assert.deepEqual(a.pos,initial.pos);
  }
  await $('[data-version=raw]').click();
  const src=await $('.compact').textContent();
  for(const text of ['time.thread_time() + .014','int drive(Estimate','int estimate(mjModel','int8[26, 10]','float32[2, 38]','int16[10, 29]'])assert.ok(src.includes(text),text);
  await $('.x2-source select').selectOption({label:'plan.c'});
  assert.ok(await $('.scrollcode').evaluate(e=>e.scrollTop>400));
  await $('[data-version=trace]').click();
  await $('.check-toggle').click();
  assert.ok((await $('#run-checks').textContent()).includes('18,000'));
  await $('.check-toggle').click();
  await $('.toggle').click();
  await page.waitForFunction(()=>framesX2.at(-1)?.x2.step>=8);
  await $('.toggle').click();
  await page.waitForTimeout(270);
  const paused=await current();
  assert.ok(paused.x2.k>=7);
  await $('.x2-tracker select').selectOption('82');
  await page.waitForFunction(()=>framesX2.at(-1)?.x2.revision===82);
  await $('.step:enabled').waitFor();
  const old=await current();
  assert.equal(old.x2.key,'E143');
  assert.equal(old.x2.k,paused.x2.k);
  assert.equal(await $('.program-size').textContent(),'82,355 B');
  assert.equal(await $('.x2-condition option[value=hardware]').count(),0);
  await $('.x2-tracker select').selectOption('91');
  await page.waitForFunction(()=>framesX2.at(-1)?.x2.revision===91);
  await $('.step:enabled').waitFor();
  a=await current();
  assert.equal(a.x2.key,'E169');
  assert.equal(a.x2.k,old.x2.k);
  assert.equal(a.x2.seed,old.x2.seed);
  assert.ok(Math.abs(a.x2.requested-old.x2.requested)>1e-9);
  await $('.x2-align').click();
  assert.equal(await $('.x2-align').getAttribute('aria-pressed'),'true');
  console.log('compared',a.x2.k,a.x2.requested,old.x2.requested);
  await open('?lang=zh&tracker=91&clip=dance&condition=hardware&seed=1');
  await $('.x2-jump').click();
  await page.waitForFunction(()=>framesX2.at(-1)?.x2.hit!=null);
  a=await current();
  assert.equal(a.x2.hit,a.x2.pushAt);
  await checkLayout('push');
  await $('.pool-finish').click();
  await page.waitForFunction(()=>!!framesX2.at(-1)?.x2.result);
  const final=await current();
  assert.equal(final.x2.sim,2000);
  assert.equal(final.x2.result.done,1);
  console.log('completed',final.x2.result.normalized_return,final.x2.dropped);
  await $('.x2-clip select').selectOption('booster');
  await $('.step:enabled').waitFor();
  assert.equal(await $('.program-size').textContent(),'89,587 B');
  assert.equal(await $('.x2-tracker').count(),0);
  assert.ok(!page.url().includes('tracker='));
  await $('.x2-clip select').selectOption('x2_ultra');
  await $('.step:enabled').waitFor();
  assert.equal(await $('.x2-tracker').count(),0);
  assert.equal(await $('.x2-level select').count(),1);
  console.log('booster and cross loaded');
  assert.deepEqual(errors,[]);
} finally { await app.close(); }
