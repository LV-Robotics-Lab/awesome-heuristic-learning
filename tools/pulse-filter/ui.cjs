const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.BASE||'http://localhost:4322/';
const results=require('./verified.json').scores;
(async()=>{
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome'});
  const errors=[];
  try{
    for(const [width,zh] of [[1440,false],[375,true]]){
      const p=await browser.newPage({viewport:{width,height:930},reducedMotion:'reduce'});
      p.on('pageerror',e=>errors.push(e.message));
      const q=s=>p.locator('.pulse-filter '+s),click=s=>q(s).click();
      const finish=async()=>{await click('.rv-end');await p.waitForSelector('.pulse-filter[data-done=true]')};
      const values=()=>q('.pf-numbers output').allTextContents();
      await p.goto(base+(zh?'?lang=zh':'')+'#pulse-filter',{waitUntil:'domcontentloaded'});
      await p.waitForSelector('.rv-row.on[data-pos="15"]');
      await click('.step');await p.waitForSelector('.rv-row.on[data-pos="16"]');
      await click('.pf-first');
      await p.waitForSelector('.rv-row.on[data-pos="37"]');
      assert.equal(await q('.pf-legend output').innerText(),'+40 ms');
      assert.deepEqual(await values(),['1','0','0','1']);
      await click('.rv-prev');
      assert.equal((await values())[0],'0');
      await click('.step');
      assert.equal((await values())[0],'1');
      await click('[data-version="raw"]');
      assert.match(await q('.rv-raw pre').textContent(),/background = median/);
      await click('[data-version="guide"]');await click('[data-version="trace"]');
      await finish();
      assert.equal((await values())[0],String(results['sensor/policy.py#check'].example.hits.length));
      await q('.pf-model').selectOption('baseline');
      await q('.pf-split').selectOption('shift');
      await finish();
      assert.equal((await q('.pf-record option').count()),60);
      await q('.pf-task').selectOption('clean');
      assert.equal(await q('.pf-record option').count(),24);
      assert.equal(await q('.pf-model option').count(),3);
      await click('.pf-first');
      await p.waitForFunction(()=>document.querySelector('.pf-legend output').textContent==='26 / 460');
      assert.deepEqual(await values(),['175','296.876','1.324','6.112']);
      await finish();
      assert.deepEqual(await values(),['189','180.734','0.895','3.715']);
      await q('.pf-split').selectOption('dev');
      assert.equal(await q('.pf-record option').count(),8);
      assert.equal(await q('.pf-model option').count(),9);
      await q('.pf-model').selectOption('W');await q('.pf-record').selectOption('4');
      await p.reload({waitUntil:'domcontentloaded'});await p.waitForSelector('.pf-first:enabled');
      assert.equal(await q('.pf-record').inputValue(),'4');
      assert.equal(await q('.pf-model').inputValue(),'W');
      await q('.pf-byline').check();await finish();
      const rect=await q('.pf-meter canvas').boundingBox();
      assert(rect.width>310&&rect.height>168);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      console.log({width,zh,rect});
      await p.close();
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
