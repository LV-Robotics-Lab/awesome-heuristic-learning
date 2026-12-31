// Verify the deployed UI separately from compare.mjs.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const [root,save]=process.argv.slice(2);
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
try{
  const errors=[];
  for(const [width,lang] of [[1376,'en'],[320,'zh'],[390,'en']]){
    const p=await browser.newPage({viewport:{width,height:920},reducedMotion:'reduce'});
    p.setDefaultTimeout(60000);
    p.on('pageerror',e=>errors.push(e.message));
    const q=s=>p.locator(s);
    const ready=async()=>{
      await q('.robot-view,.failure').first().waitFor();
      if(await q('.failure').count())throw Error(await q('.failure').first().textContent());
      await q('.g1-inspect:enabled').waitFor();
    };
    await p.goto(root+'?lang='+lang+'#g1-996',{waitUntil:'domcontentloaded'});
    await ready();
    await q('.stage').scrollIntoViewIfNeeded();
    assert.equal(await q('.g1-skill').inputValue(),'10');
    assert.equal(await q('.listing .statement').count(),25);
    await q('.g1-inspect').click();
    await p.waitForFunction(()=>document.querySelector('.elapsed')?.textContent==='3.168 s');
    await q('.g1-inspect:enabled').waitFor();
    if(save)await q('.bench').screenshot({path:resolve(save,width+'-before.png')});
    assert.equal(await q('.g1-newtons').inputValue(),'40');
    for(const s of ['.stage-head','.bench','.g1-pulse'])assert(await q(s).evaluate(el=>el.scrollWidth<=el.clientWidth+1),s+' overflow');
    await q('[data-version=guide]').click();
    assert.equal(await q('.listing .comment p').count(),25);
    await q('[data-version=raw]').click();
    assert.equal(await q('.compact').evaluate(el=>el.firstChild.textContent.length),996);
    await q('[data-version=trace]').click();
    await q('.step').click();
    await q('.pool-finish').click();
    await q('.pulse-state[data-status=recovered]').waitFor();
    assert.match(await q('.elapsed').textContent(),/7\.000 s/);
    await q('.g1-newtons').selectOption('60');
    await ready();
    await q('.pool-finish').click();
    await q('.pulse-state[data-status=fell]').waitFor();
    assert.equal(await q('.elapsed').textContent(),'4.910 s');
    if(save)await q('.bench').screenshot({path:resolve(save,width+'-fall.png')});
    await q('.g1-angle').selectOption('90');
    await ready();
    await q('.g1-slot').selectOption('0');
    await ready();
    assert.match(p.url(),/angle=90/);
    await q('.pool-finish').click();
    await q('.pulse-state[data-status=recovered]').waitFor();
    await q('.g1-skill').selectOption('0');
    await q('[data-drive]').waitFor();
    assert.equal(new URL(p.url()).hash,'#g1walk');
    assert(!/[?&](newtons|angle|slot)=/.test(p.url()));
    console.log(width,lang,'controls and outcomes verified');
    await p.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
