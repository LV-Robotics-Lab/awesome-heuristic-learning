// Test actual players and board operations. Optional GO_ARTIFACTS and GO_SOURCE
// point at authenticated upstream files for a deterministic offline run.
import {createRequire} from 'node:module';
import {strict as assert} from 'node:assert';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const env=process.env;
const host=process.argv[2].replace(/\/?$/,'/');
const browser=await chromium.launch({
  ...(env.CHROME?{executablePath:env.CHROME}:env.HP_BROWSER?{channel:env.HP_BROWSER}:{}),
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']
});
const errors=[];
try{
  const p=await browser.newPage({viewport:{width:1366,height:960},reducedMotion:'reduce'});
  p.setDefaultTimeout(105000);
  p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
  if(env.GO_ARTIFACTS||env.GO_SOURCE)await p.context().route(/^https:\/\/(media|raw)\.githubusercontent\.com\/(media\/)?Trinkle23897\/beating-neural-nets\/[a-f0-9]{40}\/go\/6\.[23]\/(rounds\/\d{3}\.(bin(\.xz)?|h)|selected\/policy\.bin)$/,route=>{
    const path=route.request().url().split('/go/').at(-1);
    const source=path.endsWith('.h')?env.GO_SOURCE:env.GO_ARTIFACTS;
    return !source?route.continue():route.fulfill({path:join(source,path),headers:{'Access-Control-Allow-Origin':'*'}});
  });
  const n=k=>p.locator('[data-gr="'+k+'"]');
  const click=k=>n(k).click();
  const board=n('board');
  const open=async q=>{
    await p.goto(host+'?'+q+'#go63',{waitUntil:'domcontentloaded'});
    await n('stream').waitFor();
    await p.waitForFunction(()=>document.querySelector('[data-gr="loading"]').hidden||
      document.querySelector('[data-gr="launch"]').offsetWidth>0);
  };
  const ready=async()=>{
    if(await n('launch').isVisible())await click('launch');
    await p.waitForFunction(()=>document.querySelector('[data-gr="loading"]').hidden||
      document.querySelector('[data-gr="local"]').offsetWidth>0);
    assert.ok(await n('loading').isHidden(),await n('status').innerText()+' · '+await n('notice').innerText());
  };
  const spot=async i=>{
    await n('seek').evaluate((el,i)=>{
      el.value=i;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));
    },i);
    assert.equal(await n('stream').getAttribute('data-event'),i+'');
  };
  const decision=async(a,b)=>{
    await ready();
    if(await n('end').isEnabled())await click('end');
    for(const [id,expected] of [['pickA',a],['pickB',b]]){
      if(expected)assert.equal(await n(id).locator('span').textContent(),expected);
    }
  };
  const fit=async(width,check='')=>{
    await p.setViewportSize({width,height:988});
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    const bad=await p.evaluate(()=>{
      const root=document.querySelector('.go-match')??document.querySelector('.stage-head');
      const issues=[];
      const edge=root.getBoundingClientRect();
      for(const n of root.querySelectorAll('.g-top,.go-modes,.gr-menu,.g-report,.gr-stream,.gr-tally,.gr-code,.gr-player,.gr-bars,.gr-original,.gr-right,.gr-call,.g-tools,.g-switch,button,select,canvas')){
        if(!n.offsetWidth)continue;
        const {left,right}=n.getBoundingClientRect();
        if(left<edge.left-1||right>edge.right+1||(n.scrollWidth>n.clientWidth+2&&!n.matches('.gr-op,.gr-original')))issues.push([n.dataset.gr||n.className,Math.round(left),Math.round(right),n.scrollWidth,n.clientWidth]);
      }
      const cvs=root.querySelector('canvas');
      if(cvs&&Math.abs(cvs.clientWidth-cvs.clientHeight)>1)issues.push(['non-square',cvs.clientWidth,cvs.clientHeight]);
      return issues;
    });
    if(bad.length)errors.push([width,check,bad]);
    if(env.SHOTS&&[320,390,900,1440].includes(width))await p.locator('.go-match').screenshot({path:join(env.SHOTS,check+'-'+width+'.png')});
  };
  const widths=[320,360,375,390,414,510,560,604,720,820,821,900,995,1100,1222,1440];
  await open('goRound=9&goCompare=8&goPly=8&goSpot=406');
  await ready();
  const entry=await board.screenshot();
  assert.equal(await n('stream').getAttribute('data-iteration'),'405');
  assert.equal(await n('pickA').locator('span').innerText(),'D16');
  await click('step');
  assert.equal(await n('stream').getAttribute('data-iteration'),'406');
  await click('calls');
  assert((await n('code').innerText()).includes('Player::search'));
  await click('calls');
  await decision('R14','R5');
  assert(!(await board.screenshot()).equals(entry));
  await click('pickB');
  assert.equal(await n('seek').inputValue(),'1703');
  await click('diff');
  assert.notEqual(await n('pickA').locator('span').innerText(),await n('pickB').locator('span').innerText());
  await click('pickA');
  await spot(406);
  await click('source');
  await p.locator('.gr-original pre .g-mark').waitFor();
  assert.equal(await p.locator('.gr-original .g-mark').getAttribute('data-n'),'934');
  await click('explain');
  assert.ok((await n('help').innerText()).includes('R300'));
  await click('trace');
  await click('expand');assert(await p.locator('.g-full').count());await p.keyboard.press('Escape');
  for(const w of widths)await fit(w,'trace');
  await n('example').selectOption('source');await decision('C17','R14');
  await n('preset').selectOption('0');await decision('C16','D16');
  await n('preset').selectOption('42');await decision('E12','E12');
  await n('preset').selectOption('8');await ready();
  await n('example').selectOption('retake');await decision('R3','R3');
  assert(await n('diff').isHidden());
  console.log('6.3 · presets, same code, different code, shared weights, source, trace and layout');
  await open('lang=zh&player=62-selected&goRound=149&goCompare=148&goPly=8');
  await decision('C12','F4');
  assert.equal(await n('seek').inputValue(),'1013');
  await click('diff');
  assert.equal(await n('stream').getAttribute('data-iteration'),'101');
  assert.equal(await n('seek').inputValue(),'102');
  assert.equal(await n('pickA').locator('span').innerText(),'D16');
  assert.equal(await n('pickB').locator('span').innerText(),'D17');
  const saved=p.url();
  await click('pickB');
  assert.equal(await n('stream').getAttribute('data-iteration'),'101');
  await p.goto(saved,{waitUntil:'domcontentloaded'});
  await p.reload({waitUntil:'domcontentloaded'});
  await n('stream').waitFor();
  await p.waitForFunction(()=>document.querySelector('[data-gr="loading"]').hidden||document.querySelector('[data-gr="launch"]').offsetWidth);
  await ready();assert.equal(await n('seek').inputValue(),'102');
  for(const w of widths)await fit(w,'weights');
  console.log('6.2 · first split, return weights, reload, deep link and layout');
  await open('goPly=0&goRound=0&goCompare=1&player=62-selected');
  await decision('D16','Q5');
  await spot(3);assert.equal(await n('stream').getAttribute('data-stage'),'3');
  await n('mode').selectOption('1');await ready();
  const play=async()=>{
    await board.focus();await p.keyboard.press('Enter');
    await p.waitForSelector('[data-gr="end"]:enabled');
    await click('end');
    assert.equal(await board.getAttribute('data-ply'),'2');
    return board.getAttribute('data-last');
  };
  const reply=await play();
  await click('undo');await p.waitForSelector('canvas[data-gr="board"][data-ply="0"]');
  assert.equal(reply,await play());
  await n('mode').selectOption('2');
  await decision('D16');
  assert.equal(await board.getAttribute('data-ply'),'1');
  await click('pass');await p.waitForSelector('[data-gr="end"]:enabled');
  await click('end');assert.equal(await board.getAttribute('data-ply'),'3');
  for(const w of [320,390,821,1440])await fit(w,'game');
  await p.locator('.go-modes a').first().click();
  await p.locator('.go-match:not(.g-revisions)').waitFor();
  assert(!p.url().includes('goRound'));
  await p.goBack();await n('stream').waitFor();
  assert(p.url().includes('goRound=0'));
  console.log('Play either color, undo, replay, pass and back navigation');
  if(errors.length)console.error(JSON.stringify(errors));
  assert.equal(errors.length,0);
}finally{await browser.close()}
