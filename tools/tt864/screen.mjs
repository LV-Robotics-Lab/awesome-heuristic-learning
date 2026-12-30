// UI checks for the released page or the local preview. Local testing can
// supply the two pinned source files. It never supplies an answer or action.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {mkdir} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base='http://127.0.0.1:4291/',source,out]=process.argv.slice(2);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--num-raster-threads=1','--enable-unsafe-swiftshader']});
const errors=[];
try{
  if(out)await mkdir(out,{recursive:true});
  const page=await browser.newPage({viewport:{width:1340,height:938}});
  page.setDefaultTimeout(25000);
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
  page.on('console',info=>{if(info.type()==='error')console.warn(info.text().slice(0,200))});
  if(new URL(base).hostname==='127.0.0.1'&&source)
    for(const file of ['controller.cpp','match_data.csv'])
      await page.route('**/media/sources/tiny-return/'+file,r=>r.fulfill({path:join(source,file)}));
  const q=sel=>page.locator(sel).first();
  const shot=async label=>{
    if(out)await q('.bench').screenshot({path:join(out,label+'.png')});
  };
  const step=async (op,row)=>{
    await q('.tt-player[data-step="'+op+'"]').waitFor();
    assert.equal(Number(await q('.listing .on b').textContent()),row);
    const el=await q('.tt-player').evaluate(p=>({...p.dataset}));
    console.log(el.index,el.step,'line',row,el.seen,'observations',el.ms+'ms',el.result);
    return el;
  };
  const resize=async width=>{
    await page.setViewportSize({width,height:width>820?938:1000});
    await page.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>res()))));
    const issues=await page.evaluate(()=>{
      const labels=[];
      const bounds=document.querySelector('.stage').getBoundingClientRect();
      const selectors=['.stage-head','.tt-top','.tt-bottom','.tt-player','.measure'];
      for(const s of selectors){
        const p=document.querySelector(s),a=p.getBoundingClientRect();
        if(p.scrollWidth>p.clientWidth+2||a.right>bounds.right+1||a.left<bounds.left-1)labels.push(s);
        if(s==='.tt-player')continue;
        const items=[...p.children].filter(n=>n.clientWidth).map(n=>n.getBoundingClientRect());
        for(let i=1;i<items.length;i++)if(items[i-1].right>items[i].left+1)labels.push(s+i);
      }
      if(document.documentElement.scrollWidth>innerWidth+1)labels.push('page');
      if(document.querySelector('.tt-scene canvas').clientHeight<175)labels.push('court');
      return labels;
    });
    assert.deepEqual(issues,[],width+': '+issues.join(', '));
  };
  const open=async (search='')=>{
    await page.goto(new URL(search+'#tiny-return',base).href,{waitUntil:'domcontentloaded'});
    await q('.tt-player').waitFor();
    assert.equal(await q('.sport-picker').inputValue(),'tiny-return');
    assert.equal(await page.locator('.tt-index option').count(),217);
  };
  await open();
  await page.waitForFunction(()=>document.querySelector('.tt-player')?.dataset.step==='test');
  await q('.toggle').click();
  await shot('first');
  await q('.tt-bounce').click();
  const bounce=await step('bounce',11);
  assert.equal(bounce.ms,'610');assert.equal(bounce.seen,'2');
  await shot('bounce');
  await q('.step').click();await step('meet',3);
  await q('[data-version=raw]').click();
  await q('.tt-line').waitFor();
  const marked=()=>q('.tt-line').textContent();
  assert((await marked()).length>10);
  const prior=await marked();
  await q('.step').click();assert.notEqual(await marked(),prior);
  await shot('source');
  await q('[data-version=trace]').click();
  await q('.tt-hit').click();assert.equal((await step('hit',15)).ms,'936');
  await shot('hit');
  await q('.tt-angle').selectOption('bat');await shot('bat');
  await q('.tt-angle').selectOption('top');await shot('top');
  await q('.tt-angle').selectOption('side');
  await q('.tt-end').click();assert.equal((await step('result',22)).result,'in');
  await shot('result');
  await q('.tt-index').selectOption('138');
  await q('.tt-end').click();const collision=await step('result',22);
  assert.equal(collision.result,'collision');
  await q('.tt-end').click();assert.equal((await step('result',22)).ms,'746');
  await q('.tt-end').click();assert.equal((await step('result',22)).ms,collision.ms);
  await q('.tt-index').selectOption('197');await q('.tt-end').click();
  assert.equal((await step('result',22)).result,'net');
  await q('.tt-set').selectOption('elite');
  assert.equal(await page.locator('.tt-index option').count(),393);
  await q('.tt-index').selectOption('258');await q('.tt-end').click();
  assert.equal((await step('result',22)).result,'miss');
  await q('[data-version=guide]').click();
  assert((await q('.guide-text').innerText()).length>32);
  for(const lang of ['en','zh']){
    await open('?lang='+lang+'&match=pro&shot=16');
    await q('.tt-hit').click();await step('hit',15);
    for(const width of [1440,1024,878,821,820,560,390,360,320]){
      await resize(width);
      if([320,390,878].includes(width))await shot(lang+width);
    }
    await q('.sport-picker').selectOption('billiards');
    await q('.billiards .sport-picker').waitFor();
    assert.equal(new URL(page.url()).searchParams.has('shot'),false);
    assert.equal(await q('.sport-picker').inputValue(),'billiards');
    await q('.sport-picker').selectOption('tiny-return');
    await q('.tt-player').waitFor();
  }
  assert.deepEqual(errors,[]);
  console.log('Passed both languages, 9 widths, 3 viewpoints, four outcomes and live source stepping.');
}finally{await browser.close()}
