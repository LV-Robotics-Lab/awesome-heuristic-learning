import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4214/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,headless:true});
try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400&&r.url().includes('/lab/flow/'))errors.push(r.url())});
  const q=s=>page.locator('.mx '+s);
  const ready=()=>q('.toggle:enabled').waitFor();
  const read=()=>q('.mx-read output').textContent();
  const finish=async()=>{
    await q('.mx-end').click();
    await page.waitForFunction(()=>document.querySelector('.mx:not(.playing) .step:disabled')&&
      document.querySelector('.mx .measure b')?.textContent==='400 / 400');
    return q('.mx-total b').allTextContents();
  };
  const fit=async(width,height,lang)=>{
    await page.setViewportSize({width,height});
    const bad=await page.locator('.bench.mx').evaluate(b=>{
      const errors=[];
      if(document.documentElement.scrollWidth>innerWidth+1)errors.push('document');
      for(const e of b.querySelectorAll('.stage-head,.editor-head,.mx-stage,.mx-read,.film-picker,.film-key,.mx-tank,.mx-head,.measure,.tools,.mx-body')){
        if(e.scrollWidth>e.clientWidth+1)errors.push(e.className+' w '+e.scrollWidth+'>'+e.clientWidth);
        if(!e.matches('.mx-body')&&e.scrollHeight>e.clientHeight+1)errors.push(e.className+' h '+e.scrollHeight+'>'+e.clientHeight);
      }
      const slots=Array.from(b.querySelectorAll('.film-picker,.mx-tank .mx-head,.mx-tank canvas,.film-key,.measure'),x=>x.getBoundingClientRect());
      if(slots.length!==7||slots.some((s,j)=>s.height<1||(j&&s.top<slots[j-1].bottom-.5)))errors.push('legend or scene overlap');
      if(Math.min(slots[2].height,slots[4].height)<60)errors.push('plate too short');
      return errors;
    });
    assert.deepEqual(bad,[],lang+' '+width+' × '+height+' '+bad);
  };
  for(const lang of ['en','zh']){
    await page.goto(new URL('?lang='+lang+'&fluid=film&jetRef=instant&jet=3#flow',base).href,{waitUntil:'domcontentloaded'});
    await ready();
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await q('.mx-kind').inputValue(),'film');
    assert.equal(await q('.jet-compare').inputValue(),'instant');
    assert.equal(await q('.film-picker [aria-pressed=true]').textContent(),'3');
    assert.deepEqual(await q('.mx-error b').allTextContents(),['0.1691','0.1691']);
    await q('[data-mode=paper]').click();
    assert.match(await q('.mx-paper a').first().getAttribute('href'),/#alg8$/);
    await q('[data-mode=guide]').click();
    assert.equal(await q('.mx-guide p').count(),15);
    for(let line=1;line<=15;line++){
      await q('.step').click();
      await page.waitForFunction(n=>parseInt(document.querySelector('.mx-read b').textContent.replace(/\D/g,''))===n,line);
      if(line===4)assert.match(await read(),/q\[2\] = \[.+\]/);
      if(line===14)assert.match(await read(),/u\[2\] = 0.0328$/);
    }
    assert.equal(await q('.measure b').textContent(),'1 / 400');
    assert.deepEqual(await finish(),['−0.456','−2.589']);
    assert.deepEqual(await q('.mx-error b').allTextContents(),['0.0319','0.2161']);
    await q('.statement').nth(3).click();
    const a=await read();
    assert.match(a,/q\[2\] = \[/);
    await q('[data-jet="5"]').click();
    assert.match(await read(),/q\[4\] = \[/);
    assert.notEqual(a,await read());
    assert.equal(new URL(page.url()).searchParams.get('jet'),'5');
    const canvas=q('canvas').first();
    await canvas.click({position:{x:36,y:33}});
    assert.equal(await q('.film-picker [aria-pressed=true]').textContent(),'1');
    for(let full=0;full<2;full++){
      if(full)await q('.enlarge').click();
      for(const [w,h] of [[320,616],[350,694],[375,812],[390,844],[414,896],[768,932],[820,740],[825,748],[944,820],[1140,704],[1280,876],[1500,924]]){
        await fit(w,h,lang);
      }
    }
    await page.keyboard.press('Escape');
    await q('.jet-seed').selectOption('2');
    await ready();
    assert.deepEqual(await finish(),['−0.286','−2.161']);
    await q('.jet-compare').selectOption('off');
    await ready();
    assert.deepEqual(await finish(),['−0.286','−2.201']);
    await page.locator('.check-toggle').click();
    assert.match(await page.locator('#check-title').textContent(),/8/);
    await page.locator('.check-toggle').click();
    await q('.reset').click();
    await ready();
    assert.equal(await q('.measure b').textContent(),'0 / 400');
    await q('.mx-kind').selectOption('mixing');
    await q('.mx-results').waitFor();
    for(const key of ['fluid','inlet','jetRef','jet'])assert.ok(!new URL(page.url()).searchParams.has(key));
    console.log(lang,'passed');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
