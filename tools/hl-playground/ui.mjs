// node tools/hl-playground/ui.mjs http://127.0.0.1:4306/ [screenshot directory]
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {local} from './chrome.mjs';

const [site,folder]=process.argv.slice(2);
if(folder)mkdirSync(folder,{recursive:true});
await local(site,async({page,url,version})=>{
  const bench=page.locator('.bench.lp');
  page.setDefaultTimeout(9000);
  const wait=selector=>page.locator('.bench.lp'+selector).waitFor();
  const pause=()=>wait('[data-mode=paused]');
  const q=selector=>bench.locator(selector);
  const click=selector=>q(selector).click();
  const text=selector=>q(selector).textContent();
  const value=key=>bench.getAttribute('data-'+key);
  const pick=(cls,key)=>q(cls).selectOption(String(key));
  const stats=async()=>{
    const failures=await bench.evaluate(b=>{
      const clipped=[];
      if(document.documentElement.scrollWidth>innerWidth+1)clipped.push('body');
      for(const el of [b,...b.querySelectorAll('.editor,.stage,.lp-pair,.lp-driver,.lp-card,.lp-signals,.lp-turn,.lp-mapbar,.stage-head,.editor-head,.tools')]){
        if(el.clientWidth&&el.scrollWidth>el.clientWidth+1)clipped.push(el.className+' '+el.scrollWidth+'/'+el.clientWidth);
      }
      for(const canvas of b.querySelectorAll('canvas')){
        const ctx=canvas.getContext('2d');
        const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
        let bright=0;
        for(let i=0;i<pixels.length;i+=4)if(pixels[i]>160||pixels[i+1]>180)bright++;
        if(bright<30)clipped.push('empty canvas');
      }
      return clipped;
    });
    assert.deepEqual(failures,[],page.url());
  };
  const shot=async name=>{
    if(folder)await bench.screenshot({path:join(folder,name+'.png')});
  };
  async function change(id,code,a){
    await pick('.lp-preset',id);
    await wait('[data-track="'+code+'"][data-program="'+a+'"][data-tick="0"][data-op=entry]');
  }
  async function jump(tick){
    await click('.lp-seek');await wait('[data-mode=paused][data-tick="'+tick+'"]');
  }
  async function finish(times,status='finish/finish'){
    await click('.lp-end');
    await wait('[data-done=true][data-mode=paused]');
    assert.equal(await value('outcome'),status);
    if(times)assert.equal(await value('seconds'),times);
    await stats();
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const lang of ['en','zh']){
    await page.goto('about:blank');
    await page.goto(new URL('?traffic=line&lang='+lang+'#drive',url).href,{waitUntil:'domcontentloaded'});
    await wait('[data-op=entry]');
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await q('.lp-track option').count(),212);
    assert(!/undefined|NaN/.test(await text('.lp-track')));
    assert.equal(await q('.lp-a select option').count(),7);
    assert.equal(await q('.lp-preset option').count(),8);
    assert.equal(await value('tick'),'0');
    assert((await text('.lp-wheels')).includes('— / —'));
    for(let i=2;i<=10;i++){
      await click('.lp-line');
      assert.equal(await value('file'),'HL');assert.equal(await value('row'),String(i));
      assert.equal(await value('tick'),'0');
      if(i<10)assert((await text('.lp-wheels')).includes('— / —'));
    }
    assert.equal(await value('op'),'return');
    assert(!(await text('.lp-wheels')).includes('— / —'));
    for(const phase of ['valid','motorL','motorR','integrate','motion','axle','probe','bounds','input','entry']){
      await click('.lp-line');assert.equal(await value('op'),phase);
    }
    assert.equal(await value('tick'),'1');
    await click('.lp-step');assert.equal(await value('tick'),'2');
    await click('.exec-button');
    assert((await text('.lp-calls')).includes('Math.exp'));
    await q('.lp-calls button').filter({hasText:'Math.exp'}).first().click();
    assert((await text('.lp-hit')).includes('Math.exp'));
    assert((await q('.lp-files a').getAttribute('href')).endsWith('selected.js#L6'));
    await pick('.lp-files select','engine');
    assert((await text('.lp-code')).includes('function project'));
    await click('.lp-files button');
    assert.equal(await q('.lp-files select').inputValue(),'HL');
    await click('[data-pane=trace]');
    await click('.exec-button');
    await jump(194);
    for(const width of [1440,1120,921,821,820,768,430,390,375,360,320]){
      await page.setViewportSize({width,height:width<900?844:925});
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      await stats();
      if([320,390,821,1440].includes(width))await shot(lang+'-'+width);
      if([1440,375].includes(width)){
        const toggle=page.locator('button.check-toggle');
        await toggle.click();const proof=page.locator('#run-checks');
        assert((await proof.innerText()).includes('610,310'));
        assert.equal(await proof.locator('a').count(),3);
        await toggle.press('Escape');assert(!(await proof.isVisible()));
      }
    }
    await page.setViewportSize({width:1320,height:910});
    await click('.lp-mapmode');assert.equal(await q('.lp-mapmode').getAttribute('aria-pressed'),'true');
    await click('.lp-mapmode');
    await click('.enlarge');await wait('.expanded');
    await page.keyboard.press('Escape');
    assert(!((await bench.getAttribute('class')).includes('expanded')));
    await finish('8.64/4.1','finish/out_of_bounds');
    await click('.lp-b .lp-zoom');
    assert.equal(await value('program'),'V0');
    await jump(194);assert.equal(await value('done'),'false');
    await change(1,'D-007','V5');
    assert.equal(await q('.lp-a select option').count(),14);
    await jump(250);
    assert.equal(await text('.lp-a .lp-turn output'),'−0.850→−0.008');
    assert.equal(await text('.lp-b .lp-turn output'),'−0.850→−0.769');
    await click('.lp-b .lp-focus');assert.equal(await value('program'),'V6');
    await shot(lang+'-brake');
    await finish('6/10.54','out_of_bounds/finish');
    await change(2,'F-005','HL');await jump(540);await finish('14.1/15.14');
    await change(3,'F-054','HL');await finish('8.84/7.92');
    await change(4,'F-003','Score');
    for(let i=0;i<3;i++)await click('.lp-line');
    assert.equal(await value('op'),'test');assert.equal(await value('row'),'5');
    assert.equal(await text('.lp-feedback output'),'condition=false');
    await click('.lp-line');assert.equal(await value('row'),'12');
    await jump(207);await click('.lp-b .lp-focus');
    await click('.exec-button');const calls=await text('.lp-calls');
    assert(calls.includes('limit')&&calls.includes('Math.atan2')&&calls.includes('Math.hypot'));
    await shot(lang+'-calls');
    await click('.exec-button');await finish('8.34/9.24');
    await change(5,'E-020','V12');
    assert.equal(await q('.lp-a select option').count(),3);
    await finish('7.78/7.48');
    await change(6,'E-064','V12');
    await finish(null);
    assert.equal((await value('seconds')).split('/')[0],'8.88');
    console.log(lang,'E-064, V8/device',await value('seconds'));
    await click('[data-pane=guide]');assert(await q('.lp-math').isChecked());
    await shot(lang+'-guide');
    await q('.lp-math').uncheck();
    await wait('[data-tick="0"]');await finish('8.88/8.88');
    await click('[data-pane=trace]');
    await pick('.lp-track','F-010');
    await wait('[data-track="F-010"]');
    await pick('.lp-a select','PID');await wait('[data-program=PID]');
    for(let i=0;i<7;i++)await click('.lp-line');
    assert.equal(await value('op'),'test');assert.equal(await value('row'),'11');
    assert.equal(await text('.lp-feedback output'),'condition=false');
    await click('.lp-line');assert.equal(await value('row'),'12');
    await click('.reset');await wait('[data-tick="0"][data-op=entry]');
    await pick('.speed select','trace');
    await click('.toggle');await page.waitForFunction(()=>document.querySelector('.bench.lp').dataset.row==='6');await click('.toggle');
    await pause();assert.equal(await value('tick'),'0');
    await pick('.speed select','2');await click('.toggle');
    await page.waitForFunction(()=>Number(document.querySelector('.bench.lp').dataset.tick)>=8);
    await click('.toggle');await pause();const frozen=await value('tick');
    await page.waitForTimeout(110);assert.equal(await value('tick'),frozen);
    assert(page.url().includes('pilot=PID'));
    await pick('.speed select','auto');
    await change(0,'F-003','HL');
    await bench.evaluate(b=>{
      window.keyRows=[];
      window.keyObserver=new MutationObserver(()=>{
        if(b.dataset.tick==='194')window.keyRows.push(b.dataset.op);
      });
      window.keyObserver.observe(b,{attributes:true,attributeFilter:['data-order']});
    });
    await click('.toggle');
    await page.waitForFunction(()=>window.keyRows.includes('return'));
    await click('.toggle');await pause();
    const seen=await page.evaluate(()=>{window.keyObserver.disconnect();return window.keyRows});
    assert(seen[0]==='entry'&&seen.filter(r=>r==='write').length===8,seen.join('/'));
  }
  await pick('.lp-family','roundabout');
  await page.locator('.dr-pickers select[data-dr=task]').waitFor();
  assert(!page.url().includes('pilot='));
  await page.locator('.dr-pickers select[data-dr=task]').selectOption('line');
  await wait('[data-track="F-003"]');
  assert.equal(await value('program'),'HL');
  await page.locator('#lang').click();await wait('[data-op=entry]');
  assert.equal(await q('.lp-line').innerText(),'Line');
  console.log('PASS · Chrome',version,'· both languages, 11 widths, 7 presets, closed-loop controls and executed branches');
});
