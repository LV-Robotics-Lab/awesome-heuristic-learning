// Run from a checkout with the gallery hooks installed. Launches one fresh
// headless Chromium. All page fetches must resolve on the local test server.
import {local} from './local.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const {origin,page,errors,close,version}=await local();
const out=process.argv[2];
if(out)mkdirSync(out,{recursive:true});
const fast=!!process.env.QUICK;
const evidence={version,sizes:[],events:[],tests:{}};
const locator=sel=>page.locator('.zllm-gait '+sel);
const bench=page.locator('.bench.zllm-gait');
const attr=key=>bench.getAttribute('data-'+key);
const state=()=>bench.evaluate(n=>({...n.dataset}));
const click=async sel=>{await locator(sel).click({timeout:18000})};
const choose=async(sel,val)=>locator(sel).selectOption(String(val));
const sleep=n=>page.waitForTimeout(n);
async function wait(spec={},timeout=90000){
  await page.waitForFunction(params=>{
    const b=document.querySelector('.bench.zllm-gait');
    if(!b)return false;
    if(b.querySelector('.rv-wait small'))return true;
    return b.dataset.ready==='true'&&b.dataset.waiting==='false'&&
      !b.classList.contains('playing')&&Object.entries(params).every(([k,x])=>b.dataset[k]===String(x));
  },spec,{timeout});
  const failed=locator('.rv-wait small');
  if(await failed.count())throw Error(await failed.innerText());
  assert.deepEqual(errors,[]);
  return state();
}
async function start(language='',options=''){
  await page.goto(origin+'/index.html?play=0&lang='+language+'&'+options+'#zllm-gait',
    {waitUntil:'domcontentloaded',timeout:20000});
  await wait({},90000);
  assert.equal(await locator('.walking-picker').inputValue(),'zllm-gait');
  assert.equal(await locator('.walking-picker option[value="zllm-gait"]').count(),1);
  assert.equal(await page.locator('html').getAttribute('lang'),language==='zh'?'zh-CN':'en');
  await bench.scrollIntoViewIfNeeded();
}
async function shot(id){
  if(out)await bench.screenshot({path:join(out,id+'.png'),animations:'disabled',timeout:25000});
}
async function layout(width,height,name){
  await page.setViewportSize({width,height});
  await sleep(120);
  const dimensions=await bench.evaluate(b=>{
    const css=r=>b.querySelector(r);
    const dims=r=>{const {width,height}=css(r).getBoundingClientRect();return [Math.round(width),Math.round(height)]};
    const failures=[];
    for(const sel of ['.stage-head','.tools','.zg-strip','.measure','.editor-head','.zg-viewbar','.zg-monitor','.zg-config:not([hidden])','.rv-rawbar','.zg-heading']){
      const el=css(sel);
      if(!el?.clientWidth)continue;
      if(el.scrollWidth>el.clientWidth+1)failures.push([sel,el.scrollWidth-el.clientWidth]);
      const visible=[...el.children].filter(x=>x.getBoundingClientRect().width);
      if(el!==css('.zg-heading')&&el!==css('.zg-monitor')&&el!==css('.zg-config')){
        let x=-1;
        for(const a of visible){
          const area=a.getBoundingClientRect();
          if(area.left<x-.5)failures.push([sel,a.className,'overlap',x-area.left]);
          x=area.right;
        }
      }
    }
    const external=css('.zg-world');
    if(!external.width||!external.height||external.hidden||css('.zg-rays').hidden)failures.push(['world','missing']);
    const body=b.getBoundingClientRect();
    if(body.left<-.5||body.right>innerWidth+.5)failures.push(['container',body.left,body.right,innerWidth]);
    const tiles=[...b.querySelectorAll('.zg-tiles :is(output,small)')].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1)
      .map(e=>[e.textContent,e.scrollWidth-e.clientWidth]);
    return {lang:document.documentElement.lang,model:b.dataset.model,tick:+b.dataset.tick,world:dims('.zg-world'),
      editor:dims('.editor'),failures,tiles};
  });
  evidence.sizes.push({name,width,height,...dimensions});console.log('size',name,JSON.stringify(dimensions));
  await shot(name);
  assert.deepEqual(dimensions.failures,[]);
  assert.deepEqual(dimensions.tiles,[]);
}
async function event(name,key){
  await choose('.zg-advance',name);
  const f=await wait(key,250000);
  evidence.events.push({name,at:f.tick,time:f.clock,call:f.call,model:f.model,phase:f.phase});
  return f;
}
async function trace(){
  const row=locator('.rv-row.on:not([hidden])');
  assert.equal(await row.count(),1);
  const record=await state();
  assert.equal(await row.getAttribute('data-visit'),record.call);
  assert.equal(await row.locator('b').innerText(),record.line);
  const text=await row.locator('code').innerText();
  assert(text.trim());
  return {...record,text};
}
async function source(expected){
  const chosen=await trace();
  if(expected)assert.equal(chosen.call,expected);
  await click('.rv-location');
  const line=locator('.rv-raw .rv-srcrow.rv-hot');
  assert.equal(await line.count(),1);
  assert.equal(await line.locator('i').innerText(),chosen.line);
  assert.equal((await line.locator('code').innerText()).trim(),chosen.text.trim());
  assert.equal(await locator('.rv-rawbar select').inputValue(),chosen.source);
  assert.match(await locator('.zg-source-id').innerText(),/SHA-256 .* [a-f0-9]{64}/);
  await click('[data-version="trace"]');
}
async function seek(n){
  await locator('.rv-seek').evaluate((s,n)=>{
    s.value=String(n);
    for(const type of ['input','change'])s.dispatchEvent(new Event(type,{bubbles:true}));
  },n);
  return wait({tick:n},240000);
}
async function finish(){
  await click('.rv-end');
  const r=await wait({done:true,monitor:'score'},270000);
  assert.equal(r.event,'score');
  assert.equal(r.call,'evaluate');
  assert.match(await locator('[data-screen="score"] output').first().innerText(),/Pass|Fail|通过|失败/);
  return r;
}

try{
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  await start('en');
  const initial=await wait({model:'indoor-circuit-112',tick:0,event:'start'});
  console.log('start',initial);await source('hw_set_mode');
  await layout(1440,940,'reset');
  const calls=['eye_render','measure','decode','expose','control','encode','dispatch'];
  for(let i=0;i<8;i++)calls.push('motor','integrate');
  calls.push('sample');
  let sub=0;
  for(const key of calls){
    await click('.step');
    const f=await wait();
    assert.equal(f.event,key);
    if(key==='integrate')sub++;
    assert(Math.abs(+f.clock-sub*.0005)<1e-12);
    assert.equal(+f.tick,+(key==='sample'));
    await trace();
    if(key==='decode')await source('hw_sensors');
    if(key==='control'){
      assert.equal(f.command,'0');assert.equal(f.obs,'0');
      await click('.exec-button');
      const names=await locator('.exec-list li code').allTextContents();
      const stack=names.find(x=>x.includes('hw_control')&&x.includes(' › '));
      assert(stack,JSON.stringify(names));
      evidence.tests.firstControl=stack;
      await click('.exec-button');
    }
    if(key==='sample'){
      await click('.exec-button');
      const rows=await locator('.exec-list li code').allTextContents();
      assert(rows.some(x=>/integrate ×8/.test(x)),JSON.stringify(rows));
      assert(rows.some(x=>x.includes('hw_network_step')&&x.includes('motor')));
      await click('.exec-button');
    }
  }
  evidence.tests.hostBoundaryCount=calls.length;
  const image=await event('image',{event:'see'});
  assert.equal(image.camera,'1');
  await source('hw_see');
  await click('.zg-eye');assert.equal(await locator('.zg-eye').getAttribute('aria-pressed'),'true');
  await shot('eye');await click('.zg-eye');
  await choose('.zg-stepBy','1');await click('.step');
  await wait({tick:+image.tick+1});
  await click('.step');await wait({tick:+image.tick+2});
  assert.equal(await locator('[data-tiles="input"] output').last().innerText(),'RGB 1');
  await event('range',{event:'decode'});
  const plan=await event('plan',{skill:6});
  assert(+plan.tick>10);
  await click('.zg-rays');await layout(1320,870,'step');
  await click('[data-monitor="axes"]');await choose('.zg-joint','21');
  await click('.zg-table');
  assert.equal(await locator('.zg-axes tr').count(),23);
  assert.match(await locator('.zg-axes tr.zg-active').innerText(),/R Elbow roll/);
  await shot('axes');
  await click('[data-monitor="bus"]');await click('.zg-table');
  await locator('.rv-guide details').first().locator('summary').click();
  await locator('.rv-guide details[open] code').filter({hasText:'RX 640 B'}).first().waitFor();
  assert.match(await locator('.rv-guide details').first().innerText(),/RX 640 B/);
  await locator('.rv-guide details').filter({hasText:'goal parameters'}).locator('summary').click();
  await locator('.rv-guide details').filter({hasText:'goal parameters'}).locator('tr').nth(100).waitFor();
  assert(await locator('.rv-guide details').filter({hasText:'goal parameters'}).locator('tr').count()>100);
  evidence.tests.goalValues=await locator('.rv-guide details').filter({hasText:'goal parameters'}).locator('tr').count()-1;
  await click('[data-version="trace"]');
  await click('[data-monitor="input"]');
  await click('.zg-setup');
  await choose('.zg-camera','off');assert(await locator('.zg-frequency').isDisabled());
  await choose('.zg-plant','ideal');await choose('.zg-slot','0');await click('.zg-apply');
  await wait({eye:'off',plant:'ideal',tick:0});
  assert(await locator('.zg-eye').isHidden());
  await choose('.zg-stepBy','25');await click('.step');
  await wait({tick:25});
  assert(page.url().includes('zPlant=ideal')&&page.url().includes('zSlot=0'));
  await click('.zg-setup');await click('.zg-default');
  await wait({eye:'assist',plant:'electric',tick:0});
  await choose('.zg-trial','flat-jump-112');
  await wait({model:'flat-jump-112'});
  const floating=await event('jump',{phase:3,skill:5});
  assert.equal(floating.call,'jump');
  await layout(1280,820,'jump');
  const air=await seek(+floating.tick+22);
  const at=()=>locator('[data-tiles="input"] output').allTextContents();
  const snap=await at();
  await click('.rv-prev');await wait({tick:+air.tick-1});
  await choose('.zg-stepBy','1');await click('.step');await wait({tick:air.tick});
  assert.deepEqual(await at(),snap);
  await click('.toggle');
  await page.waitForFunction(i=>+document.querySelector('.zllm-gait').dataset.tick>i,+air.tick+12);
  await click('.toggle');const held=await wait();await sleep(180);
  assert.deepEqual(await state(),held);
  await source();
  const last=await finish();
  assert.equal(last.outcome,'pass');
  await click('.zg-table');
  assert.match(await locator('.zg-checkrows').innerText(),/Flight/);
  await shot('judged');
  await click('[data-version="trace"]');await source('evaluate');
  await click('.reset');await wait({tick:0});
  await choose('.zg-trial','flat-roll-112');await wait({model:'flat-roll-112'});
  const roll=await event('roll',{skill:7,phase:13});assert.equal(roll.call,'tumble');
  await source('tumble');await event('crest',{skill:7});
  await layout(1024,768,'inverted');
  await choose('.zg-angle','wide');
  await choose('.zg-angle','front');
  await choose('.zg-angle','side');
  await click('.enlarge');await shot('large');await click('.enlarge');
  for(const width of [821,820,680,510,390,355,320])await layout(width,800,'en-'+width);
  await start('zh','zGait=flat-jump-112&zTick=670');
  await wait({model:'flat-jump-112',tick:670});
  await layout(320,720,'zh-min');
  await click('.zg-setup');await layout(320,720,'zh-setup');await click('.zg-dismiss');
  await click('[data-monitor="axes"]');
  await layout(390,844,'zh-axes');
  await click('[data-monitor="bus"]');await layout(390,844,'zh-motors');
  await click('.exec-button');await shot('zh-calls');
  await locator('.exec-list li button').nth(1).click();await source();
  await click('.rv-location');await layout(390,844,'zh-source');
  await click('[data-version="trace"]');
  await choose('.zg-trial','flat-walk-112');await wait({model:'flat-walk-112'});
  assert(await locator('.zg-eye').isHidden());
  let end=await finish();
  assert.equal(end.outcome,'fail');
  await click('.zg-table');
  assert.match(await locator('.zg-checkrows').innerText(),/步态/);
  await layout(390,844,'zh-walk');
  await click('.zg-rhythm');
  await wait({event:'rhythm'},60000);
  assert.match(await locator('.zg-optional code').innerText(),/SciPy/);
  evidence.tests.rhythm=await locator('.zg-optional code').innerText();
  await shot('rhythm');
  await click('[data-version="trace"]');
  await source('walking_metrics');
  if(!fast){
    await page.setViewportSize({width:1440,height:920});
    await start('en','zGait=indoor-circuit-112');
    await event('run',{});
    await shot('run');
    await event('jump',{phase:3,skill:5});
    await shot('circuit-jump');
    await event('roll',{phase:13,skill:7});
    end=await finish();
    evidence.tests.circuit=[end.tick,end.outcome];
    assert.equal(end.outcome,'pass');
    await click('.zg-table');await shot('circuit');
    await choose('.zg-trial','outdoor-circuit-2304');await wait({model:'outdoor-circuit-2304'});
    await seek(21860);await shot('curl');
    end=await finish();
    evidence.tests.outdoor=[end.tick,end.outcome];
    await click('.zg-table');await shot('failure');
    assert.equal(end.outcome,'fail');
    await choose('.zg-trial','field-walk-299608516');await wait({model:'field-walk-299608516'});
    await seek(1250);
    await shot('field');
    await choose('.zg-trial','field-run-104');
    await wait({model:'field-run-104',tick:0});
    for(const [hz,web,host] of [[25,0,1],[50,1,0]]){
      if(hz===50){
        await click('.zg-setup');await choose('.zg-frequency','50');
        await click('.zg-apply');await wait({tick:0});
      }
      end=await finish();assert.equal(end.outcome,web?'pass':'fail');
      await click('.zg-table');
      const last=locator('.zg-transfers [data-section="finish"]');
      const entries=await last.locator('td').allTextContents();
      assert.deepEqual(entries.slice(-2),[String(web),String(host)]);
      const section=Number(entries[1].slice(1));
      evidence.tests['field'+hz]=[end.tick,end.outcome,section,web,host];
      await last.scrollIntoViewIfNeeded();await shot('field-'+hz);
      if(hz===25)await layout(320,740,'en-field');
      await last.locator('button').click();
      await wait({tick:section},120000);
      await page.setViewportSize({width:1240,height:840});
      await click('[data-version="trace"]');
      await source();
    }
    await choose('.walking-picker','go2');
    await page.waitForFunction(()=>location.hash==='#go2');
    assert(!page.url().includes('zGait='));
  }
  assert.deepEqual(errors,[]);
  console.log('UI passed',JSON.stringify({events:evidence.events,tests:evidence.tests}));
  if(out)writeFileSync(join(out,'ui.json'),JSON.stringify(evidence,null,2));
}catch(e){
  console.log('UI failed',page.url(),await state().catch(()=>null));
  await shot('error').catch(()=>{});throw e;
}finally{await close()}
