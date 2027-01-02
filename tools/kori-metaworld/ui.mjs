// End-to-end checks for the public gallery. BASE should include the trailing slash.
import {start} from '../nero/chrome.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await start();
const base=process.env.BASE||'http://127.0.0.1:4325/';
const trials=JSON.parse(readFileSync(new URL('./trace.json',import.meta.url))).rows;
const errors=[];
try{
  const page=await browser.newPage({viewport:{width:1370,height:970},reducedMotion:'reduce'});
  page.setDefaultTimeout(14000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.url().includes('/kori-metaworld/')&&r.status()>=400)errors.push(r.status()+' '+r.url())});
  const el=s=>page.locator('.bench.kori-metaworld '+s);
  const bench=page.locator('.bench.kori-metaworld');
  const ready=()=>page.waitForSelector('.kori-metaworld[data-ready="true"]:not([data-cursor="-1"]):not(.playing)');
  const open=async params=>{await page.goto(base+'?'+params+'#kori-metaworld');await ready()};
  const verify=async(row)=>{
    assert.equal(await el('.km-version').inputValue(),row.version);
    assert.equal(+await el('.km-seed').inputValue(),row.seed);
    assert.equal(await el('.km-task').inputValue(),row.task);
    assert.equal(await el('.km-now').getAttribute('data-pass'),String(row.final));
    assert.equal(await el('.km-final').getAttribute('data-pass'),String(row.last50));
    assert.equal(await el('.km-first output').textContent(),row.first?'#'+row.first:'—');
    assert.equal(await bench.getAttribute('data-km-cycle'),'500');
    assert.equal(await bench.getAttribute('data-km-stop'),'grade');
    assert.equal(+await bench.getAttribute('data-cursor'),row.events-1);
    assert.equal(await el('.rv-row.on').getAttribute('data-source'),'environment.js');
    assert.equal(await el('.rv-row.on code').textContent(),'const result=grade();');
  };
  const measure=async width=>{
    await page.setViewportSize({width,height:970});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const fit=await bench.evaluate(b=>{
      const boxes=['.stage-head','.rv-main','.km-head','.km-badges','.km-stats','.km-action','.km-jumps','.measure','.editor-head','.tools'];
      const overflow=boxes.filter(k=>{const x=b.querySelector(k);return x.scrollWidth>x.clientWidth+1});
      const canvas=b.querySelector('.km-view canvas');
      const ctx=canvas.getContext('webgl2');
      const sample=new Uint8Array(4);
      const colors=new Set();
      for(let x=1;x<11;x++)for(let y=1;y<10;y++){
        ctx.readPixels(canvas.width*x/11,canvas.height*y/10,1,1,ctx.RGBA,ctx.UNSIGNED_BYTE,sample);
        colors.add(sample.join());
      }
      return {overflow,colors:colors.size,w:canvas.clientWidth,h:canvas.clientHeight};
    });
    assert.deepEqual(fit.overflow,[],JSON.stringify({width,fit}));
    assert(fit.colors>5&&fit.w>230&&fit.h>225,JSON.stringify({width,fit}));
  };
  await open('kmTask=stick-push&kmSeed=10000&kmVersion=v1');
  assert.equal(await bench.getAttribute('data-km-stop'),'read');
  await el('.step').click();
  await page.waitForSelector('.kori-metaworld[data-cursor="1"]');
  assert.equal(await el('.rv-row.on').getAttribute('data-source'),'skills.py');
  await el('.rv-end').click();await ready();await verify(trials[1]);
  await el('.km-first').click();
  assert.equal(await bench.getAttribute('data-km-cycle'),'73');
  await el('.exec-button').click();
  assert((await el('.exec-list').innerText()).includes('tick › skills.get_action › expert.get_action'));
  await el('.exec-list button').filter({hasText:'tick › mj_step'}).click();
  assert.equal(await bench.getAttribute('data-km-stop'),'physics');
  await el('[data-version="raw"]').click();
  assert.equal(await el('.rv-raw select').inputValue(),'environment.js');
  assert((await el('.rv-srcrow.rv-hot').textContent()).includes('mj.mj_step'));
  await el('[data-version="guide"]').click();
  assert((await el('.rv-guide .rv-hot').innerText()).includes('12.5 ms'));
  await el('[data-version="trace"]').click();
  await el('.km-final').click();
  assert.equal(await bench.getAttribute('data-km-cycle'),'451');
  await el('.rv-row[data-source="skills.py"][data-number="38"]').click();
  assert.equal(await bench.getAttribute('data-km-stop'),'policy');
  await el('[data-version="raw"]').click();
  assert.equal(await el('.rv-raw select').inputValue(),'skills.py');
  assert((await el('.rv-srcrow.rv-hot').textContent()).includes('self.hold'));
  await el('[data-version="trace"]').click();
  for(const mode of ['arm','grip','top','work'])await el('.km-mode').selectOption(mode);
  for(const width of [320,375,520,820,821,970,1370])await measure(width);
  for(const row of trials){
    const key=row.task+' '+row.version+' '+row.seed;
    if(await el('.km-task').inputValue()!==row.task)await el('.km-task').selectOption(row.task);
    if(await el('.km-version').inputValue()!==row.version)await el('.km-version').selectOption(row.version);
    if(+await el('.km-seed').inputValue()!==row.seed)await el('.km-seed').selectOption(String(row.seed));
    await el('.rv-end').click();await ready();await verify(row);
    console.log(key,row.first,row.final,row.last50);
  }
  await el('.reset').click();await ready();
  assert.equal(await bench.getAttribute('data-cursor'),'0');
  assert.equal(await el('.km-now').textContent(),'—');
  await open('lang=zh&kmTask=stick-pull&kmSeed=60000&kmVersion=v5&kmCue=first');
  assert.equal(await bench.getAttribute('data-km-cycle'),'107');
  assert.equal(await el('.km-now').innerText(),'达标');
  for(const width of [320,390,821,1370])await measure(width);
  await open('kmTask=disassemble&kmVersion=v3&kmStep=41');
  assert.equal(await bench.getAttribute('data-km-cycle'),'41');
  await open('kmTask=assembly&kmCue=end');
  assert.equal(await bench.getAttribute('data-done'),'true');
  assert.deepEqual(errors,[]);
  console.log('Gallery checks passed in Chrome '+browser.version());
}finally{await browser.close()}
