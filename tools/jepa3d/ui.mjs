// Integrated controls, resizing, per-operation stepping and terminal state.
import {start} from './chrome.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
const root=new URL(process.argv[2]||'http://127.0.0.1:8000/docs/');
if(!['localhost','127.0.0.1','[::1]'].includes(root.hostname)&&
    root.href!=='https://lv-robotics-lab.github.io/awesome-heuristic-learning/')throw Error('Expected local preview or the published gallery');
const shots=process.argv[3];
if(shots)mkdirSync(shots,{recursive:true});
const browser=await start();
try{
  const page=await browser.newPage({viewport:{width:1366,height:850},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
  page.on('response',r=>{if(r.status()>=400&&r.url().includes('/lab/'))errors.push([r.status(),r.url()])});
  page.setDefaultTimeout(35000);
  const panel=page.locator('.bench:has(.table-source)'),q=sel=>panel.locator(sel);
  const click=sel=>q(sel).click();
  const snap=async name=>{if(shots)await panel.screenshot({path:join(shots,name+'.png')})};
  const wait=(sel,value)=>page.waitForFunction(([sel,v])=>
    document.querySelector('.bench:has(.table-source) '+sel)?.textContent.includes(v),[sel,value]);
  const elapsed=()=>q('.elapsed').textContent();
  async function ready(seed){
    await q('.piper-camera').waitFor();
    await q('.home:enabled').waitFor();
    assert.equal(await q('.table-source').inputValue(),'jepa3d');
    assert.equal(await q('.table-layout').inputValue(),String(seed));
    assert.equal(await q('.table-task').inputValue(),seed>=70100?'perturb':'clean');
    assert.equal(await q('.table-layout option').count(),100);
    assert.equal(await elapsed(),'0.000 s');
    assert.equal(await q('.program-size').innerText(),'4,489 B');
    assert.equal(await q('.piper-camera canvas').evaluate(c=>c.width*c.height),448*240);
  }
  async function fit(width,height){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const out=await panel.evaluate(e=>{
      const rect=q=>e.querySelector(q).getBoundingClientRect();
      const errors=[],stage=rect('.stage');
      const controls=['.table-source','.table-task','.table-layout','.elapsed','.home','.pool-finish','.piper-camera'];
      if(e.querySelector('.grasp-jump'))controls.push('.grasp-jump');
      for(const k of controls){
        const a=rect(k);
        if(!a.width||a.left<stage.left-1||a.right>stage.right+1||a.bottom>stage.bottom+1||a.top<stage.top-1)errors.push(k+' outside stage');
        for(const b of controls){
          if(k===b)break;
          const p=rect(b);
          if(a.left<p.right-1&&a.right>p.left+1&&a.top<p.bottom-1&&a.bottom>p.top+1)errors.push(k+' overlaps '+b);
        }
      }
      for(const v of [e,e.querySelector('.stage-head'),e.querySelector('.measure'),document.documentElement])
        if(v.scrollWidth>v.clientWidth+2)errors.push((v.className||v.tagName)+' scrolls horizontally');
      return errors;
    });
    assert.deepEqual(out,[],width+'px · '+out.join(', '));
  }
  async function orbit(lang){
    const scene=q('.viewport');
    await scene.scrollIntoViewIfNeeded();
    const box=await scene.boundingBox();
    const read=()=>q('.piper-camera canvas').evaluate(c=>c.toDataURL());
    const digest=async()=>createHash('sha256').update(await scene.screenshot()).digest('hex');
    const x=box.x+box.width*.52,y=box.y+box.height*.48;
    await page.mouse.move(x,y);
    const rgb=await read(),before=await digest();
    await page.mouse.down();
    await page.mouse.move(x+box.width*.17,y-box.height*.09,{steps:6});
    await page.mouse.up();
    assert.notEqual(await digest(),before,'Spectator orbit did not change the rendered scene');
    assert.equal(await read(),rgb,'Spectator orbit changed a policy camera');
    assert.equal(await elapsed(),'0.000 s');
    await snap('orbit-'+lang);
    await click('.home');
    assert.equal(await read(),rgb);
    assert.equal(await elapsed(),'0.000 s');
  }
  async function end(steps,pass){
    await click('.pool-finish');
    await wait('.measure',steps+' / 750');
    assert.equal(await q('.step').isDisabled(),true);
    const text=await q('.measure').innerText();
    assert.match(text,pass?/Pass|通过/:/Miss|未通过/);
    assert.doesNotMatch(text,/NaN|Infinity/);
    assert.equal(await elapsed(),(steps*.032).toFixed(3)+' s');
  }
  for(const lang of ['en','zh']){
    const zh=lang==='zh',seed=zh?70094:70101;
    await page.goto(root.href+'?layout='+seed+'&lang='+lang+'#jepa3d',{waitUntil:'domcontentloaded'});
    await ready(seed);
    for(const width of [320,360,390,460,660,834,920,1024,1120,1200,1366]){
      await fit(width,850);
      if(width===390)await snap('phone-'+lang);
    }
    console.log(lang,'responsive layout OK');
    await snap('start-'+lang);
    await orbit(lang);
    await click('.piper-camera');
    assert.equal(await q('.piper-camera').getAttribute('aria-expanded'),'true');
    await snap('sensors-'+lang);
    await click('.piper-camera');
    await click('[data-version=raw]');
    const src=await q('.compact').evaluate(e=>e.firstChild.textContent);
    assert.equal(Buffer.byteLength(src),4489);
    assert.equal(createHash('sha256').update(src).digest('hex'),'e849fdf0e3a51a9bdc44cc044e4354db7643a553ae7f71d337b8b5197e44ac6e');
    for(const line of [19,21]){
      await click('.step');await wait('.watch output','policy_color_3kb.py · L'+line);
      assert.equal(await elapsed(),'0.000 s');
      assert.equal(await page.evaluate(()=>CSS.highlights.get('piper-current').size),1);
    }
    await snap('source-'+lang);
    await click('[data-version=trace]');
    await click('.exec-button');
    const paths=await q('.exec-list').innerText();
    assert.match(paths,/M.act › det › cv2.minAreaRect/);
    assert.match(paths,/M.act › det › cv2.warpAffine/);
    await snap('calls-'+lang);await click('.exec-button');
    await click('[data-version=guide]');
    assert.match(await q('.guide-text').textContent(),zh?/双臂/:/arms/);
    await click('[data-version=trace]');
    await click('.reset');await wait('.measure','0 / 750');
    await click('.toggle');
    await page.waitForFunction(()=>parseFloat(document.querySelector('.bench .elapsed')?.textContent)>.4);
    if(!zh)await q('.piper-push').waitFor();
    await click('.toggle');await page.waitForTimeout(200);
    const paused=await elapsed();
    await page.waitForTimeout(150);assert.equal(await elapsed(),paused);
    await snap('paused-'+lang);
    await fit(390,844);await snap('action-'+lang);
    await fit(1366,850);
    await click('.reset');await wait('.elapsed','0.000 s');
    if(!zh){
      await click('.grasp-jump');
      await wait('.piper-push','E · 1/24');
      assert.equal(await elapsed(),'2.784 s');
      await page.waitForTimeout(200);
      assert.equal(await elapsed(),'2.784 s');
      assert.match(await q('.piper-camera').textContent(),/#87/);
      await snap('first-push');
    }else assert.equal(await q('.grasp-jump').count(),0);
    await end(zh?750:499,!zh);
    await snap('end-'+lang);
    await click('.reset');await wait('.elapsed','0.000 s');
    const alt=zh?70194:70001;
    await q('.table-task').selectOption(zh?'perturb':'clean');
    await ready(alt);
    assert.equal(new URL(page.url()).searchParams.get('layout'),String(alt));
    console.log(lang,'orbit, step, source, open camera, live paths, run, pause, reset, finish and task switch OK');
  }
  assert.deepEqual(errors,[]);
  await page.close();
}finally{await browser.close()}
