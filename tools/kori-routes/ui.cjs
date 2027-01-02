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
    const box=page.locator('.bench.kori-routes'),at=s=>box.locator(s);
    const ready=async()=>page.waitForSelector('.kori-routes[data-ready=true]');
    async function visit(u){
      await page.goto(new URL('?'+u+'#kori-routes',base).href,{waitUntil:'domcontentloaded'});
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
      assert.equal(await at('.kr-canvas').getAttribute('data-line'),String(line));
    }
    async function end(cost,served){
      await click('.rv-end');await check(served===280?112:230);
      assert.equal(await box.getAttribute('data-done'),'true');
      assert.equal(await text('.kr-best'),String(cost));
      assert.equal(await text('.kr-pub b'),String(cost));
      assert.equal(await at('.kr-canvas').getAttribute('data-length'),String(cost));
      assert.equal(await at('.kr-canvas').getAttribute('data-feasible'),'true');
      assert.equal(await at('.kr-canvas').getAttribute('data-served'),String(served));
    }
    await visit('routeSeed=509&routeTask=cvrp&routeMode=3&routeCase=B-n45-k6');
    assert.equal(await at('.stage-head select').first().inputValue(),'kori-routes');
    assert.equal(await at('.kr-case option').count(),47);
    await check(204);
    assert.equal(await text('.kr-best'),'—');
    await click('.step');await check(211);
    await click('.step');await check(54);
    await click('.step');await check(62);
    await click('.step');await check(72);
    await click('.exec-button');
    assert((await text('.exec-list')).includes('savings'));
    await at('.exec-list li button').first().click();await check(204);
    await click('.kr-next');await check(222);
    assert.equal(await text('.kr-best'),'714');
    await shot('desktop');
    await click('.kr-deliver');await check(230);
    assert.equal(await at('.kr-canvas').getAttribute('data-served'),'1');
    await click('.step');
    assert.equal(await at('.kr-canvas').getAttribute('data-served'),'2');
    await shot('delivery');
    await end(678,44);
    assert.equal(await at('.kr-canvas').getAttribute('data-load'),'0');
    await click('.rv-prev');assert.equal(await box.getAttribute('data-done'),'false');
    await click('[data-version=raw]');
    assert((await at('.rv-raw pre').innerText()).includes('OutOfBudget'));
    assert((await at('.rv-raw a').getAttribute('href')).endsWith('cvrp.cpp#L230'));
    await click('[data-version=guide]');
    assert((await text('.rv-guide')).includes('Clarke'));
    await click('[data-version=trace]');
    await click('[data-method="-1"]');await ready();
    assert.equal(new URL(page.url()).searchParams.get('routeMode'),'-1');
    await end(682,44);
    await at('.kr-task').selectOption('tsp');await ready();await check(95);
    assert.equal(await at('.kr-case option').count(),27);
    await end(2608,280);
    await click('[data-method="1"]');await ready();await end(2579,280);
    await click('[data-method="3"]');await ready();
    await click('.kr-next');await check(106);await shot('tour');
    await end(2579,280);
    await click('.reset');await ready();await check(95);
    await click('.kr-deliver');await check(112);
    await click('.rv-prev');await check(111);
    await page.setViewportSize({width:375,height:980});
    await visit('lang=zh&routeTask=tsp&routeCase=a280&routeMode=3&routeSeed=509');
    await end(2579,280);await shot('mobile');
    await page.setViewportSize({width:320,height:980});
    await visit('routeTask=cvrp&routeCase=B-n45-k6&routeMode=3&routeSeed=509');
    await click('.kr-next');await shot('narrow');
    await at('.kr-seed').selectOption('2707');await ready();
    await at('.kr-case').selectOption('P-n101-k4');await ready();
    await click('.kr-next');await shot('dense');
    await at('.speed select').selectOption('4');
    await click('.kr-deliver');await click('.toggle');
    await page.waitForFunction(()=>+document.querySelector('.kr-canvas').dataset.served>=2);
    await click('.toggle');
    assert.equal(await box.getAttribute('data-done'),'false');
    assert.deepEqual(errors,[]);
  }finally{
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1});

