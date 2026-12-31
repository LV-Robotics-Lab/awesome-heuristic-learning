import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {context} from '../context.mjs';

const [site,test='push',seed='5000000',width='1440',lang='en',mode='full']=process.argv.slice(2);
const {browser,page,origin,errors}=await context(site,process.env.GO2_SOURCES||fileURLToPath(new URL('../../../docs/media/sources/go2/',import.meta.url)),mode!=='fallback');
const bench=page.locator('.bench.go2-gerald');
const $=k=>bench.locator(k),txt=k=>$(k).textContent(),data=k=>bench.getAttribute('data-'+k);
const wait=async selector=>page.locator('.bench.go2-gerald'+selector).waitFor({timeout:180000});
const shot=async k=>{
  if(process.env.SCREENSHOTS)await bench.screenshot({path:join(process.env.SCREENSHOTS,[test,width,lang,k].join('-')+'.png')});
};
async function fits(){
  const bad=await bench.evaluate(n=>{
    const r=n.getBoundingClientRect();
    return [...n.querySelectorAll('.stage-head,.gw-top,.gw-low,.gw-read,.gw-val,.gw-tabs,.gw-panel,.measure,.editor-head,.tools,.watch,.editor,.exec-view')].filter(x=>{
      if(!x.clientWidth)return false;
      const box=x.getBoundingClientRect();
      return x.scrollWidth-x.clientWidth>2||box.right>r.right+2||box.left<r.left-2;
    }).map(x=>[x.className,x.scrollWidth,x.clientWidth]);
  });
  assert.deepEqual(bad,[]);
}
async function inspect(key){
  await $('[data-gw='+key+']').click();
  await $('.gw-panel').waitFor();
  await fits();await shot(key);
  await $('.gw-close').click();
}
async function seek(key,op){
  await $('.gw-jump').selectOption(key);await $('.gw-arrow').click();
  await wait('[data-step="'+op+'"]');
  await fits();
}
async function step(op,line){
  const i=Number(await data('cursor'));
  await $('.step').click();await wait('[data-cursor="'+(i+1)+'"]');
  assert.equal(await data('step'),op);
  assert.equal(await $('.rv-row.on').getAttribute('data-pos'),String(line));
}
try{
  const official=test.startsWith('official');
  await page.setViewportSize({width:+width,height:+width>820?1000:914});
  if(mode==='tamper')await page.route('**/go2/gerald/source/zou4.py.txt*',r=>r.fulfill({body:'broken'}));
  await page.goto(origin+'/?walk=gerald&test='+test+'&seed='+seed+'&lang='+lang+'#go2');
  if(mode==='tamper'){
    await $('.rv-wait small').waitFor();
    assert.match(await txt('.rv-wait small'),/digest mismatch/);
    assert(await $('.step').isDisabled());
  }else{
    await wait('[data-ready=true][data-step=start]');
    assert.equal(await $('.walking-picker').inputValue(),'zou4');
    assert.equal(await $('.gw-seed').inputValue(),seed);
    assert.equal(await $('.gw-world').getAttribute('data-engine'),mode==='fallback'?'kinematics':'webgl2');
    assert.equal(await $('.gw-drift').isVisible(),false);
    await fits();await shot('start');
    const evidence=page.locator('#run-checks');
    assert.equal(await evidence.getAttribute('data-method'),'go2/gerald/README.md');
    assert.equal(await evidence.getAttribute('data-result'),'go2/gerald/browser.json');
    await page.locator('.lab-note .check-toggle').click();await evidence.waitFor();
    await page.locator('.lab-note .check-toggle').click();assert.equal(await evidence.isVisible(),false);
    if(await page.evaluate(()=>window.catalog.variants.zou4?.demo==='go2')){
      await page.locator('.lab-note .notes').click();
      await page.locator('dialog[open] [data-run=zou4]').waitFor();
      assert.equal(new URL(page.url()).hash,'#notes-zou4');
      await page.locator('dialog #close').click();
      await page.waitForFunction(()=>location.hash==='#go2');
    }
    await step('settle',official?18:24);
    await $('.reset').click();await wait('[data-step=start]');
    await seek('read','read');
    await $('.exec-button').click();
    assert.match(await txt('.exec-list'),/P\.step/);
    await $('.exec-button').click();
    const stamp=await data('world');
    await step('tilt',67);
    assert.equal(await data('world'),stamp);
    await $('[data-version=raw]').click();
    assert.equal(await $('.rv-raw select').inputValue(),'zou4.py');
    assert.equal(await txt('.rv-srcrow.rv-hot i'),'67');
    await $('[data-version=guide]').click();assert.match(await txt('.rv-guide .rv-hot h4'),/L67 /);
    await $('[data-version=trace]').click();
    await $('.toggle').click();await page.waitForTimeout(520);await $('.toggle').click();
    const now=await data('world');await page.waitForTimeout(190);assert.equal(await data('world'),now);
    await inspect('about');
    if(mode==='full'){
      await seek('walk','walk');
      await seek('plan','feet');await shot('plan');await inspect('sensors');await inspect('motors');
      if(test==='push'||test==='topple'){
        await seek('force',test==='push'?'shove':'twist');
        await shot('force');
      }
      if(test.startsWith('sensor_'))await seek('gap','lost');
      if(test==='sensor_dead'||test==='topple')await seek('limp','limp');
      if(test==='slip')await seek('hold','contact');
      await $('.rv-end').click();await wait('[data-done=true]');
      assert.equal(await data('step'),'result');
      assert.equal(await $('.rv-row.on').getAttribute('data-source'),'run.py');
      assert.equal(await $('.gw-drift').isVisible(),!['sensor_dead','topple'].includes(test));
      if(test==='slip'&&seed==='69612941')assert.equal(await data('why'),'did_not_stay_stopped');
      await fits();await shot('result');await inspect('score');
      console.log(test,seed,await data('verdict'),await data('why'),await txt('.gw-status'));
      await seek('read','read');assert.equal(await data('world'),stamp);
      assert.equal(await $('.gw-drift').isVisible(),false);
      await $('.gw-settings').click();
      await $('.gw-custom input').fill('424242');await $('.gw-custom button').click();
      await wait('[data-step=start][data-seed="424242"]');
      await $('.gw-test').selectOption(official?'main':'official5');
      await wait('[data-step=start][data-test="'+(official?'main':'official5')+'"]');
      await fits();
    }
    await $('.walking-picker').selectOption('go2');
    await page.locator('.bench.go2').waitFor();
    assert(!new URL(page.url()).searchParams.has('walk'));
    await page.locator('.bench.go2 .walking-picker').selectOption('zou4');
    await wait('[data-ready=true][data-step=start]');
    assert.equal(new URL(page.url()).searchParams.get('walk'),'gerald');
  }
  assert.deepEqual(errors,[]);
  console.log('OK',mode,test,seed,width,lang);
}finally{await browser.close()}
