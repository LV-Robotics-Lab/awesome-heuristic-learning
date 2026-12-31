// Exercise the actual tab, source and call selectors, including the step cursor.
// The local harness provides only the seven hash-pinned public program inputs.
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {context} from './context.mjs';

const [site,repo,mode='full']=process.argv.slice(2);
const {browser,page:p,origin,errors}=await context(site,repo,mode!=='fallback',mode==='corrupt');
const bench=p.locator('.bench.go2'),$=s=>bench.locator(s);
const shot=async name=>{
  if(process.env.SCREENSHOTS)await bench.screenshot({path:join(process.env.SCREENSHOTS,name+'.png')});
};
const attr=k=>bench.getAttribute('data-'+k);
const text=s=>$(s).textContent();
const readings=()=>$('.g2-reading b').allTextContents();
const state=()=>bench.evaluate(n=>Object.assign({},n.dataset));
async function step(phase,line){
  const i=Number(await attr('cursor'));
  await $('.step').click();
  await p.locator('.go2[data-cursor="'+(i+1)+'"]').waitFor();
  assert.equal(await attr('phase'),phase);
  assert.equal(await $('.rv-row.on').getAttribute('data-pos'),String(line));
}
async function rewind(i){
  await $('.rv-seek').evaluate((s,n)=>{s.value=n;s.dispatchEvent(new Event('input',{bubbles:true}))},String(i));
  assert.equal(Number(await attr('cursor')),i);
}
async function finish(ok){
  await $('.rv-end').click();
  await p.locator('.go2[data-done=true]').waitFor({timeout:120000});
  assert.equal(await attr('phase'),'judge');
  assert.equal(await text('.g2-clock'),'10.000 s');
  assert.equal(await attr('sample'),'9.996');
  assert.equal(await $('.g2-to').getAttribute('data-ok'),String(ok));
  assert.equal(await $('.rv-row.on').getAttribute('data-pos'),'117');
  console.log('Measured',await attr('test'),await attr('policy'),await attr('sensor'),await text('.g2-to'),await readings());
}
async function fits(){
  const over=await bench.evaluate(el=>[...el.querySelectorAll('.stage-head,.g2-upper,.g2-readings,.g2-reading,.g2-metrics>div,.g2-inspector,.measure')]
    .filter(x=>x.clientWidth>0&&x.scrollWidth-x.clientWidth>1).map(x=>[x.className,x.scrollWidth,x.clientWidth]));
  assert.deepEqual(over,[]);
}
try{
  const flags=mode==='full'?'&lang=zh':'';
  await p.goto(origin+'/?test=offset&sensor=plus15&version=4&seed=3930861555'+flags+'#go2');
  if(mode==='corrupt'){
    await $('.rv-wait small').waitFor();
    assert.match(await text('.rv-wait small'),/digest mismatch/);
    assert(await $('.step').isDisabled());
    assert.equal(await attr('ready'),'false');
    console.log('Correctly blocked a changed policy before execution.');
  }else{
    await p.locator('.go2[data-ready=true]').waitFor();
    const engine=await $('.g2-world').getAttribute('data-engine');
    assert.equal(engine,mode==='fallback'?'kinematics':'webgl2');
    assert.equal(await attr('cursor'),'-1');
    assert.equal(await attr('done'),'false');
    assert.equal(await attr('policy'),'V4');
    assert.equal(await $('.g2-seed').inputValue(),'3930861555');
    await fits();
    await step('reset',78);
    assert.deepEqual(await readings(),['—','—','—']);
    await step('read',84);
    assert.deepEqual(await readings(),['0.0467 m','—','—']);
    await step('inject',53);
    assert.deepEqual(await readings(),['0.0467 m','0.1967 m','—']);
    await step('save',12);
    assert.equal((await readings())[2],'—');
    assert.match(await text('.g2-pulse'),/0.1967/);
    await step('subtract',14);
    assert.deepEqual(await readings(),['0.0467 m','0.1967 m','0.0000 m']);
    await shot('subtract-'+mode);
    await $('[data-version=raw]').click();
    assert.equal(await $('.rv-rawbar select').inputValue(),'relative.py');
    assert.equal(await text('.rv-srcrow.rv-hot i'),'14');
    assert.match(await text('.rv-srcrow.rv-hot code'),/x_at_reset/);
    await step('heading',94);
    assert.equal(await $('.rv-rawbar select').inputValue(),'policy.py');
    assert.equal(await text('.rv-srcrow.rv-hot i'),'94');
    await $('[data-version=guide]').click();
    assert.match(await text('.rv-guide .rv-hot h4'),/L94/);
    await $('[data-version=trace]').click();
    await step('plan',96);
    await step('steer',99);
    await step('ramp',102);
    await step('target',66);
    await $('.exec-button').click();
    assert.match(await text('.exec-list ol'),/V4\.__call__.+V3\.__call__.+V1\.feet/);
    await $('.exec-list ol li').nth(2).locator('button').click();
    assert.equal(await attr('phase'),'inject');
    assert.deepEqual(await readings(),['0.0467 m','0.1967 m','—']);
    await rewind(9);
    await step('velocity',69);
    await step('torque',72);
    await step('bounded',89);
    await $('.g2-more').click();
    assert.equal(await $('.g2-joints b').count(),12);
    assert((await $('.g2-joints b').allTextContents()).every(v=>Number.isFinite(Number(v))));
    await $('.g2-close').click();
    await step('force',92);
    assert.equal(await text('.g2-clock'),'0.000 s');
    await step('advance',93);
    assert.equal(await text('.g2-clock'),'0.004 s');
    assert.equal(await attr('sample'),'0');
    await step('read',84);
    assert.deepEqual((await readings()).slice(1),['—','—']);
    assert.equal(await attr('sample'),'0.004');
    await $('.rv-prev').click();
    assert.equal(await attr('phase'),'advance');
    await $('.g2-reading').nth(1).click();
    assert.equal(await attr('phase'),'inject');
    await $('.toggle').click();
    await p.waitForFunction(()=>+document.querySelector('.go2').dataset.cursor>16);
    await $('.toggle').click();
    const cursor=await attr('cursor');
    await p.waitForTimeout(150);
    assert.equal(await attr('cursor'),cursor);
    await $('.reset').click();
    assert.equal(await attr('cursor'),'-1');
    if(mode==='full'){
      await $('.g2-jump').click();
      await p.locator('.go2[data-phase=force]:not(.playing) .g2-pulse.active').waitFor({timeout:100000});
      assert.equal(await text('.g2-clock'),'2.208 s');
      assert.equal(await text('.g2-pulse'),'Y -30.1 N');
      assert.equal(await $('.rv-row.on').getAttribute('data-pos'),'92');
      assert.equal(await attr('sample'),'2.208');
      console.log('Stopped at',await text('.g2-pulse'),await text('.g2-clock'),await readings());
      await shot('push');
      await $('.g2-angle').selectOption('top');
      await shot('top');
      await $('.g2-angle').selectOption('wide');
      await shot('wide');
      await $('.g2-angle').selectOption('track');
      await step('advance',93);
      assert.equal(await text('.g2-clock'),'2.212 s');
      assert.equal(await attr('sample'),'2.208');
      await finish(true);
      await shot('pass');
      await $('.g2-more').click();
      assert.equal(await $('.g2-metrics [data-ok=true]').count(),5);
      await shot('score');
      await $('.g2-close').click();
      await $('.rv-prev').click();
      assert.equal(await attr('phase'),'hold');
      assert.equal(await $('.g2-to').getAttribute('data-ok'),'');
      await rewind(2);
      assert.deepEqual(await readings(),['0.0467 m','0.1967 m','—']);
      await $('.g2-pol [data-v="3"]').click();
      assert.equal(await $('.g2-seed').inputValue(),'3930861555');
      assert.equal(await attr('policy'),'V3');
      for(const [name,pos] of [['reset',78],['read',84],['inject',53],['heading',94]])await step(name,pos);
      assert.deepEqual(await readings(),['0.0467 m','0.1967 m','0.1967 m']);
      await finish(false);
      await shot('fail');
      await $('.g2-more').click();
      assert.equal(await $('.g2-metrics [data-ok=false]').count(),1);
      await $('.g2-close').click();
      await $('.g2-pol [data-v="4"]').click();
      await $('.g2-sensor').selectOption('drift');
      await finish(false);
      await shot('drift');
    }
    for(const w of [390,320]){
      await p.setViewportSize({width:w,height:860});
      await fits();
      await shot('phone-'+w+'-'+mode);
      await $('.g2-more').click();
      await fits();
      await $('.g2-close').click();
    }
    for(const [test,n,policies] of [['stress',30,'023'],['dev',20,'0123'],['main',100,'023'],['exploratory',100,'3'],['offset',100,'34']]){
      await $('.g2-test').selectOption(test);
      assert.equal(await $('.g2-seed option').count(),n);
      assert.equal((await $('.g2-pol button').allTextContents()).join('').replaceAll('V',''),policies);
      assert.equal(await $('.g2-jump').isHidden(),test==='exploratory');
      await fits();
      await $('.g2-seed').selectOption({index:n-1});
      assert.equal(new URL(p.url()).searchParams.get('seed'),await $('.g2-seed').inputValue());
    }
    await $('.g2-test').selectOption('main');
    await $('.g2-pol [data-v="2"]').click();
    await step('reset',78);
    await step('read',84);
    await step('ramp',82);
    assert.match((await readings())[2],/Timed|定时/);
    assert.equal(await $('.rv-row[data-pos="94"]').count(),0);
    console.log('Verified source, calls, steps, pause, seeks, menus and responsive sizes',engine);
  }
  assert.deepEqual(errors,[]);
} catch(e){
  console.error(await state().catch(()=>null));await shot('failure').catch(()=>{});throw e;
}finally{await browser.close()}
