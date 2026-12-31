/** End-to-end checks. Use an isolated Chromium profile and the real inference worker. */
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4292/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--disable-gpu','--num-raster-threads=1']});
const errors=[],mirror='https://api.fxtwitter.com/Qsing0/status/2138372049890685343';
try {
  const p=await browser.newPage({reducedMotion:'reduce',viewport:{width:1366,height:900}});
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>{
    const send=Worker.prototype.postMessage;
    window.inputs=[];
    Worker.prototype.postMessage=function(msg,...rest){
      if(msg.type==='start')window.inputs.push([Object.keys(msg.payload),msg.payload.pixels?.length]);
      return send.call(this,msg,...rest);
    };
  });
  const lab=p.locator('.bench.emnist'),q=s=>lab.locator(s);
  const wait=async(s,ms=18000)=>p.locator('.bench.emnist'+s).waitFor({timeout:ms});
  const load=async(url='')=>{
    await p.goto(new URL(url+'#emnist',base).href,{waitUntil:'domcontentloaded'});
    await wait('[data-ready=true][data-em-index]:not([data-em-index=""])',65000);
    await q('.em-busy').waitFor({state:'hidden'});
  };
  const finish=async(index,value,match)=>{
    await wait(`[data-em-index="${index}"][data-cursor="-1"]`);
    await q('.rv-end').click();
    await wait('[data-done=true]');
    assert.equal(await lab.getAttribute('data-em-answer'),value);
    assert.equal(await lab.getAttribute('data-em-match'),String(match));
  };
  await load();
  assert.equal(await lab.getAttribute('data-em-source'),'post');
  assert.equal(await q('.em-ref').textContent(),'');
  for(let n=0;n<14;n++){
    await q('.step').click();
    await wait(`[data-cursor="${n}"]`);
    assert.equal(await q('.rv-row.on').getAttribute('data-pos'),await lab.getAttribute('data-em-pos'));
    assert.equal(await q('.em-reveal').textContent(),'');
  }
  await wait('[data-em-pos="3"][data-em-visit="3"]');
  await q('.exec-button').click();
  assert.match(await q('#exec-calls').innerText(),/classify › b › m/);
  await q('.exec-button').click();
  await q('.rv-end').click();
  await wait('[data-done=true][data-em-answer=A][data-em-match=true]');
  assert.equal(await q('.rv-count').textContent(),'24 / 24');
  await q('[data-version=raw]').click();
  assert.equal(await q('.rv-raw select').inputValue(),'posted.py');
  assert.equal(await q('.rv-hot i').last().textContent(),'10');
  await q('.rv-location').click();
  await q('.rv-seek').evaluate(s=>{s.value=13;s.dispatchEvent(new Event('input'))});
  await wait('[data-em-pos="3"][data-em-visit="3"][data-em-answer=""]');
  assert.equal(await q('.em-ref').textContent(),'');
  await q('.em-orient').selectOption('stored');
  await finish(0,'Q',false);
  await q('.em-index input').fill('17');
  await q('.em-index input').press('Enter');
  await finish(17,'A',true);
  await q('.em-orient').selectOption('upright');
  await finish(17,'Q',false);
  assert.equal(await q('.em-ref').textContent(),'Label A');
  await q('.em-rank button').first().click();
  await q('.em-inspect').waitFor();
  assert.equal(Array.from(await q('.em-key').textContent()).length,328);
  await q('.em-row').selectOption('40');
  await q('.em-col').selectOption('63');
  assert.ok((await q('.em-ord').textContent()).startsWith('ord('));
  assert.equal(await q('.em-weights button').count(),64);
  for(const width of [1366,768,390,320]){
    await p.setViewportSize({width,height:900});
    for(const pane of [0,2,3,1]){
      await q(`[data-ep="${pane}"]`).click();
      const [dx,dy]=await q('.em-page:not([hidden])').evaluate(e=>[e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]);
      assert.ok(dx<=1&&dy<=1,[width,pane,dx,dy].join('/'));
    }
  }
  await q('[data-ep="3"]').click();
  await q('[data-group="25"]').click();
  await q('.em-next10').click();
  assert.match(await q('.em-page-nav output').textContent(),/Z · 11–20 \/ 800/);
  await q('.em-sheet button').first().click();
  await q('.rv-end').click();
  await wait('[data-done=true]');
  assert.equal(await q('.em-ref').textContent(),'Label Z');
  await q('[data-ep="1"]').click();
  const pad=q('.em-pad');
  await pad.scrollIntoViewIfNeeded();
  const {x,y,width:w,height:h}=await pad.boundingBox();
  await p.mouse.move(x+w*.2,y+h*.8);await p.mouse.down();
  await p.mouse.move(x+w*.5,y+h*.2,{steps:6});await p.mouse.move(x+w*.8,y+h*.8,{steps:6});await p.mouse.up();
  const png=await pad.screenshot();
  await q('.em-run').click();
  await wait('[data-em-index=""]');await q('.rv-end').click();await wait('[data-done=true]');
  assert.equal(await q('.em-ref').textContent(),'');
  await q('[data-ep="1"]').click();await q('.em-clear').click();
  assert.ok(await q('.em-run').isDisabled());
  await q('.em-file').setInputFiles({name:'drawing.png',mimeType:'image/png',buffer:png});
  await wait('.playing');
  await q('.rv-end').click();await wait('[data-done=true]');
  const inputs=await p.evaluate(()=>window.inputs);
  assert.ok(inputs.length>=7);
  inputs.forEach(v=>assert.deepEqual(v,[['pixels'],784]));
  await q('.digit-picker').selectOption('mnist');
  await p.waitForURL(/#mnist$/);
  await lab.waitFor({state:'detached'});
  assert.doesNotMatch(p.url(),/letter(Axes|Index)/);
  assert.equal(await lab.count(),0);
  console.log('Post, calls, 24 stops, axes, browse, draw, local image, payload, routing and four widths passed.');
  await p.route(mirror,route=>route.abort('failed'));
  await load('?lang=zh&letterIndex=17');
  assert.equal(await lab.getAttribute('data-em-source'),'expanded');
  await finish(17,'Q',false);
  await p.unroute(mirror);
  await p.route(mirror,route=>route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},json:{tweet:{text:'#coding:850\nreplaced = True'}}}));
  await p.goto(new URL('?letterIndex=2#emnist',base).href,{waitUntil:'domcontentloaded'});
  await q('.rv-wait button').waitFor({timeout:60000});
  assert.notEqual(await lab.getAttribute('data-ready'),'true');
  assert.equal(await p.evaluate(()=>window.inputs.length),0);
  assert.deepEqual(errors,[]);
  console.log('Chinese fallback and rejection of changed source passed.');
} finally {await browser.close()}
