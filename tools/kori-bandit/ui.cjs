const assert=require('node:assert/strict');
const {join}=require('node:path');
const {chromium}=require('playwright');

(async()=>{
  const [base='http://127.0.0.1:4325/',dir]=process.argv.slice(2);
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--num-raster-threads=1','--renderer-process-limit=2']});
  try{
    const page=await browser.newPage({viewport:{width:1390,height:960},reducedMotion:'reduce'});
    page.setDefaultTimeout(9000);
    const errors=[];
    page.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,300))});
    page.on('pageerror',e=>{console.log(e.stack);errors.push(e.message)});
    const box=page.locator('.bench.kori-bandit'),at=s=>box.locator(s);
    const ready=async round=>page.waitForSelector('.kori-bandit[data-ready=true][data-round="'+round+'"]');
    async function visit(params){
      await page.goto(new URL('?'+params+'#kori-bandit',base).href,{waitUntil:'domcontentloaded'});
      await ready(1);
    }
    async function shot(name){
      if(dir)await box.screenshot({path:join(dir,name+'.png')});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log(name,await at('.rv-count').innerText(),await at('.watch').innerText());
    }
    const line=async()=>at('.listing .on').getAttribute('data-number');
    const next=async()=>at('.step').click();
    await visit('banditSeed=9600&banditProblem=0');
    assert.equal(await at('.online-picker').inputValue(),'kori-bandit');
    assert.equal(await line(),'46');
    await next();
    assert.equal(await line(),'28');
    await at('.kb-machine').first().click();
    assert.equal(await line(),'56');
    assert((await at('.kb-machine output').first().textContent()).startsWith('β 0.'));
    assert.equal(await at('.kb-machine output').last().textContent(),'β —');
    await at('.exec-button').click();
    assert(await at('.exec-list').innerText().then(x=>x.includes('Policy::choose')&&x.includes('gamma_distribution')));
    await at('.exec-list li').first().locator('button').click();
    assert.equal(await line(),'46');
    await at('[data-stop="1"]').click();await ready(4001);
    await at('[data-stop="1"]').click();await ready(8001);
    assert.deepEqual(await at('.kb-machine strong').allTextContents(),['50%','30%']);
    await at('.kb-card').first().click();
    assert((await at('.kb-model svg').first().boundingBox()).width>100);
    assert.equal(await at('.kb-scaler').count(),0);
    await shot('desktop');
    await at('[data-stop="2"]').click();
    await page.waitForSelector('.listing .on[data-number="41"]');
    await shot('retest');
    await at('.kb-open').click();
    assert.equal(await at('.kb-archive table:first-of-type tbody tr').count(),8);
    await shot('archive');
    await at('.kb-close').click();
    await at('[data-method="1"]').click();
    await at('[data-stop="3"]').click();
    await page.waitForSelector('.listing .on[data-number="100"]');
    await shot('reset');
    await at('[data-method="2"]').click();await at('[data-method="3"]').click();
    await at('.rv-end').click();await ready(20000);
    assert.equal(await box.getAttribute('data-done'),'true');
    assert.equal(await at('.listing [data-number="86"]').isVisible(),true);
    await at('.rv-prev').click();await ready(19999);
    await at('[data-version=raw]').click();await at('.rv-raw select').selectOption('policies');
    assert((await at('.rv-raw pre').innerText()).includes('gamma_distribution'));
    await shot('raw');
    await at('[data-version=guide]').click();
    assert((await at('.rv-guide').innerText()).includes('Thompson'));
    await at('[data-version=trace]').click();
    await at('.kb-problem').selectOption('5');await ready(1);
    await at('.kb-seed').selectOption('9727');await ready(1);
    assert.equal(await at('.kb-machine').count(),6);
    await at('.rv-end').click();await ready(20000);
    await shot('six');
    const final=await at('.kb-card output').allTextContents();
    assert.deepEqual(final,['216.531','174.248','269.564','368.950']);
    await at('.reset').click();await ready(1);
    await at('.rv-end').click();await ready(20000);
    assert.deepEqual(await at('.kb-card output').allTextContents(),final);
    await page.setViewportSize({width:375,height:980});
    await visit('lang=zh&banditProblem=5&banditPolicy=S160&banditSeed=9727');
    await at('.rv-end').click();await ready(20000);
    assert.deepEqual(await at('.kb-card output').allTextContents(),final);
    await shot('mobile');
    await page.setViewportSize({width:320,height:980});
    await visit('banditProblem=4');
    await at('.rv-end').click();await ready(20000);
    await shot('narrow');
    await at('.speed select').selectOption('4');
    await at('.toggle').click();await ready(1);
    await page.waitForFunction(()=>+document.querySelector('.bench.kori-bandit').dataset.round>=2);
    await at('.toggle').click();
    assert.equal(await box.getAttribute('data-done'),'false');
    assert.deepEqual(errors,[]);
  }finally{
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1});
