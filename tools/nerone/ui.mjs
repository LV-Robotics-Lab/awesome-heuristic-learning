// Exercise the actual worker in the bilingual player, verify both cameras,
// and monitor motion, branch events and the independent score.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {start} from '../nero/chrome.mjs';

const [base='http://127.0.0.1:4314/',dir,scenes='handle-8,count.handle-8',lang='en']=process.argv.slice(2);
const browser=await start();
try{
  const page=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});
  const issues=[];
  page.setDefaultTimeout(30000);
  if(dir)mkdirSync(dir,{recursive:true});
  page.on('pageerror',e=>{issues.push(e.message);console.error(e.stack.slice(0,420))});
  page.on('response',r=>{if(r.status()>=400&&/\/lab\//.test(r.url()))issues.push(r.url())});
  page.on('console',m=>{
    if(m.type()==='error'){
      const message=m.text().slice(-220);
      if(!/favicon/.test(message))issues.push(message);
      console.error(message);
    }
  });
  await page.addInitScript(()=>{
    const Native=globalThis.Worker;
    window.Worker=class extends Native{
      constructor(...p){
        super(...p);
        this.addEventListener('message',({data:s})=>{
          if(s.error){console.error(s.error);window.err=s.error}
          if(!s.nero)return;
          if(s.nero.pixels)window.sensor=s.nero.pixels;
          if(s.start)window.startFrame=s;
          window.frame=s;
        });
      }
    };
  });
  const bench=page.locator('.bench.nerone'),node=q=>bench.locator(q),click=q=>node(q).click();
  const wait=async fn=>{
    await page.waitForFunction('window.err || (window.frame && ('+fn+')(window.frame))',null,{timeout:180000});
    const message=await page.evaluate(()=>window.err);
    if(message)throw Error(message);
    await page.locator('.bench.nero .nero-phase').waitFor();
  };
  const shot=async key=>{
    if(dir){
      await bench.screenshot({path:join(dir,lang+'-'+key+'.png')});
      await page.locator('.one-inspection').screenshot({path:join(dir,lang+'-'+key+'-score.png')});
    }
  };
  const verifyScore=async result=>{
    await page.locator('.one-verdict > details > summary').click();
    assert.equal(await page.locator('.one-verdict > details > .one-scroll tbody tr').count(),result.total);
    await page.locator('.one-attempts summary').click();
    const rows=page.locator('.one-attempts tbody tr');
    assert.equal(await rows.count(),result.closures);
    for(const [i,a] of result.attempts.entries()){
      const cells=await rows.nth(i).locator('td').allTextContents();
      assert.equal(cells[0],a.closure.toFixed(3));
      assert.equal(cells[1],a.bilateral_samples+' / '+a.carry_samples);
      assert.equal(cells[2],String(a.max_gap_ms));
      assert.equal(cells[3],a.lift_mm.toFixed(2));
    }
  };
  for(const key of scenes.split(',')){
    console.log('Start',lang,key);
    const [scene,selection]=key.replace(/^count\./,'').split('@'),count=key.startsWith('count.');
    // The previous in-page control may already have set this exact URL.
    // Force a clean entry and keep the event even on a warm cache.
    await page.goto('about:blank');
    await page.goto(base+'?lang='+lang+'&task='+scene+(count?'&rule=2':'')+(selection?'&cue='+selection:'')+'#nerone',{waitUntil:'domcontentloaded'});
    await wait(()=>!!window.startFrame);
    await bench.scrollIntoViewIfNeeded();
    if(scene==='film'||scene==='handle-8'){
      assert.equal(await node('.table-task').inputValue(),scene);
      assert.equal(await node('.table-rule').inputValue(),count?'2':'13');
    }else assert.equal(await node('.table-layout').inputValue(),scene);
    assert(['nero','nerone'].includes(await node('.table-source').inputValue()));
    if(selection==='contact'){
      await wait(s=>s.checkpoint);
      const event=await page.evaluate(()=>[frame.nero.impact,frame.time,frame.trace.ops.at(-1).calls]);
      const [hit,time,calls]=event;
      assert.equal(hit.first,Math.round(1000*parseFloat(time)));
      assert.equal(hit.touch,1);
      assert(hit.peak_N>0&&hit.valid);
      assert(calls.some(c=>c.path.endsWith('mj_step')));
      assert((await page.locator('.one-shift').textContent()).includes(hit.peak_N.toFixed(2)));
      await shot(key+'-hit');
      await click('.step');await click('.step');
      await wait(s=>s.nero.impact.at>s.nero.impact.first);
      const moved=await page.evaluate(()=>frame.nero.impact);
      assert.equal(moved.at,hit.first+1);assert(moved.shift_mm>hit.shift_mm);
      console.log('Impact',time,hit.peak_N,moved.shift_mm);
      await page.locator('.one-hit').click();
      await page.waitForURL(/cue=replan/);
      await wait(s=>s.checkpoint&&s.nero.at?.line===94);
      assert((await page.evaluate(()=>frame.nero.impact)).first===hit.first);
      continue;
    }
    if(selection&&selection!=='replan'){
      await wait(s=>s.checkpoint);
      const vote=await page.evaluate(()=>({at:frame.nero.at,offer:frame.nero.offer,active:frame.nero.active,
        attempts:frame.nero.attempts,when:frame.time,calls:frame.trace.ops.at(-1).calls}));
      assert.equal(vote.at.line,140);
      assert.equal(vote.attempts,+selection);
      assert(vote.calls.some(c=>c.path.endsWith('G.start_attempt › Port.start_attempt')));
      console.log('Selected',vote.when,vote.active,vote.attempts,vote.offer.index,vote.offer.n);
      await shot(key+'-selected');
      await click('[data-version=raw]');
      assert.match(await page.evaluate(()=>String([...CSS.highlights.get('piper-current')][0])),/^C.start_attempt/);
      await click('[data-version=trace]');
      await click('.step');await wait(s=>s.nero.phase==='approach');
      assert.equal(await page.evaluate(()=>frame.time),vote.when);
      await click('.step');await wait(s=>s.nero.at?.line===82);
      await click('.step');await wait(s=>s.trace.ops.at(-1)?.calls?.some(c=>c.path.endsWith('mj_step')));
      assert.equal(Math.round((await page.evaluate(()=>parseFloat(frame.time))-parseFloat(vote.when))*1000),1);
      await click('.pool-finish');await wait(s=>s.done);
      const result=await page.evaluate(()=>frame.nero.score);
      await verifyScore(result);
      await shot(key+'-end');
      console.log('Complete',key,result.seconds,result.carried,result.total,result.two_pad_samples);
      if(dir)writeFileSync(join(dir,key+'.json'),JSON.stringify(result,null,2)+'\n');
      continue;
    }
    const start=await page.evaluate(()=>[...frame.pos]);
    console.log('Loaded',await page.evaluate(()=>[startFrame.shapes.length,startFrame.camera.cloth.length,startFrame.raw?.length]));
    if(selection!=='replan'){
      await shot(key+'-start');
      await click('.step');await wait(s=>s.line>=0);
      assert.match(await node('.watch output').innerText(),/rad/);
      await click('.step');await wait(s=>s.time==='0.020 s');
      assert.equal(await page.evaluate(()=>frame.trace.ops.at(-1).calls.some(c=>c.path.includes('v.J')&&c.path.includes('mj_step'))),true);
      await click('.nero-jump');
    }
    await wait(s=>s.checkpoint||s.done);
    const [a,phase]=await page.evaluate(()=>[frame.nero,frame.time]);
    console.log('Checkpoint',phase,a.offer.n,a.offer.cost,a.at);
    assert.equal(a.found,true);
    if(scene==='impact'){
      assert.equal(a.at.line,94);
      assert.equal(a.cancels,1);
      assert(a.impact.first<a.impact.at&&a.impact.valid&&a.impact.peak_N>0&&a.impact.applied===24);
      assert.equal(a.impact.at,a.recheck.at);
      assert.equal(a.active,'Eraser');
      assert.ok(a.photo.detail&&!a.photo.grouped);
      assert.ok(a.note.includes('> 6 mm'));
      assert.ok(await page.locator('.one-actions a[href*="task=impact"][href$="#nero"]').count());
      assert.ok(await page.evaluate(()=>frame.trace.ops.at(-1).calls.some(c=>c.path.endsWith(' › v.M › Port.report'))));
      assert.equal(a.pulse.start,1580);assert.equal(a.pulse.ticks,24);
      assert(a.recheck.residuals.length>40);
      assert(a.recheck.quantile>.006);
      assert.equal(a.recheck.at,Math.round(parseFloat(phase)*1000));
      const tested=page.locator('.one-check');
      assert(await tested.isVisible());
      assert((await tested.textContent()).includes((a.recheck.quantile*1000).toFixed(3)));
      await shot(key+'-replan');
      const toggleCrop=page.locator('.one-crop'),sample=page.locator('.one-sample');
      const before=await sample.textContent();
      assert.equal(await toggleCrop.getAttribute('aria-pressed'),'true');
      await toggleCrop.click();
      assert.equal(await toggleCrop.getAttribute('aria-pressed'),'false');
      assert.equal(await sample.textContent(),before);
      await shot(key+'-full-frame');
      await toggleCrop.click();
      await page.locator('.one-map').click();
      const prev=await page.locator('.one-sample').textContent();
      await page.locator('.one-map').press('ArrowRight');
      assert.notEqual(await page.locator('.one-sample').textContent(),prev);
      const after=await page.evaluate(()=>[frame.nero.at.line,frame.time]);
      assert.deepEqual(after,[94,phase]);
      for(const width of [390,320,1366]){
        await page.setViewportSize({width,height:900});await page.waitForTimeout(130);
        assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
        await shot(key+'-'+width);
      }
      await page.locator('.one-map').blur();
      await bench.scrollIntoViewIfNeeded();
      await click('[data-version=raw]');
      const cursor=await page.evaluate(()=>String([...CSS.highlights.get('piper-current')][0]));
      assert.match(cursor,/report\(cancel='view changed'/);
      await click('[data-version=trace]');
      await click('.step');await wait(s=>s.nero.phase==='rescan');
      assert.equal(await page.evaluate(()=>frame.time),phase);
      await click('.pool-finish');await wait(s=>s.done);
      const result=await page.evaluate(()=>frame.nero.score);
      assert.equal(result.replans,1);
      await verifyScore(result);
      console.log('Replan',phase,a.note,result.first,result.total);
      if(dir)writeFileSync(join(dir,key+'.json'),JSON.stringify(result,null,2)+'\n');
      await shot(key+'-end');
      await page.locator('.one-actions a').click();
      await wait(s=>s.start&&s.raw.length===14098);
      assert.equal(new URL(page.url()).hash,'#nero');
      assert.equal(await page.locator('.table-task').inputValue(),'impact');
      assert.equal(await page.locator('.one-inspection').count(),0);
      continue;
    }
    assert(a.photo?.grouped);
    assert.equal(a.at.line,149);
    assert.equal(a.offer.index,0);
    assert(a.cloud.length>150);
    assert.ok((await page.locator('.one-geometry').innerText()).includes((a.offer.xy[0]*1000).toFixed(2)));
    assert(await page.locator('.one-answer').textContent().then(s=>s.includes(count?String(Math.min(...a.offer.n)):a.offer.cost.toFixed(2))));
    assert(await page.evaluate(()=>frame.trace.ops.at(-1).calls.some(c=>c.path.endsWith(' › w › s')&&c.n===frame.nero.offer.candidates)));
    await page.locator('.one-chart').click();
    assert.equal(await page.locator('.one-chart').getAttribute('aria-pressed'),'true');
    await page.locator('.one-chart').click();
    await shot(key+'-stop');
    await click('[data-version=raw]');
    assert.equal(await node('.compact').evaluate(el=>el.firstChild.data),await page.evaluate(()=>startFrame.raw));
    assert.match(await node('.watch output').innerText(),/one\.py( Δ)? · L149/);
    const sourceSpan=await page.evaluate(()=>Array.from(CSS.highlights.get('piper-current')||[]).map(r=>String(r)).join(''));
    assert.equal(sourceSpan,count?'s=lambda n,r:min(n)':'s=lambda n,r:min(r*r/~n)');
    await shot(key+'-source');
    await click('[data-version=trace]');
    const match=await node('.piper-camera canvas').evaluate(el=>{
      const c=el.getContext('2d'),data=c.getImageData(0,0,el.width,el.height).data;
      let i=0;
      return data.every((v,k)=>k%4===3||v===window.sensor[i++])&&i===sensor.length&&new Set(sensor).size>10;
    });
    assert(match);
    await click('.piper-camera');await shot(key+'-wrist');await click('.piper-camera');
    await click('.nero-angle');await shot(key+'-desk');
    await click('.nero-angle');await shot(key+'-grip');
    await click('.home');
    if(scene==='handle-8'&&!count){
      await click('.step');await wait(s=>s.nero.at?.line===128);
      assert.equal(await page.evaluate(()=>frame.time),phase);
      await click('.toggle');await wait(s=>parseFloat(s.time)>1.4);
      await click('.toggle');await page.waitForTimeout(130);
      const prev=await page.evaluate(()=>frame.time);await page.waitForTimeout(200);
      assert.equal(await page.evaluate(()=>frame.time),prev);
      assert.notDeepEqual(await page.evaluate(()=>[...frame.pos]),start);
      for(const width of [834,390,320,1366]){
        await page.setViewportSize({width,height:904});
        await page.waitForTimeout(100);await shot(key+'-'+width);
        const test=await bench.evaluate(el=>{
          const buttons=Array.from(el.querySelectorAll('.stage-head select,.pool-finish,.home,.nero-angle,.nero-jump,.piper-camera,.nero-phase'))
            .map(b=>b.getBoundingClientRect()).filter(b=>b.width);
          const bad=buttons.some((a,i)=>buttons.slice(i+1).some(b=>Math.min(a.right,b.right)>1+Math.max(a.left,b.left)&&
            Math.min(a.bottom,b.bottom)>1+Math.max(a.top,b.top)));
          return [document.body.scrollWidth<=innerWidth,buttons.every(b=>b.left>=-1&&b.right<innerWidth+1),!bad];
        });
        assert.deepEqual(test,[true,true,true],width+' overlap '+test.join(','));
      }
    }
    await click('.pool-finish');await wait(s=>s.done);
    const result=await page.evaluate(()=>frame.nero.score);
    assert(result&&result.total>0);
    await verifyScore(result);
    if(scene==='handle-8')assert.equal(result.blade.blade_steps>0,count);
    console.log('Complete',key,result.seconds,result.carried,result.total,result.two_pad_samples);
    if(dir)writeFileSync(join(dir,key+'.json'),JSON.stringify(result,null,2)+'\n');
    await shot(key+'-end');
    if(scene==='handle-8'){
      await page.locator('.one-verdict tbody button').first().click();
      await wait(s=>s.checkpoint&&s.nero.attempts===1);
      const link=new URL(page.url());
      assert.equal(link.searchParams.get('cue'),'1');
      assert.equal(link.searchParams.get('task'),scene);
      assert.equal(link.searchParams.get('rule'),count?'2':null);
      assert.equal(await page.evaluate(()=>frame.nero.at.line),140);
      assert.equal(await page.evaluate(()=>frame.nero.active),'Scissors');
      assert.equal(await page.locator('.one-inspection').count(),1);
    }
    await click('.reset');await wait(s=>s.reset&&!s.checkpoint&&!s.start);
    assert.deepEqual(await page.evaluate(()=>[...frame.pos]),start);
    assert(await node('.piper-camera').isHidden());
    assert(await node('.nero-jump').isVisible());
  }
  assert.deepEqual(issues,[]);
}finally{await browser.close()}
