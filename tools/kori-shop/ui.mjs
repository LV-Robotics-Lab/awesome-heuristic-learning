import {start} from '../nero/chrome.mjs';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const root=process.env.KS_URL||'http://127.0.0.1:4325/';
const browser=await start(),problems=[],errors=[];
const counts={};
try{
  const page=await browser.newPage({viewport:{width:1400,height:970},reducedMotion:'reduce'});
  page.on('pageerror',e=>{console.error(e.stack);errors.push(String(e))});
  page.on('response',r=>{if(r.url().includes('lab/kori-shop/')&&r.status()>=400)errors.push(r.status()+' '+r.url())});
  page.setDefaultTimeout(6000);
  const $=css=>page.locator('.kori-shop '+css);
  const job=page.locator('.kori-shop');
  const shot=async file=>{if(process.env.KS_SHOTS)await job.screenshot({path:process.env.KS_SHOTS+'/'+file+'.png'})};
  const go=async params=>{
    await page.goto(root+'?'+params+'#kori-shop');
    await page.waitForSelector('.kori-shop[data-ready=true]');
    await page.evaluate(()=>document.fonts.ready);
  };
  const stage=async id=>page.waitForSelector('.kori-shop[data-eval="'+id+'"][data-ready=true]');
  const step=async k=>$('.rv-seek').evaluate((e,k)=>{e.value=k;e.dispatchEvent(new Event('input'))},k);
  const choose=async k=>{
    await $('.ks-nav input').fill(String(k));
    await $('.ks-nav input').press('Enter');await stage(k);
  };
  const read=()=>job.evaluate(e=>({...e.dataset}));
  async function layout(label,width){
    await page.setViewportSize({width,height:880});
    await page.waitForTimeout(100);
    const r=await job.evaluate(e=>{
      const sel='.stage-head,.ks-board,.ks-top,.ks-status,.ks-current,.ks-detail,.ks-nav,.ks-route,.editor-head,.tools,.measure,.watch,.rv-statement code,.rv-statement small';
      const clipped=[...e.querySelectorAll(sel)].filter(x=>x.scrollWidth>x.clientWidth+2&&x.clientWidth>2).map(x=>x.className+' '+x.scrollWidth+'/'+x.clientWidth);
      const c=e.querySelector('.ks-shop'),b=c.getBoundingClientRect();
      const f=e.querySelector('.listing .on'),p=e.querySelector('.scrollcode').getBoundingClientRect();
      const h=f?.getBoundingClientRect();
      return {clipped,bounds:b.width>0&&b.height>0&&b.left>=-1&&b.right<=innerWidth+1,
        visible:!!h&&h.bottom>p.top&&h.top<p.bottom};
    });
    if(r.clipped.length||!r.bounds||!r.visible){problems.push([label,width,r]);console.log('layout',label,width,r)}
    counts.layouts=(counts.layouts||0)+1;
  }
  await go('ksCue=best');
  assert.equal(await $('.ks-case option').count(),82);
  assert.equal(await $('.logistics-picker').inputValue(),'kori-shop');
  assert.equal((await read()).cost,'1005');
  await step(361);assert.equal((await read()).operation,'35');
  assert.equal(await $('.listing .on output').textContent(),'92 + max(274, 356) = 448');
  await shot('floor');
  await $('.exec-button').click();
  assert.match(await $('.exec-calls, .exec-list').innerText(),/shopStage/);
  await $('.exec-list button').nth(1).click();
  assert.equal(await $('.listing .on b').textContent(),'48');
  await $('.rv-location').click();
  assert.match(await $('.rv-hot').textContent(),/queue1/);
  await $('[data-version=guide]').click();
  assert.equal(await $('.rv-guide section').count(),7);
  await $('[data-version=trace]').click();
  await $('.ks-focus').selectOption('j3');
  await $('.ks-route button').nth(3).click();
  assert.equal((await read()).operation,'33');
  await $('.ks-focus').selectOption('m3');
  await $('.ks-shop').click({position:{x:32,y:45}});
  assert.equal(await $('.ks-focus').inputValue(),'m0');
  await $('.ks-chart').click({position:{x:160,y:60}});
  assert.ok(+((await read()).time)>0);
  await $('.ks-first').click();await stage(1);
  assert.equal((await read()).cost,'1353');
  await $('.ks-next').click();
  await page.waitForFunction(()=>document.querySelector('.kori-shop').dataset.eval!=='1');
  await $('.ks-best').click();await stage(15020);
  await $('[data-floor=search]').click();await stage(1);
  await choose(3);assert.ok(await $('.listing [data-pos="82"]').count());
  await choose(15020);assert.ok(await $('.listing [data-pos="37"]').count());
  await shot('record');
  await choose(16384);
  assert.equal((await read()).done,'true');
  await $('.reset').click();await stage(1);
  await $('.rv-end').click();await stage(15020);
  await $('[data-floor=lines]').click();
  assert.equal(await $('.listing .on b').textContent(),'43');
  const lineCount=await page.evaluate(async()=>{
    const bench=document.querySelector('.kori-shop'),step=bench.querySelector('.step'),history=[];
    for(let k=0;k<2000;k++){
      const n=+bench.querySelector('.listing .on b').textContent,x=+bench.dataset.operation;
      if(+bench.dataset.cursor!==k)throw Error('cursor '+bench.dataset.cursor+' / '+k);
      history.push(n*1000+x);if(step.disabled)break;step.click();
    }
    const {solver}=await import('./lab/kori-shop/kernel.js');
    const s=await solver(),input=(await fetch('./lab/kori-shop/instances.json').then(r=>r.json())).orb03;
    const solution=s.solve(input,6,8191),trace=s.stage(solution.best).visits;
    if(trace.length!==history.length||history.some((v,i)=>v!==trace[i]))throw Error('trace order');
    return history.length;
  });
  counts.lineStops=lineCount;
  await $('.reset').click();await step(200);await shot('line');
  await $('[data-floor=floor]').click();await $('.rv-end').click();
  assert.equal((await read()).time,'1005');
  assert.equal(await $('.ks-status span').textContent(),'Done 10 / 10');
  await $('.reset').click();
  await $('.enlarge').click();assert.equal(await page.locator('.kori-shop.expanded').count(),1);await page.keyboard.press('Escape');
  await $('.speed select').selectOption('4');await $('.toggle').click();
  await page.waitForSelector('.kori-shop[data-done=true]',{timeout:10000});
  for(const [mode,cost] of [[1,1134],[2,1071],[3,1083],[6,1005]]){
    await $('.ks-mode').selectOption(String(mode));
    await page.waitForSelector('.kori-shop[data-ready=true]');
    assert.equal(+(await read()).cost,cost);
  }
  counts.modes=4;
  const widths=[320,360,390,460,768,820,821,920,1080,1365,1680];
  for(const lang of ['en','zh']){
    await go('lang='+lang+'&ksCase=swv01&ksCue=search');
    await choose(3);
    for(const w of widths)await layout(lang+'-search',w);
    await go('lang='+lang+'&ksCase=yn4&ksCue=best&ksSeed=32771');
    await step(300);
    for(const w of widths){await layout(lang+'-floor',w);if(w===360)await shot(lang+'-phone')}
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  await go('ksCase=ft06&ksMode=3&ksSeed=16381');
  await page.waitForFunction(()=>+document.querySelector('.kori-shop').dataset.time>=1);
  await $('.toggle').click();
  await $('[data-floor=search]').click();await page.waitForFunction(()=>+document.querySelector('.kori-shop').dataset.eval>1);
  await $('.rv-end').click();
  await page.waitForSelector('.kori-shop[data-done=true]');
  if(await $('.logistics-picker option[value=kori-routes]').count()){
    const ready=await page.evaluate(async()=> (await fetch('./lab/kori-routes/index.js',{method:'HEAD'})).ok);
    if(ready){
      await $('.logistics-picker').selectOption('kori-routes');
      await page.waitForFunction(()=>location.hash==='#kori-routes'&&!location.search.includes('ks'));
      await page.waitForSelector('.logistics-picker');
      await page.locator('.logistics-picker').selectOption('kori-shop');
      await stage(15020);counts.roundTrip=true;
    }
  }
  console.log(JSON.stringify({errors,problems,counts}));
  assert.deepEqual(errors,[]);assert.deepEqual(problems,[]);
  await writeFile(new URL('./ui.json',import.meta.url),JSON.stringify({chrome:browser.version(),...counts,widths,
    scope:'Gallery integration in English and Chinese. orb03 all four modes, candidate input, complete ordered evaluation trace vs Wasm, replay, shop clock, route, calls and source. Layout on swv01 and yn4. ft06 autoplay.'},null,2)+'\n');
}finally{await browser.close()}
