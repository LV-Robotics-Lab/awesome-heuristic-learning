import {start} from '../nero/chrome.mjs';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';

const root=process.env.KG_URL||'http://127.0.0.1:4325/';
const widths=[320,350,360,390,405,460,540,620,768,820,821,920,1080,1091,1365,1680];
const browser=await start(),errors=[],issues=[],counts={layouts:0};
try{
  const page=await browser.newPage({viewport:{width:1400,height:930},reducedMotion:'reduce'});
  page.on('pageerror',e=>{console.error(e.stack);errors.push(String(e))});
  page.on('response',r=>{if(r.url().includes('lab/kori-graphs/')&&r.status()>=400)errors.push(r.status()+' '+r.url())});
  page.setDefaultTimeout(14000);
  const panel=page.locator('.kori-graphs'),$=s=>panel.locator(s);
  const read=()=>panel.evaluate(e=>({...e.dataset}));
  const shot=async n=>{if(process.env.KG_SHOTS)await panel.screenshot({path:process.env.KG_SHOTS+'/'+n+'.png'})};
  const ready=async()=>{
    await page.waitForSelector('.kori-graphs[data-ready=true]');
    await page.waitForFunction(()=>[...document.querySelectorAll('.kg-modes output')].every(e=>e.textContent!=='…'));
  };
  const go=async params=>{
    await page.goto(root+'?'+params+'#kori-graphs');await ready();
    await page.evaluate(()=>document.fonts.ready);
  };
  const seek=i=>$('.rv-seek').evaluate((e,i)=>{e.value=i;e.dispatchEvent(new Event('input'))},i);
  async function layout(name,width){
    await page.setViewportSize({width,height:880});await page.waitForTimeout(100);
    const res=await panel.evaluate(e=>{
      const sel='.kg-panel,.kg-results,.kg-label,.kg-modes button,.kg-toolbar,.kg-bottom,.kg-info,.kg-stats section,.kg-focus,.kg-caption,.stage-head,.editor-head,.tools,.measure,.watch,.rv-statement code,.rv-statement small';
      const clipped=[...e.querySelectorAll(sel)].filter(x=>x.scrollWidth>x.clientWidth+2&&x.clientWidth>2).map(x=>x.className+' '+x.scrollWidth+'/'+x.clientWidth);
      const b=e.querySelector('.kg-canvas').getBoundingClientRect();
      const p=e.querySelector('.scrollcode').getBoundingClientRect();
      const h=e.querySelector('.listing .on')?.getBoundingClientRect();
      const aside=e.querySelector('.kg-info').getBoundingClientRect(),bar=e.querySelector('.kg-bottom').getBoundingClientRect();
      const head=e.querySelector('.stage-head').getBoundingClientRect(),top=e.querySelector('.kg-results').getBoundingClientRect();
      return {clipped,bounds:b.width>120&&b.height>120&&b.left>=-1&&b.right<=innerWidth+1&&
        (b.right<=aside.left+1||b.bottom<=aside.top+1)&&Math.max(b.bottom,aside.bottom)<=bar.top+1&&head.bottom<=top.top+1,
        visible:!!h&&h.bottom>p.top&&h.top<p.bottom};
    });
    if(res.clipped.length||!res.bounds||!res.visible){issues.push([name,width,res]);console.log('layout',name,width,res)}
    counts.layouts++;
  }
  const score=()=>$('.kg-stats section b').first().textContent();
  const mode=m=>$('[data-kg-mode="'+m+'"]').click();
  const done=async()=>{
    await $('.rv-end').click();
    const d=await read();
    assert.equal(d.done,'true');assert.equal(await score(),d.score);
    assert.equal(await $('.listing .on b').textContent(),d.line);
  };
  async function fullTrace(){
    await $('[data-view=lines]').click();await $('.reset').click();
    return panel.evaluate(bench=>{
      const $=s=>bench.querySelector(s),step=$('.step');
      const result={stops:0,decisions:0,updates:0,files:{}};
      let last=null,stepNo=-1;
      for(let i=0;i<12500;i++){
        const {line,file,cursor}=bench.dataset,row=$('.listing .on');
        if(row.dataset.pos!==line||row.dataset.source!==file)throw Error('source pointer');
        if(row.querySelector('output').textContent!==$('.watch output').textContent)throw Error('stale source value');
        const sig=$('.kg-canvas').dataset.signature;
        if(last&&sig!==last)result.updates++;
        if(+cursor!==stepNo){result.decisions++;stepNo=+cursor}
        result.files[file]=(result.files[file]||0)+1;
        result.stops++;last=sig;
        if(step.disabled)break;
        step.click();
      }
      if(!step.disabled)throw Error('unexpected trace length');
      return result;
    });
  }
  await go('kgCue=first');
  assert.equal(await $('.logistics-picker').inputValue(),'kori-graphs');
  assert.equal(await $('.kg-graph option').count(),78);
  assert.equal((await read()).graph,'queen12_12');
  assert.equal((await read()).score,'12');
  assert.equal(await $('.kg-chapter option').count(),4);
  await $('.kg-chapter').selectOption('2');await seek(310);
  assert.equal((await read()).phase,'3');assert.equal((await read()).cursor,'310');
  await shot('reflections');
  await $('.exec-button').click();
  assert.match(await $('.exec-list').innerText(),/Orbit/);
  await $('.exec-list button').first().click();
  assert.equal((await read()).line,'35');
  await $('.rv-location').click();assert.match(await $('.rv-hot').textContent(),/for/);
  await $('[data-version=guide]').click();assert.match(await $('.rv-guide').innerText(),/DSATUR/);
  await $('[data-version=trace]').click();
  counts.queen=await fullTrace();
  assert.equal(await score(),'12');
  await $('[data-view=steps]').click();
  for(const m of [0,1,6]){
    await mode(m);assert.equal((await read()).versionId,String(m));await done();
  }
  await $('.kg-seed').selectOption('353');await ready();assert.match(page.url(),/kgSeed=353/);
  await $('.kg-graph').selectOption('school1');await ready();
  await $('.kg-chapter').selectOption('1');await shot('school');
  await $('.kg-task').selectOption('clique');await ready();
  assert.equal((await read()).graph,'brock200_1');
  for(const m of [0,1,4,3]){
    await mode(m);assert.equal((await read()).versionId,String(m));await done();
  }
  counts.clique=await fullTrace();
  await $('[data-view=steps]').click();
  await $('.kg-graph').selectOption('queen12_12');await ready();
  assert.match(await $('.kg-ref').textContent(),/Extra/);
  assert.equal(await $('.kg-modes button span:last-child').first().textContent(),'—');
  await done();await shot('cross');
  await $('.enlarge').click();assert.equal(await page.locator('.kori-graphs.expanded').count(),1);await page.keyboard.press('Escape');
  for(const lang of ['en','zh']){
    await go('lang='+lang+'&kgTask=color&kgCue=first');await seek(310);
    for(const w of widths){await layout(lang+'-queen',w);if(w===360||w===1365)await shot(lang+'-queen-'+w)}
    await go('lang='+lang+'&kgTask=clique&kgCue=first');
    const n=await $('.kg-chapter option').count();
    await $('.kg-chapter').selectOption(String(n-2));
    for(const w of widths){await layout(lang+'-clique',w);if(w===360||w===1365)await shot(lang+'-clique-'+w)}
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  await go('kgTask=color&kgGraph=queen12_12&kgSeed=701&kgMode=6');
  await page.waitForFunction(()=>+document.querySelector('.kori-graphs.playing')?.dataset.cursor>=2);
  await $('.toggle').click();assert.equal(await $('.runstate').textContent(),'Paused');
  await $('.speed select').selectOption('4');await seek(320);await $('.toggle').click();
  await page.waitForSelector('.kori-graphs[data-done=true]');
  assert.equal(await score(),'12');counts.autoplay=true;
  if(await $('.logistics-picker option[value=kori-puzzle15]').count()){
    await $('.logistics-picker').selectOption('kori-puzzle15');
    await page.waitForFunction(()=>location.hash==='#kori-puzzle15'&&!location.search.includes('kg'));
    await page.waitForSelector('.kori-puzzle15[data-ready=true]');
    await page.locator('.logistics-picker').selectOption('kori-graphs');await ready();counts.roundTrip=true;
  }
  console.log(JSON.stringify({errors,issues,counts}));
  assert.deepEqual(errors,[]);assert.deepEqual(issues,[]);
  await writeFile(new URL('./ui.json',import.meta.url),JSON.stringify({chrome:browser.version(),...counts,widths,
    scope:'Live gallery in English and Chinese. All seven modes on queen12_12 and brock200_1. Complete selected decision traces in color mode 6 and clique mode 3, calls, source, explanation, keyboard controls, school1, cross-task queen graph, automatic playback and navigation.'},null,2)+'\n');
}finally{await browser.close()}
