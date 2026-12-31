// Exercise the production UI with only the two pinned Python files served locally.
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {context} from './context.mjs';

const [site,repo,mode='full']=process.argv.slice(2);
const {browser,page:p,origin,errors}=await context(site,repo,mode!=='fallback',mode==='corrupt');
const bench=p.locator('.bench.walk977'),$=s=>bench.locator(s);
const shot=async name=>{
  if(process.env.SCREENSHOTS)await bench.screenshot({path:join(process.env.SCREENSHOTS,name+'-'+mode+'.png')});
};
const attr=k=>bench.getAttribute('data-'+k);
const text=s=>$(s).textContent();
async function loaded(model){
  await p.locator('.walk977[data-ready=true] .w-model[data-model='+model+'],.walk977 .rv-wait small').first().waitFor();
  if(await $('.rv-wait small').count())throw Error(await text('.rv-wait small'));
  assert.equal(await attr('op'),'load');
  assert.equal(await attr('done'),'false');
}
async function step(op,line){
  const i=Number(await attr('cursor'));
  await $('.step').click();
  await p.locator('.walk977[data-cursor="'+(i+1)+'"]').waitFor();
  assert.equal(await attr('op'),op);
  assert.equal(await $('.rv-row.on').getAttribute('data-pos'),String(line));
  assert.equal(await $('.w-model').getAttribute('data-tick'),await attr('steps'));
}
async function rewind(i){
  await $('.rv-seek').evaluate((s,n)=>{s.value=n;s.dispatchEvent(new Event('input',{bubbles:true}))},String(i));
  assert.equal(Number(await attr('cursor')),i);
}
async function fits(){
  const over=await bench.evaluate(el=>[...el.querySelectorAll('.stage-head,.w-upper,.w-summary,.w-summary button,.w-solves,.measure,.tools,.editor-head,.w-lower')]
    .filter(x=>x.clientWidth>0&&x.scrollWidth-x.clientWidth>1).map(x=>[x.className,x.scrollWidth,x.clientWidth]));
  assert.deepEqual(over,[]);
}
async function finish(verdict,ticks){
  await $('.rv-end').click();
  await p.locator('.walk977[data-done=true],.walk977 .rv-wait small').first().waitFor({timeout:120000});
  if(await $('.rv-wait small').count())throw Error(await text('.rv-wait small'));
  assert.equal(await attr('op'),verdict==='fell'?'test':'end');
  assert.equal(await $('.w-result').getAttribute('data-verdict'),verdict);
  assert.equal(await attr('steps'),String(ticks));
  assert.equal(await $('.w-model').getAttribute('data-tick'),String(ticks));
  assert.equal(await $('.w-fit:enabled').count(),3);
  console.log(await $('.w-walker').inputValue(),await text('.w-clock'),await text('.w-result'),await text('.rv-count'));
}
try{
  await p.goto(origin+'/?walker=go2&shove=0.5&seconds=4'+(mode==='full'?'&lang=zh':'')+'#walk977');
  await $('.walking-picker').waitFor();
  assert.equal(await $('.walking-picker').inputValue(),'walk977');
  assert.equal(await p.locator('.lab-tabs [aria-current]').getAttribute('href'),'#go2');
  if(mode==='corrupt'){
    await $('.rv-wait small').waitFor();
    assert.match(await text('.rv-wait small'),/digest mismatch/);
    assert(await $('.step').isDisabled());
    assert.equal(await attr('ready'),'false');
    console.log('Blocked an altered controller.');
  }else{
    await loaded('go2');
    assert.equal(await $('.w-model').getAttribute('data-engine'),mode==='fallback'?'kinematics':'webgl2');
    assert.equal(await attr('cursor'),'1');
    await fits();
    await rewind(0);
    assert.equal(await attr('op'),'params');
    assert.equal(await $('.w-decoder .w-grid b').count(),9);
    await shot('decoder');
    await rewind(1);
    await $('[data-detail=gains]').click();
    assert.equal(await $('.w-values .w-grid>div').count(),9);
    assert.equal(await $('.w-values .w-grid b').nth(1).textContent(),'227.823551');
    await shot('gains');
    await $('.w-back').click();
    await step('sample',39);
    await step('state',5);
    await step('anchor',6);
    await step('pose',7);
    for(let i=0;i<4;i++)await step('point',8);
    await step('weights',9);
    assert.equal(await $('.w-fit:enabled').count(),0);
    for(let i=0;i<3;i++){
      await step('solve',10);
      assert.equal(await $('.w-fit:enabled').count(),i+1);
      assert.equal(await attr('steps'),'0');
    }
    await shot('solved');
    await $('[data-detail=details]').click();
    assert.equal(await $('.w-values table').count(),2);
    assert.equal(await $('.w-values table').nth(1).locator('tbody tr').count(),4);
    await shot('details');
    await $('.w-back').click();
    await $('.exec-button').click();
    assert.match(await text('.exec-list ol'),/mj_step1.*mj_fullM.*mj_differentiatePos/);
    const calls=$('.exec-list ol button').filter({hasText:'numpy.linalg.lstsq'});
    assert.equal(await calls.count(),3);
    await calls.nth(1).click();
    assert.equal(await attr('cursor'),'12');
    assert.equal(await $('.w-fit:enabled').count(),2);
    await step('solve',10);
    await $('[data-version=raw]').click();
    assert.equal(await $('.rv-rawbar select').inputValue(),'walk.py');
    assert.equal(await text('.rv-srcrow.rv-hot i'),'10');
    assert.match(await text('.rv-srcrow.rv-hot code'),/linalg\.lstsq/);
    await step('torque',11);
    await step('clip',39);
    assert.equal(await $('.rv-rawbar select').inputValue(),'run.py');
    assert.equal(await text('.rv-srcrow.rv-hot i'),'39');
    await $('[data-version=guide]').click();
    assert.match(await text('.rv-guide .rv-hot h4'),/run.py · L39/);
    await $('[data-version=trace]').click();
    await $('[data-detail=motors]').click();
    assert.equal(await $('.w-values tbody tr').count(),12);
    await $('.w-back').click();
    await step('force',40);
    await step('advance',40);
    assert.equal(await attr('steps'),'1');
    await step('test',41);
    const before=+(await attr('cursor'));
    await step('sample',39);
    await step('state',5);
    await step('pose',7);
    await rewind(before);
    await $('.toggle').click();
    await p.waitForFunction(()=>+document.querySelector('.walk977').dataset.steps>10);
    await $('.toggle').click();
    const paused=await attr('cursor');
    await p.waitForTimeout(340);
    assert.equal(await attr('cursor'),paused);
    console.log('Paused',paused,await text('.w-clock'));
    await $('.w-jump').click();
    await p.locator('.walk977[data-op=force]:not(.playing) .w-pulse.w-red').waitFor();
    assert.equal(await text('.w-clock'),'3.002 s');
    assert.equal(await text('.w-pulse'),'Fᵧ -76.0 N');
    const forceVisit=+(await attr('cursor'));
    await shot('force');
    await step('advance',40);
    await step('test',41);
    await finish('upright',2001);
    await fits();
    await $('.w-jump').click();
    assert.equal(+(await attr('cursor')),forceVisit);
    await step('advance',40);
    await $('.rv-prev').click();
    assert.equal(+(await attr('cursor')),forceVisit);
    await finish('upright',2001);
    await p.setViewportSize({width:375,height:913});await fits();await shot('phone');
    await p.setViewportSize({width:1440,height:940});
    if(mode==='full'){
      for(const model of ['spot','anymal','a1','h1','g1','go1']){
        await $('.w-walker').selectOption(model);await loaded(model);
        await step('sample',39);await step('state',5);
        await fits();
        if(model==='g1'){
          await finish('upright',2001);await shot('g1-live');
          await $('[data-detail=support]').click();
          assert.equal(await $('.w-values table').nth(1).locator('tbody tr').count(),8);
          await $('.w-back').click();
        }
      }
      await $('.w-seconds').selectOption('20');await loaded('go1');
      await finish('fell',7907);
      assert.equal(await text('.w-clock'),'15.814 s');
      await shot('fall');
      await $('.reset').click();await loaded('go1');
      await $('.speed select').selectOption('trace');
      await $('.toggle').click();
      await p.locator('.walk977[data-op=state]').waitFor();
      await $('.toggle').click();
      assert.equal(await attr('steps'),'0');
      await $('.rv-end').click();
      await p.waitForFunction(()=>+document.querySelector('.walk977').dataset.steps>1);
      await $('.reset').click();await loaded('go1');
      await p.waitForTimeout(360);
      assert.equal(await attr('steps'),'0');
    }
    console.log('Verified step, review, solver passes, UI and outcome',mode);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
