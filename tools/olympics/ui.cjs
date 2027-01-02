// Run with the gallery served at HP_BASE. Deliberately disallow third-party requests.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.HP_BASE||'http://127.0.0.1:4325/';
(async()=>{
 const b=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
   args:['--renderer-process-limit=1','--num-raster-threads=1','--enable-unsafe-swiftshader']});
 try{
  for(const zh of [false,true]){
   const p=await b.newPage({viewport:zh?{width:393,height:852}:{width:1460,height:930},reducedMotion:'reduce'});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   await p.route(/https:\/\/.*/,r=>r.abort());
   await p.goto(base+(zh?'?lang=zh':'')+'#olympics');
   const $=s=>p.locator('.bench.olympics '+s);
   const row=n=>$('.rv-row.on[data-number="'+n+'"]').waitFor({state:'attached',timeout:35000});
   const end=async()=>{
    await $('.rv-end').click();
    await p.waitForSelector('.bench.olympics[data-done="true"]',{timeout:30000});
    await row(384);
    return await $('.olym-runner output').allTextContents();
   };
   await row(94);
   await $('.step').click();await row(27);
   await $('.step').click();await row(28);
   await $('.exec-button').click();
   const calls=await $('#exec-calls').innerText();
   assert.match(calls,/zip/);assert.match(calls,/max/);assert.match(calls,/act/);
   await $('.exec-button').click();
   await $('.olym-gait').click();
   const values=await $('.olym-panel pre').textContent();
   assert.match(values,/vgoal/);assert.equal(values.split('\n').length,43);
   await $('.olym-gait').click();
   const pair=await end();
   assert.ok(Math.abs(parseFloat(pair[0])-10.0045)<.1);
   assert.equal(pair[1],zh?'右膝触地':'Right knee down');
   await $('.olym-joints').click();
   const joints=await $('.olym-panel pre').textContent();
   assert.match(joints,/hip_pitch/);assert.equal(joints.split('\n').length,43);
   await $('.olym-joints').click();
   await $('.olym-view').selectOption('rear');
   await $('.olym-view').selectOption('top');
   await $('.olym-view').selectOption('follow');
   await $('[data-version="raw"]').click();
   assert.equal(await $('.rv-raw select').inputValue(),'C321.py');
   assert.match(await $('.rv-raw pre').textContent(),/41\.74411552319722/);
   await $('.rv-raw select').selectOption('A436.py');
   assert.match(await $('.rv-raw pre').textContent(),/self.n - 65/);
   await $('[data-version="guide"]').click();
   assert.match(await $('.rv-guide').textContent(),zh?/巡航/:/cruise/);
   await $('[data-version="trace"]').click();
   await $('.rv-row[data-number="316"] button').click();await row(316);
   assert.match(await $('.rv-row.on output').textContent(),/2 ms/);
   await $('.olym-runner').nth(1).click();
   await $('.olym-seed').selectOption('1903431507');
   const foul=await end();
   assert.equal(foul[0],zh?'出界':'Lane foul');assert.ok(parseFloat(foul[1])>10);
   assert.equal(await $('.rv-main').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
   assert.equal(await $('.stage-head').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
   assert.deepEqual(errors,[]);
   await $('.reset').click();await row(94);
   console.log(zh?'zh':'en',pair,foul);await p.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
