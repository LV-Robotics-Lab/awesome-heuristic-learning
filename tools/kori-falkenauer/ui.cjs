const assert=require('node:assert/strict');
const {join}=require('node:path');
const {chromium}=require('playwright');

(async()=>{
  const [base='http://127.0.0.1:4325/',dir]=process.argv.slice(2);
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1','--renderer-process-limit=2']});
  try{
    const page=await browser.newPage({viewport:{width:1390,height:960},reducedMotion:'reduce'});
    page.setDefaultTimeout(8500);
    const errors=[];
    page.on('pageerror',e=>{console.log(e.stack);errors.push(e.message)});
    page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,300))});
    const box=page.locator('.bench.kori-falkenauer'),at=s=>box.locator(s);
    const ready=async()=>page.waitForSelector('.kori-falkenauer[data-ready=true]');
    async function visit(u){
      await page.goto(new URL('?'+u+'#kori-falkenauer',base).href,{waitUntil:'domcontentloaded'});
      await ready();
    }
    async function shot(name){
      if(dir)await box.screenshot({path:join(dir,name+'.png')});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log(name,await at('.rv-count').innerText(),await at('.watch').innerText());
    }
    const text=s=>at(s).textContent();
    const click=s=>at(s).click();
    const method=k=>click('[data-method="'+k+'"]');
    const canvas=at('.kf-canvas');
    const value=k=>canvas.getAttribute('data-'+k);
    async function check(n){
      const file=n>100?'repair.hpp':'pack.cpp',line=String(n%100);
      assert.equal(await at('.listing .on').getAttribute('data-number'),line);
      assert.equal(await at('.listing .on').getAttribute('data-source'),file);
      assert.equal(await value('line'),line);
      assert.equal(await value('file'),file);
    }
    await visit('binCase=u120_07&binMethod=repair');
    assert.equal(await at('.stage-head select').first().inputValue(),'kori-falkenauer');
    assert.equal(await at('.kf-case option').count(),128);
    await check(61);await shot('ready');
    await click('.step');await check(17);
    await click('.step');await check(22);
    assert.equal(await value('count'),'1');assert.equal(await value('waiting'),'119');
    await click('.kf-jump');await check(154);await shot('reopen');
    const before=+await value('count');
    await click('.step');await check(158);await shot('pool');
    assert(+await value('count')<before&&+await value('waiting')>0);
    await click('.step');await check(33);
    await click('.step');await check(44);
    await click('.step');await check(46);await shot('reload');
    await click('.exec-button');
    assert((await text('.exec-list')).includes('mix'));
    await at('.exec-list li button').first().click();await check(61);
    await click('.kf-jump');
    await click('[data-version=guide]');
    assert((await text('.rv-guide')).includes('free space'));
    await click('[data-version=raw]');
    assert((await text('.rv-raw pre')).includes('Sol mix'));
    assert((await at('.rv-raw a').getAttribute('href')).endsWith('repair.hpp#L54'));
    await at('.rv-raw select').selectOption('pack.cpp');
    assert(await at('.kf-raw[data-file="pack.cpp"]').isVisible());
    await click('[data-version=trace]');
    await click('.rv-end');await check(87);await shot('solution');
    assert.equal(await value('count'),'49');
    assert.equal(await value('waiting'),'0');
    const current=+await value('box');
    await click(current?'.kf-prev':'.kf-next');
    assert.notEqual(+await value('box'),current);
    await click('.rv-prev');await check(80);
    await method('bfd');await click('.rv-end');await check(62);
    assert.equal(await value('count'),'50');
    await method('pairs');await click('.rv-end');await check(87);
    assert.equal(await value('waiting'),'0');
    await method('repair');await at('.kf-case').selectOption('t60_07');await ready();
    await click('.kf-jump');await check(134);
    await click('.step');await check(138);await shot('triple');
    assert.equal(await value('free'),'0');
    await click('.kf-jump');await check(140);await shot('backtrack');
    await click('.rv-end');await check(87);
    assert.equal(await value('count'),'20');
    await click('.reset');await check(61);
    await page.setViewportSize({width:375,height:1060});
    await visit('lang=zh&binCase=t60_07&binMethod=repair');
    await click('.kf-jump');await click('.step');await shot('mobile');
    await page.setViewportSize({width:320,height:1060});
    await visit('binCase=u1000_12&binMethod=repair');
    await click('.rv-end');await shot('dense');
    assert.equal(await value('waiting'),'0');
    await at('.kf-case').selectOption('u120_07');await ready();
    await click('.kf-jump');await shot('narrow');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await at('.speed select').selectOption('4');
    await method('repair');
    await page.waitForFunction(()=>+document.querySelector('.kf-canvas').dataset.count>1);
    await click('.toggle');
    assert.equal(await box.getAttribute('data-done'),'false');
    if(process.argv.includes('--all')){
      await page.emulateMedia({reducedMotion:'reduce'});
      await visit('binCase=u120_07&binMethod=repair');
      const ids=await at('.kf-case').evaluate(el=>[...el.options].map(x=>x.value));
      let frames=0;
      for(const [j,id] of ids.entries()){
        if(j%16===0)await page.setViewportSize({width:[321,846,520,1360,396,375,850,1060][j/16],height:980});
        await at('.kf-case').selectOption(id);await ready();
        for(const k of ['bfd','pairs','repair']) {
          await method(k);await check(61);
          if(await at('.kf-jump').isEnabled())await click('.kf-jump');
          await click('.rv-end');await check(k==='bfd'?62:87);
          assert.equal(await value('waiting'),'0');
          assert.equal(await value('count'),await at('[data-method="'+k+'"]').getAttribute('data-count'));
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,id);
          frames+=1;
        }
        if(j%16===15)console.log('Done',id,frames);
      }
      assert.equal(frames,384);
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
