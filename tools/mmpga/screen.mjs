
// Playwright UI checks. Only the pinned, byte-verified upstream files are supplied locally.
import assert from 'node:assert/strict';
import {context} from './context.mjs';
import {join} from 'node:path';
const [site,repo,mode='full']=process.argv.slice(2);
const webgl=mode==='full',corrupt=mode==='corrupt',way=webgl?2:1;
const {browser,page:p,origin,errors}=await context(site,repo,webgl,corrupt);
const bench=p.locator('.bench.mmpga'),$=s=>bench.locator(s),attr=k=>bench.getAttribute('data-'+k);
const shot=async name=>{
  if(process.env.SCREENSHOTS)await bench.screenshot({path:join(process.env.SCREENSHOTS,name+'-'+mode+'.png')});
};
async function expect(k,v,limit=85000){
  await p.locator('.mmpga[data-'+k+'="'+v+'"],.mmpga .rv-wait small').first().waitFor({timeout:limit});
  if(await $('.rv-wait small').count())throw Error(await $('.rv-wait').textContent());
  assert.equal(await attr(k),String(v));
}
async function sync(){
  assert.equal(await $('.mp-model').getAttribute('data-cursor'),await attr('cursor'));
  assert.equal(await $('.mp-model').getAttribute('data-step'),await attr('steps'));
  assert.equal(await $('.rv-row.on').getAttribute('data-op'),await attr('op'));
}
async function step(op){
  const n=+await attr('cursor');
  await $('.step').click();await expect('cursor',n+1);
  if(op)assert.equal(await attr('op'),op);
  await sync();
}
async function jump(op){
  await $('[data-jump='+op+']').click();
  await expect('op',op);await sync();
  assert.equal(await attr('intent'),'');
  console.log(op,await attr('steps'),await attr('cursor'));
}
async function sizes(){
  const overflow=await bench.evaluate(el=>[...el.querySelectorAll('.stage-head,.mp-top,.mp-metrics,.mp-metrics button,.mp-jumps,.measure,.tools,.editor-head')].filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>[x.className,x.scrollWidth,x.clientWidth]));
  assert.deepEqual(overflow,[]);
}
try{
  await p.goto(origin+'/?lang='+(webgl?'zh':'en')+'&way='+way+'#mmpga',{waitUntil:'domcontentloaded'});
  if(corrupt){
    await $('.rv-wait small').waitFor();
    assert.match(await $('.rv-wait small').textContent(),/digest mismatch/i);
    assert.equal(await attr('ready'),'false');
    console.log('Rejected altered original XML');
  }else{
    await expect('ready',true);
    assert.equal(await $('.mp-way').inputValue(),String(way));
    assert.equal(await p.locator('html').getAttribute('lang'),webgl?'zh-CN':'en');
    assert.equal(await $('.mp-model').getAttribute('data-engine'),webgl?'webgl':'projection');
    await expect('op','ready');await expect('met','');
    await sync();await sizes();await shot('ready');
    await step('begin');
    if(!webgl)await step('follow');
    for(const op of ['limits','wheels','motors','fingers','near','weight','physics'])await step(op);
    assert.equal(await attr('steps'),'1');
    await $('.exec-button').click();
    assert.match(await $('.exec-list').textContent(),/mj_step/);
    const actions=$('.exec-list li button');
    const wheels=actions.filter({hasText:'wheels'}).first();
    await wheels.click();await expect('op','wheels');await expect('steps',0);await sync();
    await step('motors');
    await $('[data-version=guide]').click();
    assert.match(await $('.rv-guide .rv-hot h4').textContent(),webgl?/关节指令/:/joint rates/i);
    await $('[data-version=raw]').click();
    await $('.rv-srcrow.rv-hot').first().waitFor();
    assert.equal(await $('.rv-raw select').inputValue(),'robot_tools.py');
    assert.match(await $('.rv-srcrow.rv-hot').textContent(),/d\.ctrl\[i\]/);
    await $('.rv-raw select').selectOption('controller.js');
    assert.match(await $('.rv-raw pre').textContent(),/class Execution/);
    await $('[data-version=trace]').click();
    await $('.reset').click();await expect('op','ready');await sync();
    await $('.toggle').click();
    await p.waitForFunction(()=>Number(document.querySelector('.mmpga').dataset.steps)>15);
    await $('.toggle').click();await expect('intent','');
    const pos=await attr('cursor');
    await p.waitForTimeout(320);assert.equal(await attr('cursor'),pos);await sync();
    await jump('grasp');await expect('met','');
    assert.match(await $('.exec-path').textContent(),/grasp/);
    assert(parseFloat(await $('[data-metric=contact] b').textContent())>1);
    await shot('grasp');
    if(webgl){
      await $('.mp-shapes').click();assert.equal(await $('.mp-shapes').getAttribute('aria-pressed'),'true');
      await shot('box');await $('.mp-shapes').click();
      await $('.mp-camera').selectOption('top');await $('.mp-reset-view').click();
      assert.equal(await $('.mp-camera').inputValue(),'auto');
      await $('.enlarge').click();assert.equal(await bench.evaluate(x=>x.classList.contains('expanded')),true);
      await p.keyboard.press('Escape');assert.equal(await bench.evaluate(x=>x.classList.contains('expanded')),false);
    }
    await jump('support'); const before=+await attr('steps');
    await expect('met',webgl);await shot('support');
    assert.match(await $('.exec-path').textContent(),/stands/);
    await $('[data-metric=support]').click();
    assert.match(await $('.mp-detail').textContent(),/0\.5/);await $('.mp-close').click();
    await jump('let');assert.equal(+await attr('steps')-before,100);
    await jump('placement');await expect('done',false);
    await $('.rv-end').click();await expect('done',true);await sync();
    await expect('pass',webgl);
    console.log('finished',await attr('steps'),await attr('pass'),await $('.mp-event').textContent());
    await shot('end');
    await jump('support');assert.equal(+await attr('steps'),before);
    const i=+await attr('cursor');
    await $('.rv-prev').click();await expect('cursor',i-1);await expect('met','');
    await step('support');await expect('met',webgl);
    await $('.rv-seek').evaluate(x=>{x.value=0;x.dispatchEvent(new Event('input',{bubbles:true}))});
    await expect('op','ready');await expect('met','');
    await $('.rv-end').click();await expect('done',true);await expect('pass',webgl);
    await $('.mp-way').selectOption(String(3-way));
    await expect('op','ready');await expect('met','');
    assert.equal(await attr('cursor'),'0');
    for(const width of [1240,930,820,540,390,360]){
      await p.setViewportSize({width,height:820});await sizes();
      if(width===390)await shot('phone');
    }
    assert.deepEqual(errors,[]);
    console.log('UI checks passed',mode,browser.version());
  }
}finally{await browser.close()}
