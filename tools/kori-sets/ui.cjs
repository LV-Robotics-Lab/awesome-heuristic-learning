const assert=require('node:assert/strict');
const {join}=require('node:path');
const {chromium}=require('playwright');

(async()=>{
  const [base='http://127.0.0.1:4325/',dir]=process.argv.slice(2);
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1','--renderer-process-limit=2']});
  try{
    const page=await browser.newPage({viewport:{width:1390,height:960},reducedMotion:'reduce'});
    page.setDefaultTimeout(10500);
    const errors=[];
    page.on('pageerror',e=>{console.log(e.stack);errors.push(e.message)});
    const box=page.locator('.bench.kori-sets'),at=s=>box.locator(s);
    const ready=async()=>page.waitForSelector('.kori-sets[data-ready=true]');
    async function visit(u){
      await page.goto(new URL('?'+u+'#kori-sets',base).href,{waitUntil:'domcontentloaded'});
      await ready();
    }
    const checkWidth=async()=>assert.deepEqual(await box.evaluate(el=>{
      const checks=[...el.querySelectorAll('.stage-head,.rv-main,.kset-wrap,.kset-methods output,.kset-methods small')];
      return checks.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.clientWidth,e.scrollWidth,e.textContent]);
    }),[]);
    async function shot(name){
      if(dir)await box.screenshot({path:join(dir,name+'.png')});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log(name,await at('.rv-count').innerText(),await at('.watch').innerText());await checkWidth();
    }
    const text=s=>at(s).textContent();
    const click=s=>at(s).click();
    const method=async k=>{await click('[data-method="'+k+'"]');await ready()};
    const canvas=at('.kset-canvas');
    const value=k=>canvas.getAttribute('data-'+k);
    async function check(n){
      const file=(await at('.kset-task').inputValue())+'.cpp',line=String(n);
      assert.equal(await at('.listing .on').getAttribute('data-number'),line);
      assert.equal(await at('.listing .on').getAttribute('data-source'),file);
      assert.equal(await value('line'),line);
    }
    await visit('setTask=cover&setCase=scp42&setSeed=431&setMode=5');
    assert.equal(await at('.stage-head select').first().inputValue(),'kori-sets');
    assert.equal(await at('.kset-case option').count(),22);
    await check(86);await shot('ready');
    await click('.step');await check(45);await click('.step');await check(58);
    const focus=await value('focus');
    assert.equal(await value('state'),'0');await click('.step');await check(20);
    assert.equal(await value('state'),'1');assert.equal(await value('focus'),focus);
    assert(+await value('lit')>0);await shot('lit');
    await click('.exec-button');assert((await text('.exec-list')).includes('repair'));
    await at('.exec-list li button').first().click();await check(86);
    await click('.kset-jump');await check(96);assert.equal(await value('lit'),'200');
    await click('.kset-jump');await check(69);
    await click('.kset-jump');await check(50);
    await click('[data-version=guide]');assert((await text('.rv-guide')).includes('twice'));
    await click('[data-version=raw]');assert((await text('.rv-raw pre')).includes('void repair'));
    assert((await at('.rv-raw a').getAttribute('href')).endsWith('cover.cpp#L50'));
    await at('.rv-raw select').selectOption('cut.cpp');
    assert(await at('.kset-raw[data-file="cut.cpp"]').isVisible());
    await click('[data-version=trace]');
    await click('.rv-end');await check(98);await shot('solution');
    assert.equal(await value('lit'),'200');
    const current=+await value('focus');
    await click(current?'.kset-prev':'.kset-next');
    assert.notEqual(+await value('focus'),current);
    await click('.rv-prev');assert.notEqual(await value('line'),'98');
    await method(2);await click('.rv-end');await check(98);
    await at('.kset-task').selectOption('cut');await ready();await check(108);
    assert.equal(await at('.kset-case option').count(),15);
    await click('.kset-jump');await check(93);await shot('fuse');
    await click('.rv-end');await check(145);
    await method(1);await click('.step');await click('.step');await check(55);
    const prior=await value('state');await click('.step');await check(46);
    assert.notEqual(await value('state'),prior);await shot('flip');
    await click('.reset');await check(108);
    await page.setViewportSize({width:375,height:1060});
    await visit('lang=zh&setTask=cover&setCase=scpnrh2&setSeed=677&setMode=2');
    await click('.kset-jump');await shot('mobile');
    await page.setViewportSize({width:320,height:1060});
    await visit('setTask=cut&setCase=G64&setSeed=811&setMode=4');
    await click('.rv-end');await shot('dense');
    await at('.kset-case').selectOption('G22');await ready();
    await click('.kset-jump');await shot('narrow');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await at('.speed select').selectOption('4');
    await method(3);
    await page.waitForFunction(()=>+document.querySelector('.kori-sets').dataset.cursor>1);
    await click('.toggle');
    assert.equal(await box.getAttribute('data-done'),'false');
    if(process.argv.includes('--all')){
      await page.emulateMedia({reducedMotion:'reduce'});
      let frames=0;
      for(const task of ['cover','cut']){
        await visit('setTask='+task);
        const ids=await at('.kset-case').evaluate(el=>[...el.options].map(x=>x.value));
        for(const [j,id] of ids.entries()){
          await page.setViewportSize({width:[320,846,520,1360,396,375,850,1060][j%8],height:980});
          await at('.kset-case').selectOption(id);await ready();
          for(const k of task==='cover'?[0,1,2,5]:[1,2,3,4]){
            await method(k);await check(task==='cover'?86:108);
            if(await at('.kset-jump').isEnabled())await click('.kset-jump');
            await click('.rv-end');await check(task==='cover'?98:145);
            assert.equal(await value('score'),await at('[data-method="'+k+'"]').getAttribute('data-count'));
            await checkWidth();frames++;
          }
          console.log('Done',id,frames);
        }
      }
      assert.equal(frames,148);
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
