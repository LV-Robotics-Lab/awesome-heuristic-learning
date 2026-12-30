// Test menu routing, the integrated worker, independent controls and the camera.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {start} from './chrome.mjs';
const base=process.argv[2]||'http://127.0.0.1:8000/docs/';
const out=process.argv[3]?.startsWith('--')?null:process.argv[3];
if(out)mkdirSync(out,{recursive:true});
const browser=await start();
try{
  const page=await browser.newPage({viewport:{width:1366,height:850},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(String(e))});
  page.on('response',r=>{if(r.status()>=400&&r.url().includes('/lab/'))errors.push(r.status()+' '+r.url())});
  page.setDefaultTimeout(18000);
  const panel=page.locator('.bench:has(.dm-scene)'),item=q=>panel.locator(q),click=q=>item(q).click();
  const watch=(selector,text)=>page.waitForFunction(([q,value])=>document.querySelector('.bench:has(.dm-scene) '+q)?.textContent.includes(value),[selector,text]);
  const snap=async name=>{if(out)await panel.screenshot({path:join(out,name+'.png')})};
  const elapsed=()=>item('.elapsed').textContent();
  async function ready(method,seed){
    await item('.robot-view[data-policy="'+method+'"][data-seed="'+seed+'"]').waitFor();
    await item('.home:enabled').waitFor();
    assert.equal(await item('.seed option').count(),132);
    assert.equal(await item('.seed select').inputValue(),String(seed));
    assert.equal(await item('.pool-policy select').inputValue(),method);
    assert.equal(await item('.pool-scene select').inputValue(),'drone');
    assert.equal(await item('.dm-marks i').allTextContents().then(a=>a.join('')),'12342');
  }
  async function fit(width,lang){
    await page.setViewportSize({width,height:850});
    await panel.scrollIntoViewIfNeeded();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const ok=await panel.evaluate(root=>{
      const fits=e=>e.scrollWidth<=e.clientWidth+1;
      const rect=q=>root.querySelector(q).getBoundingClientRect();
      const controls=['.dm-card','.dm-chart','.elapsed','.pool-finish','.grasp-jump','.home','.dm-cameras','.seed','.pool-policy','.pool-scene'];
      const errors=[];
      const box=rect('.stage');
      for(const q of controls){
        const a=rect(q);
        if(a.left<box.left-1||a.right>box.right+1||a.top<box.top-1||a.bottom>box.bottom+1)errors.push(q+' outside');
        if(a.width===0)errors.push(q+' hidden');
        for(const s of controls){
          if(s===q)break;
          const b=rect(s);
          if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)errors.push(q+' overlaps '+s);
        }
      }
      for(const q of ['.stage-head','.measure','.viewport','.dm-card','.dm-cameras'])if(!fits(root.querySelector(q)))errors.push('overflow '+q);
      if(!fits(document.documentElement)||!fits(root))errors.push('page width');
      if(Math.abs(rect('.robot-view').width-rect('.viewport').width)>1)errors.push('canvas size');
      return errors;
    });
    if([320,390,1366].includes(width))await snap('start-'+lang+'-'+width);
    assert.deepEqual(ok,[],lang+' '+width+' '+ok.join(', '));
  }
  async function finish(steps,gates,exit,dt){
    await click('.pool-finish');
    await item('.pool-finish').waitFor({state:'hidden'});
    await watch('.elapsed',(steps/50).toFixed(3)+' s');
    const canvas=item('.robot-view');
    assert.equal(await canvas.getAttribute('data-step'),String(steps));
    assert.equal(await canvas.getAttribute('data-sub'),String(steps*10));
    assert.equal(await canvas.getAttribute('data-gates'),String(gates));
    assert.equal(await canvas.getAttribute('data-exit'),exit);
    const values=await item('.measure b').allTextContents();
    assert.equal(values[0],gates+' / 5');
    if(dt)assert.equal(values[2],dt.toFixed(2)+' s');
    assert.equal(await item('.step').isDisabled(),true);
    assert.doesNotMatch(await item('.measure').innerText(),/NaN|Infinity/);
  }
  async function calls(){
    await click('.exec-button');const text=await item('.exec-list').innerText();
    for(const path of ['Pilot.compute_control › Pilot.route','step › substep › onboard','step › substep › integrate','step › sense','Pilot.step_callback'])assert(text.includes(path),path+' '+text.slice(-500));
    assert.doesNotMatch(text,/NaN|Infinity/);
    await click('.exec-button');
  }
  async function inspect(lang){
    await click('.step');await watch('.watch output','G –');
    await click('[data-version=raw]');
    const source=await item('.compact').evaluate(e=>e.firstChild.textContent);
    assert.equal(Buffer.byteLength(source),8953);
    assert.equal(createHash('sha256').update(source).digest('hex'),'f707ba09624a89601782fecd63a5e48c0b85a3f894b5ac769a106ea921d705f4');
    for(const line of [84,180,87,177,182,87,177,184,188,200,203,205]){
      await click('.step');await watch('.watch output','racer.py · L'+line);
      assert.equal(await elapsed(),'0.000 s');
      assert.ok(await page.evaluate(()=>CSS.highlights?.get('piper-current')?.size===1));
    }
    await click('[data-version=trace]');
    await click('.step');await watch('.exec-path','actuate');
    await click('.step');await watch('.exec-path','onboard');
    assert.equal(await elapsed(),'0.000 s');
    await click('.step');await watch('.exec-path','integrate');
    assert.equal(await elapsed(),'0.002 s');
    await click('[data-version=guide]');
    assert.match(await item('.guide-text').innerText(),lang==='en'?/spline|route/i:/样条|路线/);
    await click('[data-version=trace]');
  }
  async function jump(live,lang){
    await click('.grasp-jump');
    await watch('.dm-card','16.3 cm');
    if(live)await watch('.watch output','G2');
    const time=await elapsed();
    await page.waitForTimeout(130);
    assert.equal(await elapsed(),time);
    assert.ok(parseFloat(time)>2.1&&parseFloat(time)<4.2);
    await snap('gate-'+(live?'live':'fixed')+'-'+lang);
    await click('[data-version=raw]');await watch('.watch output','racer.py · L'+(live?170:87));
    if(live){
      await snap('source-'+lang);
      await click('.step');await watch('.watch output','racer.py · L176');
    }
    await click('[data-version=trace]');
  }
  for(const lang of ['en','zh']){
    if(process.argv.includes('--guide')){
      await page.goto(base+'experiments/?lang='+lang+'#drone');
      const go=page.locator('article#drone a[href*="#kori-locomotion"]').first();
      await go.waitFor({state:'attached'});
      const url=new URL(await go.getAttribute('href'),page.url());
      assert.equal(url.searchParams.get('lang')||'en',lang);
      assert.equal(url.searchParams.get('control'),'drone');
      await page.goto(url.href);
    }else{
      await page.goto(base+'?control=drone&policy=live&seed=250000&lang='+lang+'#kori-locomotion');
    }
    await ready('live',250000);
    assert.equal(await elapsed(),'0.000 s');
    assert.match(await page.locator('#showcase .original-link').getAttribute('href'),/extensions\/drone\/racer.py$/);
    console.log(lang,'loaded');
    for(const width of [320,360,390,460,660,834,920,1024,1120,1200,1366])await fit(width,lang);
    console.log(lang,'widths passed');
    for(const name of ['course','detail']){
      await click('[data-cam="'+name+'"]');await snap(name+'-'+lang);
      assert.equal(await item('[data-cam="'+name+'"]').getAttribute('aria-pressed'),'true');
    }
    await click('.home');
    assert.equal(await item('[data-cam="follow"]').getAttribute('aria-pressed'),'true');
    await inspect(lang);
    console.log(lang,'source and substep passed');
    await jump(true,lang);
    await finish(577,5,'finish',11.52);await calls();
    await snap('lap-'+lang);console.log(lang,'first lap');
    await click('.reset');await watch('.elapsed','0.000 s');
    await click('.toggle');
    await page.waitForFunction(()=>parseFloat(document.querySelector('.bench .elapsed').textContent)>.24);
    await click('.toggle');await page.waitForTimeout(200);
    const paused=await elapsed();
    await page.waitForTimeout(180);assert.equal(await elapsed(),paused);
    assert.ok(parseFloat(paused)>0&&parseFloat(paused)<11.52);
    await click('.reset');await watch('.elapsed','0.000 s');
    await item('.pool-policy select').selectOption('fixed');await ready('fixed',250000);
    assert.equal(new URL(page.url()).searchParams.get('policy'),'fixed');
    await jump(false,lang);
    await finish(210,1,'gate 2',2.14);await calls();await snap('fixed-'+lang);
    await item('.seed select').selectOption('250003');await ready('fixed',250003);
    await finish(103,0,'gate 1');await snap('early-'+lang);
    await item('.pool-policy select').selectOption('live');await ready('live',250003);
    assert.equal(new URL(page.url()).searchParams.get('seed'),'250003');
    await finish(577,5,'finish',11.52);
    await item('.seed select').selectOption('250087');await ready('live',250087);await finish(365,3,'gate 3');
    await snap('miss-'+lang);
    await item('.seed select').selectOption('701000');await ready('live',701000);await finish(577,5,'finish',11.52);
    await page.locator('.check-toggle').click();
    assert.match(await page.locator('#run-checks').innerText(),/152/);
    assert.match(await page.locator('#run-checks').innerText(),/112/);
    await page.locator('.check-toggle').click();
    await item('.pool-scene select').selectOption('double');
    await page.locator('.bench .pool-scene:not(.dm-scene)').waitFor();
    assert.equal(new URL(page.url()).hash,'#envpool');
    await page.locator('.bench .pool-scene select').selectOption('drone');
    await ready('live',250000);
    assert.equal(new URL(page.url()).hash,'#kori-locomotion');
    console.log(lang,'menus, pause, faults, calls and checks passed');
  }
  assert.deepEqual(errors,[]);
  console.log('Integrated drone checks passed');await page.close();
}finally{await browser.close()}
