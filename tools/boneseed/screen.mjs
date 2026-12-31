import {createRequire} from 'node:module';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const [base,out,clips]=process.argv.slice(2);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--renderer-process-limit=2','--num-raster-threads=1']});
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  const q=s=>page.locator(s);
  const paused=()=>page.waitForFunction(()=>document.querySelector('.runstate')?.textContent.match(/Review|回看中/));
  const snap=async name=>{if(out)await q('.bench').screenshot({path:join(out,name+'.png')})};
  for(const [width,lang] of [[1440,'en'],[980,'zh'],[760,'en'],[390,'zh'],[320,'en']]){
    await page.setViewportSize({width,height:960});
    const url=new URL('?lang='+lang+'&boneTick=56&boneJoint=15#boneseed',base);
    await page.goto('about:blank');
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await paused();
    assert.match(await q('.watch').innerText(),/1\.5882/);
    assert.equal(await q('.rv-row.on').getAttribute('data-pos'),'1808');
    assert.equal(await q('.bone-joint').inputValue(),'15');
    assert.equal(await q('.bone-time').textContent(),'1.10 s');
    assert.equal(await q('.exec-bar').getAttribute('data-cycle'),'56');
    assert.equal(await q('.g1-skill').inputValue(),'12');
    assert.equal(await q('.lab-tabs a[href="#boneseed"]').count(),0);
    await snap('servo-'+width);
    await q('.step').click();
    assert.equal(await q('.rv-row.on').getAttribute('data-pos'),'1827');
    await q('.exec-button').click();
    const items=q('.exec-list li');
    assert.equal(await items.count(),57);
    // Go to the first of sixteen servos reached in this tick. Revisiting it
    // must keep the active control tick, pose and selected visit together.
    await items.filter({hasText:'servo'}).first().locator('button').click();
    assert.equal(await q('.bone-joint').inputValue(),'0');
    assert.equal(await q('.exec-bar').getAttribute('data-cycle'),'56');
    assert.equal(await q('.bone-time').textContent(),'1.10 s');
    await q('.bone-inputs').click();
    assert.equal(await q('.bone-sheet details').count(),11);
    assert.equal(await q('.bone-sheet table tr').count(),30);
    await q('.bone-close').click();
    await q('[data-version=raw]').click();
    assert.equal(await q('.rv-hot i').last().textContent(),'1808');
    await q('[data-version=trace]').click();
    await q('.bone-layout').selectOption('overlay');
    await q('.rv-end').click();
    await q('.bench[data-done=true]').waitFor();
    assert.equal(await q('.bench').getAttribute('data-cursor'),'27599');
    assert.equal(await q('.bone-time').textContent(),'6.00 s');
    assert.equal(await q('.bone-measures output').last().textContent(),'0.0169 rad');
    await snap('final-'+width);
    assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.boneseed .stage-head,.boneseed .bone-pick,.boneseed .bone-measures,.boneseed .measure,.boneseed .tools,html')].filter(x=>x.clientWidth+1<x.scrollWidth).map(x=>[x.className,x.clientWidth,x.scrollWidth])),[]);
    await q('.reset').click();
    assert.equal(await q('.bone-time').textContent(),'0.00 s');
    await q('.step').click();
    await q('.rv-row.on[data-pos="139"]').waitFor();
    assert.equal(await q('.exec-bar').getAttribute('data-cycle'),'1');
    if(clips&&width===1440){
      await q('.bone input[type=file]').setInputFiles(join(clips,'drop.npz'));
      await q('.rv-end').click();
      await page.waitForFunction(()=>document.querySelector('.bone-phase').textContent.includes('Stop 1'));
      assert.equal(await q('.bone-time').textContent(),'0.32 s');
      for(const bad of ['bad.npz','huge.npz']){
        await q('.bone input[type=file]').setInputFiles(join(clips,bad));
        await q('.bone-sheet').waitFor();
        assert.match(await q('.bone-sheet').innerText(),/qpos/);
        await q('.bone-close').click();
      }
    }
    if(width===390){
      await q('.g1-skill').selectOption('11');
      await q('.g1-snowboard').waitFor();
      assert.equal(new URL(page.url()).searchParams.has('boneTick'),false);
      await q('.g1-skill').selectOption('12');
      await q('.boneseed[data-ready=true]').waitFor();
      assert.equal(await q('.bone-time').textContent(),'0.00 s');
    }
    assert.deepEqual(errors,[]);
    console.log(width,lang,'OK');
  }
}finally{await browser.close()}
