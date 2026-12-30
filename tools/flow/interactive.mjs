// Exercise both live comparisons, dwell selection, deep links and layouts.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4214/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,headless:true});
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  const failures=[];
  page.on('pageerror',err=>failures.push(String(err)));
  page.on('response',r=>{
    if(r.status()>=400&&r.url().includes('/lab/flow/'))failures.push(r.url());
  });
  const q=s=>page.locator('.mx '+s);
  const ready=async name=>{
    await page.waitForFunction(n=>{
      const demo=document.querySelector('.mx');
      return demo?.dataset.fluid===n&&demo.querySelector('.toggle:enabled');
    },name);
    await page.evaluate(()=>document.fonts.ready);
  };
  const select=async name=>{
    await q('.mx-kind').selectOption(name);
    await ready(name);
    const query=new URL(page.url()).searchParams;
    assert.equal(query.get('fluid'),name==='mixing'?null:name);
    assert.ok(!query.has('compare'));
  };
  const fit=async (width,height=850)=>{
    await page.setViewportSize({width,height});
    const bad=await page.locator('.bench.mx').evaluate(b=>{
      const errors=[];
      if(document.documentElement.scrollWidth>innerWidth+1)errors.push('document');
      for(const e of b.querySelectorAll('.stage-head,.editor-head,.stage,.mx-stage,.mx-body,.mx-read,.mx-key,.mx-head,.mx-results,.mx-pair,.tools,.measure')){
        if(e.clientWidth&&e.scrollWidth>e.clientWidth+1)errors.push(e.className);
      }
      const box=s=>b.querySelector(s).getBoundingClientRect();
      const a=box('canvas'),k=box('.mx-key,.mx-legend'),r=box('.mx-results');
      if(a.bottom>k.top+.5||k.bottom>r.top+.5||r.bottom>box('.measure').top+.5)errors.push('overlap');
      if(Math.min(a.width,a.height)<112)errors.push('surface');
      return errors;
    });
    assert.deepEqual(bad,[],width+'×'+height);
  };
  for(const lang of ['en','zh']){
    await page.goto(new URL('?lang='+lang+'&compare=6#flow',base).href,{waitUntil:'domcontentloaded'});
    await ready('mixing');
    assert.equal(await q('.mx-head option').count(),100);
    assert.equal(await q('.mx-head select').inputValue(),'6');
    await fit(320);
    if(lang==='en'){
      await q('.mx-end').click();
      await page.waitForFunction(()=>document.querySelector('.mx .runstate').textContent==='Finished',null,{timeout:85000});
      assert.deepEqual(await q('.mx-total b').allTextContents(),['−7.425','−7.897']);
      assert.deepEqual(await q('.mx-error b').allTextContents(),['0.0020','0.0016']);
    }
    await q('.enlarge').click();
    for(const name of ['sloshing','vortex']){
      const slosh=name==='sloshing';
      await select(name);
      assert.ok(await page.locator('.mx.expanded').count());
      await fit(375,810);
      await page.keyboard.press('Escape');
      await page.locator('.mx.expanded').waitFor({state:'detached'});
      for(const [w,h] of [[320,600],[375,760],[600,780],[820,780],[821,710],[1140,704],[1440,900]])await fit(w,h);
      await q('[data-mode="paper"]').click();
      assert.equal(await q('.mx-paper a').first().getAttribute('href'),'https://arxiv.org/html/2607.11565v1#alg'+(slosh?11:12));
      await q('[data-mode="guide"]').click();
      assert.equal(await q('.mx-guide p').count(),slosh?11:7);
      for(let n=1;n<=(slosh?11:7);n++){
        await q('.step').click();
        await page.waitForFunction(i=>parseInt(document.querySelector('.mx-read b').textContent.replace(/\D/g,''))===i,n);
      }
      assert.equal(await q('.measure b').textContent(),slosh?'1 / 200':'1 / 800');
      if(slosh)assert.equal(await q('.mx-read output').textContent(),'done = False');
      else assert.equal(await q('.mx-knot.hot').count(),2);
      await q('.mx-end').click();
      await page.waitForFunction(()=>document.querySelector('.mx .toggle:enabled')&&document.querySelector('.mx .step').disabled&&!document.querySelector('.mx.playing'));
      assert.deepEqual(await q('.mx-total b').allTextContents(),slosh?['−0.419','−0.349']:['62.421','0.006']);
      assert.equal(await q('.measure b').textContent(),slosh?'11 / 200':'800 / 800');
      assert.equal(await page.locator('.mx-limit').count(),slosh?1:0);
      if(!slosh){
        assert.deepEqual(await q('.mx-knot.hot').allTextContents(),['-0.6144','-0.5729']);
        await q('.statement').nth(4).click();
        assert.equal(await q('.mx-read output').textContent(),'phase = −0.5729');
      }else assert.deepEqual(await q('.mx-error b').allTextContents(),['2.0152','1.0540']);
      await page.locator('.check-toggle').click();
      assert.match(await page.locator('#check-title').textContent(),slosh?/11/:/12/);
      await page.locator('.check-toggle').click();
      await q('.toggle').click();
      await page.waitForFunction(()=>!!document.querySelector('.mx.playing .toggle:enabled'));
      await q('.reset').click();
      await ready(name);
      assert.equal(await q('.mx-total b').first().textContent(),'0.000');
      await page.reload({waitUntil:'domcontentloaded'});
      await ready(name);
      await q('.enlarge').click();
    }
    await select('mixing');
    await page.keyboard.press('Escape');
    assert.equal(await q('.mx-head select').inputValue(),'100');
    await q('.mx-head select').selectOption('25');
    assert.equal(new URL(page.url()).searchParams.get('compare'),'25');
    await select('sloshing');
    await page.locator('.lab-tabs a[href$="#tanks"]').first().click();
    await page.locator('.mx').waitFor({state:'detached'});
    assert.equal(new URL(page.url()).searchParams.get('fluid'),null);
    console.log(lang,'passed');
  }
  assert.deepEqual(failures,[]);
}finally{
  await browser.close();
}
