import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const base=process.argv[2]||'http://127.0.0.1:8000/docs/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--disable-component-update','--no-first-run','--disable-sync',
  '--use-angle=swiftshader','--enable-unsafe-swiftshader','--renderer-process-limit=1','--num-raster-threads=1'
]});
try{
  const p=await browser.newPage({reducedMotion:'reduce'}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(22000);
  const wait=()=>p.waitForSelector('.myjepa .exec-bar[data-cycle="0"]');
  const token=()=>p.locator('.exec-bar').evaluate(e=>JSON.stringify(e.dataset));
  const step=async()=>{
    const key=await token();
    await p.click('.step');
    await p.waitForFunction(v=>JSON.stringify(document.querySelector('.exec-bar').dataset)!==v,key);
  };
  const finish=async()=>{
    await p.click('.pool-finish');
    await p.waitForFunction(()=>/Finished|已结束/.test(document.querySelector('.runstate').textContent));
  };
  for(const [i,task] of ['push','jepa','cube','marker','buds'].entries()){
    const width=[1366,390,320,834,390][i],lang=i%2?'zh':'en';
    await p.setViewportSize({width,height:844});
    await p.goto(base+'?lang='+lang+'&task='+task+'&layout=1&calls=1#myjepa',{waitUntil:'domcontentloaded'});
    await wait();
    assert.equal(await p.locator('.table-source').inputValue(),'myjepa');
    assert.equal(await p.locator('.table-task').inputValue(),task);
    assert.equal(await p.locator('.table-layout').inputValue(),'1');
    await step();
    assert.match(await p.locator('.exec-path').getAttribute('title'),/trial › play › top/);
    await p.click('[data-version=guide]');await p.waitForSelector('.guide-text');
    if(!i){
      await p.click('[data-version=raw]');await p.waitForSelector('.compact button');
      const text=await p.locator('.compact').evaluate(e=>e.firstChild.textContent);
      assert.equal(createHash('sha256').update(text).digest('hex'),'e2f128a720fc85d0e6719d0d0ec71f152efdc6dbaad2a094aa4a1419ca9caeab');
    }
    await p.click('[data-version=trace]');await step();
    if(!i){
      await p.click('.toggle');
      await p.waitForSelector('.mj-votes:not([hidden])');
      await p.click('.toggle');await p.waitForTimeout(175);
      const current=await token();await p.waitForTimeout(330);assert.equal(await token(),current);
      assert.match(await p.locator('.mj-votes').textContent(),/J · 0\/68/);
      await p.click('.mj-photo');assert.equal(await p.locator('.mj-photo').getAttribute('aria-expanded'),'true');
      await p.keyboard.press('Escape');await step();
    }
    await finish();
    assert.match(await p.locator('.measure').innerText(),/Pass|通过/);
    const clipped=await p.evaluate(()=>[...document.querySelectorAll('.stage-head,.mj-label,.mj-number,.mj-votes,.measure')]
      .filter(e=>e.scrollWidth>e.clientWidth+2).map(x=>[x.className,x.scrollWidth,x.clientWidth]));
    assert.deepEqual(clipped,[]);
    let edge='none';
    if(task!=='cube'){
      await p.click('.mj-jump');await wait();
      edge=await p.locator('.table-layout').inputValue();await finish();
      assert.match(await p.locator('.measure').innerText(),/Fail|未通过/);
      assert.ok((await p.locator('.mj-event').innerText()).length);
    }
    await p.click('.reset');await wait();
    assert.equal(await p.locator('.mj-photo').isVisible(),false);
    if(task==='cube'){
      await p.fill('input.table-layout','5000');await p.press('input.table-layout','Enter');await wait();
      assert.equal(await p.locator('.table-layout').inputValue(),'5000');
      await finish();
      assert.match(await p.locator('.measure').innerText(),/Pass|通过/);
      await p.locator('.mj-neighbor').last().click();await wait();
      assert.equal(await p.locator('.table-layout').inputValue(),'1');
      await p.selectOption('select.table-task','push');await wait();
      assert.equal(await p.locator('.table-task').inputValue(),'push');
    }
    console.log(task,width,lang,'ok',edge);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
