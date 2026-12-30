// Integrated controls, resizing, per-operation stepping and terminal state.
import {start} from './chrome.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
const root=new URL(process.argv[2]||'http://127.0.0.1:8000/docs/');
if(!['localhost','127.0.0.1','[::1]'].includes(root.hostname))throw Error('Loopback only');
const shots=process.argv[3];
if(shots)mkdirSync(shots,{recursive:true});
const lines=readFileSync(new URL('./results.csv',import.meta.url),'utf8').trimEnd().split('\n');
const header=lines.shift().split(',');
const trials=new Map(lines.map(raw=>{
  const v=raw.split(','),o=Object.fromEntries(header.map((k,i)=>[k,v[i]]));
  return [[o.task,o.mode,+o.seed].join('/'),o];
}));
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
  async function ready(seed,task,mode){
    await q('.piper-camera').waitFor();
    await q('.home:enabled').waitFor();
    assert.equal(await q('.table-source').inputValue(),'hl3550');
    assert.equal(await q('.table-layout').inputValue(),String(seed));
    assert.equal(await q('.table-task').inputValue(),task);
    assert.equal(await q('.table-layout option').count(),200);
    assert.equal(await q('.table-revision').inputValue(),mode);
    assert.equal(await q('.grasp-jump').count(),task==='impact'?1:0);
    assert.equal(await elapsed(),'0.000 s');
    assert.equal(await q('.program-size').innerText(),'3,550 B');
    assert.equal(await q('.piper-camera canvas').evaluate(c=>c.width*c.height),128*128);
  }
  async function fit(width,height){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const out=await panel.evaluate(e=>{
      const rect=q=>e.querySelector(q).getBoundingClientRect();
      const errors=[],stage=rect('.stage');
      const controls=['.table-source','.table-revision','.hl3550-view','.table-task','.table-layout','.elapsed','.home','.pool-finish','.piper-camera'];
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
      const cap=e.querySelector('.piper-camera span');
      if(cap.scrollWidth>cap.clientWidth+1)errors.push('Caption too wide');
      if(e.querySelector('.piper-push:not([hidden])')){
        const b=rect('.piper-push');
        if(b.left<rect('.pool-finish').right||b.right>rect('.home').left)errors.push('Action badge overlap');
      }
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
    for(const key of ['close','full','top','follow']){
      await click('.hl3550-view');
      assert.equal(await read(),rgb);
      await snap(key+'-'+lang);
    }
    await click('.home');
    assert.equal(await read(),rgb);
    assert.equal(await elapsed(),'0.000 s');
  }
  async function end(expected){
    const steps=+expected.browser_steps,pass=+expected.browser_pass===1;
    await click('.pool-finish');
    await wait('.measure',steps+' / 160');
    assert.equal(await q('.step').isDisabled(),true);
    const text=await q('.measure').innerText();
    assert.match(text,pass?/Pass|通过/:/Miss|未通过/);
    assert.doesNotMatch(text,/NaN|Infinity/);
    assert.equal(await elapsed(),(steps*.016).toFixed(3)+' s');
    assert.match(await q('.piper-camera').textContent(),new RegExp('RGB '+steps+' · (read|读) '+
        (expected.task==='impact'?'[1-9][0-9]+':'0')+'$'));
  }
  for(const lang of ['en','zh']){
    const zh=lang==='zh',seed=10000,mode=zh?'nominal':'perturbed',task='impact';
    const expected=trials.get([task,mode,seed].join('/'));
    await page.goto(root.href+'?task='+task+'&layout='+seed+'&revision='+mode+'&lang='+lang+'#hl3550',
      {waitUntil:'domcontentloaded'});
    await ready(seed,task,mode);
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
    assert.equal(Buffer.byteLength(src),3550);
    assert.equal(createHash('sha256').update(src).digest('hex'),'45d2169e5d0374e834f1a7a36807981a46da5ec22260f953981186ccc0dda871');
    for(const line of [14,15,17,18]){
      await click('.step');await wait('.watch output','policy.py · L'+line);
      assert.equal(await elapsed(),'0.000 s');
      assert.equal(await page.evaluate(()=>CSS.highlights.get('piper-current').size),1);
    }
    await snap('source-'+lang);
    await click('[data-version=trace]');
    await click('.exec-button');
    const paths=await q('.exec-list').innerText();
    assert.match(paths,/act › G › C › np.where/);
    assert.match(paths,/act › G › P/);
    await snap('calls-'+lang);await click('.exec-button');
    await click('[data-version=guide]');
    assert.match(await q('.guide-text').textContent(),zh?/首帧/:/first frame/);
    await click('[data-version=trace]');
    await click('.reset');await wait('.measure','0 / 160');
    await click('.toggle');
    await page.waitForFunction(()=>parseFloat(document.querySelector('.bench .elapsed')?.textContent)>.048);

    await click('.toggle');await page.waitForTimeout(200);
    const paused=await elapsed();
    await page.waitForTimeout(150);assert.equal(await elapsed(),paused);
    await snap('paused-'+lang);
    await fit(390,844);await snap('action-'+lang);
    await fit(1366,850);
    await click('.reset');await wait('.elapsed','0.000 s');
    await click('.grasp-jump');
    await wait('.piper-push','Δ');
    const stamp=(+expected.displaced*.016).toFixed(3)+' s';
    assert.equal(await elapsed(),stamp);
    await page.waitForTimeout(200);
    assert.equal(await elapsed(),stamp);
    assert.match(await q('.piper-camera').textContent(),new RegExp('RGB '+expected.displaced+' · (read|读) '+
        (+expected.displaced-1)+'$'));
    await snap('first-push-'+lang);
    const marks=page.locator('.hl3550-events b');
    assert.deepEqual(await marks.allTextContents(),[expected.fire,expected.contact+'·'+expected.substep+'/8',
      expected.displaced,'–']);
    if(shots)await page.locator('.lab-note:has(.hl3550-events)').screenshot({path:join(shots,'events-'+lang+'.png')});
    await fit(320,844);await snap('hit-phone-'+lang);await fit(1366,850);
    await end(expected);await snap('end-'+lang);
    assert.equal(await marks.nth(3).textContent(),'RGB '+expected.lock_t);
    await click('.reset');await wait('.elapsed','0.000 s');
    const alt=10199;
    await q('.table-layout').selectOption(String(alt));
    await ready(alt,task,mode);
    assert.equal(new URL(page.url()).searchParams.get('layout'),String(alt));
    const type=zh?'perturbed':'nominal';
    await q('.table-revision').selectOption(type);
    await ready(alt,task,type);
    for(const name of zh?['earbud','marker']:['slot','turn']){
      await q('.table-task').selectOption(name);
      await ready(alt,name,type);
      await snap(name+'-start');
      await end(trials.get([name,type,alt].join('/')));
      await snap(name+'-end');
    }
    console.log(lang,'camera, orbit, switching views, source, calls, step, play, pause, reset, impact, finish and menus OK');
  }
  assert.deepEqual(errors,[]);
  await page.close();
}finally{await browser.close()}
