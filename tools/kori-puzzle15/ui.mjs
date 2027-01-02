import {start} from '../nero/chrome.mjs';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const root=process.env.P15_URL||'http://127.0.0.1:4325/';
const widths=[320,360,390,430,460,540,620,768,820,821,920,1080,1365,1680];
const browser=await start(),problems=[],errors=[];
const counts={layouts:0};
try{
  const page=await browser.newPage({viewport:{width:1400,height:930},reducedMotion:'reduce'});
  page.on('pageerror',e=>{console.error(e.stack);errors.push(String(e))});
  page.on('response',r=>{if(r.url().includes('lab/kori-puzzle15/')&&r.status()>=400)errors.push(r.status()+' '+r.url())});
  page.setDefaultTimeout(12000);
  const panel=page.locator('.kori-puzzle15'),$=s=>panel.locator(s);
  const read=()=>panel.evaluate(e=>({...e.dataset}));
  const shot=async name=>{if(process.env.P15_SHOTS)await panel.screenshot({path:process.env.P15_SHOTS+'/'+name+'.png'})};
  const ready=async()=>{
    await page.waitForSelector('.kori-puzzle15[data-ready=true]');
    await page.waitForFunction(()=>[...document.querySelectorAll('.fp-variants output')].every(e=>e.textContent!=='…'));
  };
  const go=async params=>{
    await page.goto(root+'?'+params+'#kori-puzzle15');
    await ready();
    await page.evaluate(()=>document.fonts.ready);
  };
  const seek=i=>$('.rv-seek').evaluate((e,k)=>{e.value=k;e.dispatchEvent(new Event('input'))},i);
  const order=()=>$('.fp-tiles').evaluate(e=>e.getAttribute('aria-label').split(', ').map(Number));
  async function layout(name,width){
    await page.setViewportSize({width,height:880});
    await page.waitForTimeout(90);
    const res=await panel.evaluate(e=>{
      const sel='.fp-stage,.fp-controls,.fp-main,.fp-side,.fp-siblings button,.fp-metric-label,.fp-breakdown,.stage-head,.editor-head,.tools,.measure,.watch,.rv-statement code,.rv-statement small,.fp-move,.fp-viewcount,.fp-partitions button';
      const clipped=[...e.querySelectorAll(sel)].filter(x=>x.scrollWidth>x.clientWidth+2&&x.clientWidth>2).map(x=>x.className+' '+x.scrollWidth+'/'+x.clientWidth);
      const b=e.querySelector('.fp-tiles').getBoundingClientRect();
      const p=e.querySelector('.scrollcode').getBoundingClientRect();
      const h=e.querySelector('.listing .on')?.getBoundingClientRect();
      const aside=e.querySelector('.fp-side').getBoundingClientRect();
      const bar=e.querySelector('.fp-branch').getBoundingClientRect();
      const end=e.querySelector('.fp-viewcount').getBoundingClientRect();
      return {clipped,bounds:b.width>0&&b.height>0&&b.left>=-1&&b.right<=innerWidth+1&&b.right<=aside.left+1&&Math.max(b.bottom,end.bottom)<=bar.top+1,
        visible:!!h&&h.bottom>p.top&&h.top<p.bottom};
    });
    if(res.clipped.length||!res.bounds||!res.visible){problems.push([name,width,res]);console.log('layout',name,width,res)}
    counts.layouts++;
  }
  await go('p15Cue=first');
  assert.equal(await $('.logistics-picker').inputValue(),'kori-puzzle15');
  assert.equal(await $('.fp-case option').count(),100);
  assert.equal((await read()).expanded,'43583');
  assert.equal((await read()).steps,'57');
  assert.equal(await $('.fp-round option').count(),6);
  assert.equal(await $('.fp-partitions button').count(),6);
  const first=await order();
  await $('.fp-partitions button').nth(1).click();
  assert.equal(await $('.fp-partitions button').nth(1).getAttribute('aria-pressed'),'true');
  await $('.fp-partitions button').nth(1).click();
  await $('.fp-siblings button:enabled').first().click();
  assert.equal((await read()).mode,'lines');
  assert.equal(await $('.listing .on').getAttribute('data-pos'),'71');
  assert.notDeepEqual(await order(),first);
  await $('.exec-button').click();
  assert.match(await $('.exec-list').innerText(),/search/);
  await $('.exec-list button').first().click();
  assert.equal(await $('.listing .on').getAttribute('data-pos'),'57');
  assert.deepEqual(await order(),first);
  await $('.rv-location').click();
  assert.match(await $('.rv-hot').textContent(),/nbr/);
  await $('[data-version=guide]').click();assert.match(await $('.rv-guide').innerText(),/IDA/);
  await $('[data-version=trace]').click();
  await $('.reset').click();
  // Exercise the visible step button at every stop. Every tile swap, including
  // restoration after a recursive return, must correspond to the active line.
  counts.trace=await panel.evaluate(bench=>{
    const $=s=>bench.querySelector(s),read=()=>$('.fp-tiles').getAttribute('aria-label').split(', ').map(Number);
    const counts={stops:0,slides:0,restores:0,patternVisits:0};
    let before=read();
    for(let i=0;i<10000;i++){
      const row=$('.listing .on'),n=Number(row.dataset.pos),b=read(),g=Number(bench.dataset.depth);
      if(+bench.dataset.cursor!==i)throw Error('cursor '+i);
      const diff=b.flatMap((item,k)=>item===before[k]?[]:[k]);
      if(n===68||n===73){
        if(diff.length!==2||!diff.includes(b.indexOf(0))||!diff.includes(before.indexOf(0)))throw Error('swap '+i);
        const [a,c]=diff;
        if(Math.abs(a%4-c%4)+Math.abs((a>>2)-(c>>2))!==1||b[a]!==before[c]||b[c]!==before[a])throw Error('illegal move '+i);
        counts[n===68?'slides':'restores']++;
      }else if(diff.length)throw Error('unexpected tile change '+i+' at L'+n);
      if(row.dataset.source==='patterns.h')counts.patternVisits++;
      if(!$('.fp-bound').textContent.startsWith(g+' + '))throw Error('stale depth');
      if(row.querySelector('output').textContent!==$('.watch output').textContent)throw Error('stale value');
      before=b;counts.stops++;
      if($('.step').disabled)break;
      $('.step').click();
    }
    return counts;
  });
  assert.equal(counts.trace.slides,counts.trace.restores);
  assert.equal((await read()).done,'true');assert.deepEqual(await order(),first);
  await $('[data-play=moves]').click();
  counts.moves=await panel.evaluate(bench=>{
    const $=s=>bench.querySelector(s),read=()=>$('.fp-tiles').getAttribute('aria-label').split(', ').map(Number);
    let k=0,b=read();
    while(!$('.step').disabled&&k<60){
      $('.step').click();
      const next=read(),diff=next.map((item,i)=>Number(item!==b[i])).reduce((a,b)=>a+b,0);
      if(diff!==2||+bench.dataset.depth!==k+1)throw Error('move '+k);
      b=next;k++;
    }
    return k;
  });
  assert.equal(counts.moves,57);
  assert.deepEqual(await order(),Array.from({length:16},(_,i)=>i));
  await shot('goal');
  await $('.fp-siblings button').first().click();
  assert.equal((await read()).depth,'54');
  await $('.rv-prev').click();assert.equal((await read()).depth,'53');
  await $('.fp-round').selectOption('0');await $('.rv-end').click();
  assert.equal((await read()).limit,'47');
  assert.equal((await read()).status,'cut');
  await $('[data-v="1"]').click();assert.equal((await read()).steps,'-1');
  await $('.rv-end').click();assert.equal((await read()).status,'budget');
  await shot('cap');
  await $('[data-v="2"]').click();assert.equal((await read()).expanded,'912136');
  assert.equal(await $('.fp-partitions button').count(),2);
  await $('.fp-set').selectOption('generated');await ready();
  await $('.fp-case').selectOption('100');await ready();
  assert.match(page.url(),/p15Case=100/);
  await $('.enlarge').click();assert.equal(await page.locator('.kori-puzzle15.expanded').count(),1);await page.keyboard.press('Escape');
  for(const lang of ['en','zh']){
    await go('lang='+lang+'&p15Cue=first');
    await seek(10);
    for(const w of widths){await layout(lang+'-path',w);if(w===360||w===1365)await shot(lang+'-'+w)}
    await $('[data-v="1"]').click();await $('.rv-end').click();
    for(const w of widths){await layout(lang+'-limit',w);if(w===821)await shot(lang+'-limit')}
  }
  await page.emulateMedia({reducedMotion:'no-preference'});
  await go('p15Set=korf&p15Case=1&p15Mode=4');
  await $('.speed select').selectOption('4');
  await page.waitForFunction(()=>+document.querySelector('.kori-puzzle15.playing')?.dataset.depth>=2);
  await $('.toggle').click();assert.equal(await $('.runstate').textContent(),'Paused');
  await seek(50);await $('.toggle').click();
  await page.waitForSelector('.kori-puzzle15[data-done=true]');
  assert.equal((await read()).status,'goal');counts.autoplay=true;
  if(await $('.logistics-picker option[value=kori-shop]').count()){
    await $('.logistics-picker').selectOption('kori-shop');
    await page.waitForFunction(()=>location.hash==='#kori-shop'&&!location.search.includes('p15'));
    await page.waitForSelector('.kori-shop[data-ready=true]');
    await page.locator('.logistics-picker').selectOption('kori-puzzle15');await ready();
    counts.roundTrip=true;
  }
  console.log(JSON.stringify({errors,problems,counts}));
  assert.deepEqual(errors,[]);assert.deepEqual(problems,[]);
  await writeFile(new URL('./ui.json',import.meta.url),JSON.stringify({chrome:browser.version(),...counts,widths,
    scope:'English and Chinese layouts, all modes on Korf 1, threshold changes, history, budget exhaustion, sibling jumps, calls, guide, original source, all final-round source stops and all solution slides on Korf 1 mode 4, generated case 100, autoplay and navigation.'},null,2)+'\n');
}finally{await browser.close()}
