// Run the public page once per task. Use a loopback URL with the site already served.
// Optional --sweep URL runs the measurement module served from the repository root.
import {createRequire} from 'node:module';
import {appendFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const base=process.argv[2]||'http://127.0.0.1:8000/docs/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--disable-component-update','--no-first-run',
  '--disable-sync','--use-angle=swiftshader','--enable-unsafe-swiftshader',
  '--renderer-process-limit=1','--num-raster-threads=1'
]});
async function check(){
  console.log('Chrome',browser.version());
  const p=await browser.newPage({viewport:{width:1366,height:840},reducedMotion:'reduce'});
  p.setDefaultTimeout(20000);
  const failures=[];
  p.on('pageerror',e=>failures.push(e.message));
  if(process.argv.includes('--sweep')){
    const output=process.argv[process.argv.indexOf('--sweep')+1];
    writeFileSync(output,'');
    await p.exposeFunction('record',row=>appendFileSync(output,JSON.stringify(row)+'\n'));
    const url=new URL('../tools/gaofive/benchmark.mjs',base).href;
    await p.goto(url);
    await p.evaluate(async url=>(await import(url)).sweep({write:record}),url);
    return;
  }
  const ready=()=>p.waitForSelector('.gaofive .exec-bar[data-cycle="0"]');
  const token=()=>p.locator('.exec-bar').evaluate(e=>JSON.stringify(e.dataset));
  const go=async()=>{
    const old=await token();
    await p.click('.step');
    await p.waitForFunction(s=>JSON.stringify(document.querySelector('.exec-bar').dataset)!==s,old);
  };
  for(const id of ['jepa4868','jepa-fivecpu']){
    const tang=id==='jepa4868';
    for(const [i,task] of ['jepa','tracking','cube','marker','airpods'].entries()){
      const zh=i%2===1,layout=tang&&task==='jepa'?16:!tang&&task==='airpods'?50:1;
      const width=[1366,390,320,834,390][i];
      await p.setViewportSize({width,height:844});
      await p.goto(base+'?task='+task+'&layout='+layout+'&lang='+(zh?'zh':'en')+'&calls=1#'+id,{waitUntil:'domcontentloaded'});
      await ready();
      assert.equal(await p.locator('.table-source').inputValue(),id);
      assert.equal(await p.locator('.table-task').inputValue(),task);
      assert.equal(await p.locator('.table-layout').inputValue(),String(layout));
      assert.equal(await p.locator('.table-layout option').count(),100);
      await go();
      const path=await p.locator('.exec-path').getAttribute('title');
      assert.ok(path.includes(tang?'rgb_probe':'camera'),path);
      await p.click('.five-camera');
      assert.equal(await p.locator('.five-camera').getAttribute('aria-expanded'),'true');
      await p.keyboard.press('Escape');
      await go();
      await p.click('[data-version=guide]');
      await p.waitForSelector('.guide-text');
      if(!i){
        await p.click('[data-version=raw]');
        await p.waitForSelector('.compact button');
        const source=await p.locator('.compact').evaluate(e=>e.firstChild.textContent);
        assert.equal(createHash('sha256').update(source).digest('hex'),tang?
          '30a532c19f684ade7fa4c35daf10e6611bf509d29b1ed4a11a038cab75569aee':
          '96839327792851d4e457a3b5ea1794e51f61de9f4692d459daf263ef77f8f49f');
      }
      await p.click('[data-version=trace]');
      if(task==='tracking'){
        await p.click('.toggle');
        await p.waitForFunction(()=>+document.querySelector('.exec-bar').dataset.cycle>=4);
        await p.click('.toggle');
        await p.waitForTimeout(140);
        const old=await token();
        await p.waitForTimeout(280);assert.equal(await token(),old);
        await go();
      }
      await p.click('.pool-finish');
      await p.waitForFunction(()=>/Finished|已结束/.test(document.querySelector('.runstate').textContent));
      const score=(await p.locator('.measure').innerText()).split('\n').at(-1);
      if(layout===16)assert.equal(score,'No');
      if(layout===50)assert.equal(score,'Fail');
      if(tang)await p.waitForSelector('.five-plot');
      const clipped=await p.evaluate(()=>[...document.querySelectorAll('.stage-head,.five-caption,.measure')].some(el=>el.scrollWidth>el.clientWidth+2));
      assert.equal(clipped,false,id+' '+task);
      await p.click('.reset');await ready();
      assert.equal(await p.locator('.five-camera').isVisible(),false);
      console.log(id,task,layout,width,score);
    }
    await p.selectOption('.table-layout','100');await ready();
    assert.equal(await p.locator('.table-layout').inputValue(),'100');
    await p.selectOption('.table-task','cube');await ready();
    assert.equal(await p.locator('.table-task').inputValue(),'cube');
  }
  assert.deepEqual(failures,[]);
}
try{await check()}finally{await browser.close()}
