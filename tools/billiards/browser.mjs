// Exercise the full public gallery mount. Run verify.mjs for the 600-case comparison.
import {launch} from './harness.mjs';
import {resolve} from 'node:path';
import {mkdirSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {upstream} from '../../docs/lab/billiards/manifest.js';

const {page,origin,close,errors}=await launch();
const q=sel=>page.locator(sel);
const camera=q('.bill-camera'),group=q('.bill-group'),seed=q('.bill-seed input');
const bench=q('.bench.billiards'),step=q('.billiards .step'),watch=q('.billiards .watch output');
const stage=q('.bill-metric'),state=async()=>bench.evaluate(e=>({...e.dataset}));
const text=()=>watch.textContent();
const wait=async(name,timeout=14000)=>q('.billiards[data-operation="'+name+'"]').waitFor({timeout});
const go=async(name)=>{await step.click();await wait(name)};
const reset=async()=>{await q('.billiards .reset').click();await wait('layout')};
const mode=name=>q('.billiards [data-version="'+name+'"]').click();
const done=async()=>{await q('.bill-end').click();await wait('done')};
const shot=async(name)=>{
  if(process.env.BILLIARDS_SHOTS){
    mkdirSync(process.env.BILLIARDS_SHOTS,{recursive:true});
    await bench.screenshot({path:resolve(process.env.BILLIARDS_SHOTS,name+'.png')});
  }
};
async function fits(width){
  await page.setViewportSize({width,height:960});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const overflow=await page.evaluate(()=>{
    const nodes=document.querySelectorAll('.billiards,.billiards .stage,.billiards .stage-head,.bill-screen,.billiards .editor,.billiards .editor-head,.billiards .tools,.billiards .measure,.billiards .watch,.bill-buttons,.bill-text,.bill-guide,.bill-metric,.bill-feedback');
    return [...nodes].filter(e=>e.clientWidth&&e.scrollWidth-e.clientWidth>2).map(e=>[e.className,e.scrollWidth,e.clientWidth]);
  });
  assert.deepEqual(overflow,[],'overflow at '+width+' '+JSON.stringify(overflow));
}
async function choose(value){
  await group.selectOption(value);
  await wait('layout');
  assert.equal(new URL(page.url()).searchParams.get('group'),value);
  assert.equal(await seed.inputValue(),'918240612');
}
async function inspect(){
  await q('.check-toggle').click();
  assert.match(await q('#run-checks').innerText(),/593/);
  const links=await q('#run-checks a').evaluateAll(a=>a.map(e=>e.href));
  assert.ok(links.some(s=>s.endsWith('tools/billiards/browser.json')));
  await q('.check-toggle').press('Escape');
  assert.equal(await q('#run-checks').isVisible(),false);
}
async function discrepancies(){
  const reports=['native','browser'].map(k=>JSON.parse(readFileSync(new URL('./'+k+'.json',import.meta.url))).rows);
  const [a,b]=reports;
  for(const kind of ['published','native']){
    const values=await q('.bill-group optgroup[data-kind='+kind+'] option').evaluateAll(items=>items.map(e=>e.value));
    const tests=b.filter((r,i)=>kind==='published'?a[i].sameOutcome!==r.sameOutcome:!r.sameOutcome);
    assert.deepEqual(values,tests.map(r=>kind+'/'+r.group+'/'+r.seed));
    for(const [i,value] of values.entries()){
      const example=tests[i];
      await group.selectOption(value);await wait('layout');
      assert.equal(await group.inputValue(),example.group);
      assert.equal(await seed.inputValue(),String(example.seed));
      assert.equal(await stage.getAttribute('data-result'),'');
      assert.equal((await state()).tick,'0');
      if(process.env.BILLIARDS_ALL_PRESETS){
        await done();
        assert.equal(await stage.getAttribute('data-result'),example.ok?'ok':'miss');
      }
    }
  }
  await group.selectOption('pair/dense/918240612');await wait('layout');
  assert.equal(await group.inputValue(),'dense');assert.equal(await seed.inputValue(),'918240612');
  await group.selectOption('pair/full/918240612');await wait('layout');
  assert.equal(await group.inputValue(),'full');
}
const monitor=[];
page.on('response',r=>{
  if(r.ok()&&r.url().match(/(?:billiards|robot-billiards).*(\.py|\.json|\.bin)/))monitor.push(r.url());
});
page.on('pageerror',e=>console.error(e.stack));
page.on('console',m=>{if(['error','warning'].includes(m.type())&&!m.text().startsWith('Failed to load resource'))console.log(m.type(),m.text().slice(0,200))});
page.setDefaultTimeout(9000);
try{
  await page.goto(origin+'/?lang=en#billiards');
  await wait('layout',60000);
  assert.equal(await group.inputValue(),'full');assert.equal(await seed.inputValue(),'918240612');
  const sport=q('.billiards .sport-picker');
  if(await sport.count()){
    assert.equal(await sport.inputValue(),'billiards');
    assert.equal(await q('.lab-tabs a[href="#billiards"]').count(),0);
    assert.equal(await q('.lab-tabs a[href="#tiny-return"]').getAttribute('aria-current'),'page');
  }else assert.equal(await q('.bill-title').count(),1);
  assert.equal(await stage.getAttribute('data-result'),'');
  if(process.env.BILLIARDS_RENDER)await q('.bill-gl:visible').waitFor();
  await shot('table');
  await inspect();
  const sequence=['components','centers','direct','bank','combo','kick','velocity','drive','fit','transfer','adjust','ready'];
  for(const [i,name] of sequence.entries()){
    await go(name);
    assert.equal(await q('.exec-bar').getAttribute('data-operations'),String(i+2));
    assert.equal(await q('.billiards .listing .on').count(),1);
    assert.equal(await stage.getAttribute('data-result'),'');
    const path=await q('.exec-path').textContent();
    if(name==='components')assert.match(path,/play › connectedComponentsWithStats/);
    if(name==='centers')assert.match(path,/play › F ×4/);
    if(name==='bank'){
      await shot('bank');
      assert.match(path,/play › B/);assert.match(await text(),/4 candidates/);
      await q('.bill-link').click();
      const code=await q('.bill-text code').allTextContents();
      assert.equal(createHash('sha256').update(code.join('\n')).digest('hex'),upstream['solution.py']);
      assert.equal(await q('.bill-text mark').textContent(),code[4].slice(211,380));
      await shot('original');
      for(const file of Object.keys(upstream)){
        await q('.bill-buttons select').selectOption(file);
        const bytes=(await q('.bill-text code').allTextContents()).join('\n');
        assert.equal(createHash('sha256').update(bytes).digest('hex'),upstream[file]);
      }
      await mode('trace');
    }
    if(name==='velocity')assert.match(await text(),/Bank .*\(-0.174784, 1.497707\)/);
    if(name==='fit')assert.match(path,/stroke › reach.find/);
    if(name==='adjust')assert.match(path,/stroke › reach.adjust/);
  }
  await go('step');
  assert.equal((await state()).tick,'1');
  const first=await text();
  assert.match(first,/N·m/);assert.match(await q('.exec-path').textContent(),/robot.execute › mj_step/);
  assert.match(await q('.bill-feedback').getAttribute('aria-label'),/J7/);
  await step.click();await q('.billiards[data-tick="2"]').waitFor();
  assert.notEqual(await text(),first);
  // Pause must keep the scene and selected expression still.
  await q('.billiards .toggle').click();
  await page.waitForFunction(()=>+document.querySelector('.billiards').dataset.tick>100);
  await q('.billiards .toggle').click();
  const saved=await state();await page.waitForTimeout(190);
  assert.deepEqual(await state(),saved);
  await q('.bill-strike').click();await wait('contact');
  assert.equal((await state()).tick,'7764');assert.match(await text(),/tip ↔ white/);
  await shot('strike');
  await q('.billiards .enlarge').click();
  await q('.bench.expanded').waitFor();
  await page.keyboard.press('Escape');assert.equal(await q('.bench.expanded').count(),0);
  for(const name of ['top','follow','orbit','wide','rgb','auto']){
    await camera.selectOption(name);
    if(name==='rgb'){
      assert.match(await q('.bill-view-label').textContent(),/Initial RGB/);
      assert.equal(await q('.bill-feedback').isVisible(),false);
    }
    if(name==='follow'||name==='top')await shot(name);
  }
  if(process.env.BILLIARDS_RENDER){
    const box=await q('.bill-gl').boundingBox();
    await page.mouse.move(box.x+box.width*.4,box.y+box.height*.4);
    await page.mouse.down();
    await page.mouse.move(box.x+box.width*.54,box.y+box.height*.58,{steps:5});
    await page.mouse.up();assert.equal(await camera.inputValue(),'orbit');
    await camera.selectOption('auto');
  }
  await step.click();await wait('step');assert.equal((await state()).tick,'7765');
  await done();assert.equal((await state()).tick,'18800');
  assert.equal(await stage.getAttribute('data-result'),'ok');
  assert.match(await text(),/Success · Sunk red/);
  await shot('finished');
  await q('.billiards .exec-button').click();
  const list=q('.billiards .exec-list ol button');
  assert.equal(await list.count(),+(await state()).position);
  assert.match(await list.allTextContents().then(a=>a.join(' ')),/white ↔ red · 4.2265 s/);
  await list.nth(4).click();await wait('bank');
  assert.equal(await stage.getAttribute('data-result'),'');
  await q('.bill-strike').click();await wait('contact');assert.equal((await state()).tick,'7764');
  await done();
  await choose('dense');
  for(const name of sequence.slice(0,5))await go(name);
  assert.match(await text(),/26 candidates/);
  assert.match(await q('.exec-path').textContent(),/play › H › R/);
  await shot('combo');
  await q('.bill-strike').click();await wait('contact');
  assert.equal((await state()).tick,'7819');
  await shot('dense');
  for(const w of [1024,940,824,760,480,430,390,360,320,1360]){
    await fits(w);if(w===390||w===824)await shot('width'+w);
  }
  await done();assert.equal(await stage.getAttribute('data-result'),'ok');
  const labels=await q('.bill-history option').allTextContents();
  assert.ok(labels.some(v=>v.includes('white ↔ yellow 2')));
  assert.ok(labels.some(v=>v.includes('red ↔ yellow 2')));
  assert.ok(!labels.some(v=>v.includes('white ↔ red')));
  const index=labels.findIndex(v=>v.includes('red ↔ yellow 2'));
  await q('.bill-history').selectOption({index});await wait('contact');
  assert.equal((await state()).tick,'8430');
  await discrepancies();
  await choose('center');
  await seed.fill('918240604');await seed.press('Enter');
  await page.waitForFunction(()=>document.querySelector('.billiards .watch output').textContent.includes('918240604'));
  await done();assert.equal(await stage.getAttribute('data-result'),'miss');
  assert.match(await text(),/Sunk white \+ red/);
  await reset();
  assert.equal((await state()).tick,'0');
  await mode('guide');assert.match(await q('.bill-guide').textContent(),/Joint feedback/);
  await fits(390);await mode('raw');await fits(320);await mode('trace');
  // Resetting or switching while a long jump is in flight must discard the old reply.
  await q('.bill-end').click();await q('.bill-seed button:last-child').click();
  await page.waitForFunction(()=>document.querySelector('.billiards .watch output').textContent.includes('918240605'));
  assert.equal((await state()).operation,'layout');
  await q('.lab-tabs a[href="#commands"]').click();
  await bench.waitFor({state:'detached'});
  assert.equal(new URL(page.url()).searchParams.has('group'),false);
  assert.equal(new URL(page.url()).searchParams.has('seed'),false);
  await page.goto(origin+'/?lang=zh&group=dense&seed=918240612#billiards');
  await wait('layout',60000);
  assert.equal(await group.inputValue(),'dense');assert.match(await q('.billiards .sport-picker option:checked,.billiards .bill-title').textContent(),/台球/);
  await inspect();await done();
  assert.match(await text(),/成功 · 落袋 红球/);await shot('zh');
  await fits(390);await fits(1360);
  assert.ok(!monitor.some(url=>url.includes('/tools/')||url.includes('native.json')||url.includes('browser.json')));
  assert.deepEqual(errors,[]);
  console.log('Pass',process.env.BILLIARDS_RENDER?'WebGL 2':'overhead',Object.keys(upstream).length,'source files, Full/Dense/Center, EN + 中文, 320–1360');
}catch(e){
  console.error(page.url());
  if(await bench.isVisible().catch(()=>false)){
    console.error(await state().catch(()=>null),await text().catch(()=>null));
    await shot('error').catch(()=>{});
  }
  throw e;
}finally{await close()}
