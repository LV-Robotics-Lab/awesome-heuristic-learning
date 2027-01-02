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
    const box=page.locator('.bench.kori-blocks'),at=s=>box.locator(s);
    const ready=async()=>page.waitForSelector('.kori-blocks[data-ready=true]');
    async function visit(u){
      await page.goto(new URL('?'+u+'#kori-blocks',base).href,{waitUntil:'domcontentloaded'});
      await ready();
    }
    async function shot(name){
      if(dir)await box.screenshot({path:join(dir,name+'.png')});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log(name,await at('.rv-count').innerText(),await at('.watch').innerText());
    }
    const text=s=>at(s).textContent();
    const click=s=>at(s).click();
    async function check(line){
      assert.equal(await at('.listing .on').getAttribute('data-number'),String(line));
      assert.equal(await at('.kt-canvas').getAttribute('data-line'),String(line));
    }
    const method=k=>click('[data-method="'+k+'"]');
    const canvas=at('.kt-canvas');
    await visit('towerCase=22&towerMethod=order');
    assert.equal(await at('.stage-head select').first().inputValue(),'kori-blocks');
    assert.equal(await at('.kt-case option').count(),88);
    await check(126);
    await shot('start');
    await click('.step');await check(127);
    await click('.step');await check(31);
    await click('.exec-button');assert((await text('.exec-list')).includes('extra'));
    await at('.exec-list li button').first().click();await check(126);
    await click('.kt-jump');await check(91);
    assert.equal(await canvas.getAttribute('data-held'),'C');
    await shot('pickup');
    await click('.step');await check(92);
    assert.equal(await canvas.getAttribute('data-built'),'1');
    await click('.step');await check(93);
    await click('.rv-end');await check(93);
    assert.equal(await canvas.getAttribute('data-built'),'11');
    await shot('tower');
    await click('.rv-prev');await check(92);
    await click('[data-version=guide]');
    assert((await text('.rv-guide')).includes('temporary'));
    await click('[data-version=raw]');
    assert((await text('.rv-raw pre')).includes('def search'));
    assert((await at('.rv-raw a').getAttribute('href')).endsWith('tower.py#L92'));
    await click('[data-version=trace]');
    await method('lock');await click('.rv-end');await check(79);
    assert((await text('.watch')).includes('H / K'));await shot('locked');
    for(const k of ['gn1','gn4','directed','anchored']){
      await method(k);await click('.rv-end');await check(93);
      assert.equal(await canvas.getAttribute('data-built'),'11');
    }
    await at('.kt-case').selectOption('59');await ready();
    await click('.rv-end');await check(64);
    assert.equal(await at('[data-method=anchored]').getAttribute('data-work'),'2500');
    await shot('budget');
    await method('order');await click('.rv-end');await check(93);
    assert.equal(await canvas.getAttribute('data-built'),'29');
    assert.equal(await at('[data-method=order]').getAttribute('data-work'),'44');
    await click('.reset');await check(126);
    await page.setViewportSize({width:375,height:1060});
    await visit('lang=zh&towerCase=22&towerMethod=directed');
    await click('.kt-jump');await click('.step');await shot('mobile');
    await page.setViewportSize({width:320,height:1060});
    await visit('towerCase=101&towerMethod=gn4');
    await click('.rv-end');await shot('large');
    assert.equal(await canvas.getAttribute('data-built'),'50');
    await at('.kt-case').selectOption('22');await ready();
    await shot('narrow');
    await at('.speed select').selectOption('4');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await method('order');await click('.kt-jump');
    await page.waitForFunction(()=>+document.querySelector('.kt-canvas').dataset.built>=2);
    await click('.toggle');
    assert.equal(await box.getAttribute('data-done'),'false');
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
