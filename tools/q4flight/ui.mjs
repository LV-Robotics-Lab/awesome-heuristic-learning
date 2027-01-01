// Run against a private unmodified preview after applying hooks.patch.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {repo,sha,files} from '../../docs/lab/q4flight/pins.js';
const base=new URL(process.argv[2]||'http://127.0.0.1:4306/');
if(!['127.0.0.1','localhost'].includes(base.hostname))throw Error('Local previews only');
const browser=await chromium.launch({channel:process.env.Q4_BROWSER||'chrome',headless:true,
  args:['--renderer-process-limit=1','--num-raster-threads=1','--disable-background-networking','--enable-unsafe-swiftshader']});
const summary={browser:browser.version(),source:process.env.Q4_CHECKOUT?'verified local checkout':'public HTTPS',widths:[],runs:[]};
try{
  const context=await browser.newContext({reducedMotion:'reduce',viewport:{width:1440,height:980},serviceWorkers:'block'});
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(35000);
  let tamper=false;
  await context.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin===base.origin||url.protocol==='blob:')return r.continue();
    for(const head of ['https://raw.githubusercontent.com/'+repo+'/'+sha+'/','https://cdn.jsdelivr.net/gh/'+repo+'@'+sha+'/']){
      if(!url.href.startsWith(head))continue;
      const key=url.href.slice(head.length);
      if(!Object.hasOwn(files,key))break;
      if(tamper)return r.fulfill({contentType:'text/plain',headers:{'Access-Control-Allow-Origin':'*'},body:'invalid'});
      if(!process.env.Q4_CHECKOUT)return r.continue();
      const path=resolve(process.env.Q4_CHECKOUT,key);
      return r.fulfill({contentType:'text/plain',headers:{'Access-Control-Allow-Origin':'*'},body:readFileSync(path)});
    }
    return r.abort();
  });
  page.on('pageerror',e=>errors.push(e.message));
  const bench=page.locator('.bench.q4');
  const el=selector=>bench.locator(selector);
  const status=async()=>bench.evaluate(n=>({...n.dataset,readout:n.querySelector('.q4-status').innerText,
    gap:n.querySelector('.q4-gap').innerText,call:n.querySelector('.exec-path').innerText}));
  const ready=async()=>{
    await page.waitForFunction(()=>{
      const e=document.querySelector('.bench.q4');
      return (e?.dataset.ready==='true'&&e.dataset.pending==='false')||e?.querySelector('.rv-wait small');
    },null,{timeout:80000});
    const why=await el('.rv-wait small').allTextContents();
    if(why.length)throw Error(why.join(' / '));
  };
  const click=async s=>{await el(s).click();await ready()};
  const pick=async(s,v)=>{await el(s).selectOption(String(v));await ready()};
  const photo=async name=>{
    if(!process.env.Q4_SCREEN)return;
    mkdirSync(process.env.Q4_SCREEN,{recursive:true});
    await page.waitForTimeout(160);
    await bench.screenshot({path:resolve(process.env.Q4_SCREEN,name+'.png')});
  };
  const go=async url=>{
    await page.goto(new URL(url,base).href,{waitUntil:'domcontentloaded'});await ready();
  };
  const snapshot=async(name,outcome,when)=>{
    const s=await status();
    assert.equal(s.outcome,outcome,name+' '+JSON.stringify(s));
    if(when!==undefined)assert.ok(Math.abs(Number(s.time)-when)<1e-5,s.time);
    const row={name,ms:+s.time,gates:+s.passes,outcome:s.outcome,stop:s.line,active:s.activeLine,gap:s.gap};
    summary.runs.push(row);console.log(name,JSON.stringify(row));
  };
  const sizes=async language=>{
    for(const width of [1440,1024,830,768,390,375,320]){
      await page.setViewportSize({width,height:930});
      await page.waitForTimeout(80);
      const result=await bench.evaluate(b=>{
        const widths=['.stage-head','.q4-actions','.q4-gates','.q4-motors','.q4-cam','.measure','.editor-head','.tools','.q4-bottom','.q4-lens'];
        const overflow=widths.filter(s=>{const e=b.querySelector(s);return e.scrollWidth>e.clientWidth+2});
        const canvas=b.querySelector('.q4-sky canvas');
        return {width:innerWidth,overflow,screen:document.documentElement.scrollWidth,
          frame:[canvas.clientWidth,canvas.clientHeight],buffer:[canvas.width,canvas.height]};
      });
      console.log(language,width,result.frame,result.overflow);
      assert.equal(result.width,result.screen);
      assert.ok(result.frame.every(d=>d>200));
      summary.widths.push({language,...result});
      if([1440,830,375,320].includes(width))await photo(language+'-'+width);
    }
    await page.setViewportSize({width:1440,height:980});
  };

  await go('?q4At=0#q4flight');
  assert.equal((await status()).time,'0');
  await sizes('en');
  await click('.step');assert.equal((await status()).line,'c72');assert.equal((await status()).time,'0');
  await click('.q4-tick');assert.equal((await status()).time,'1');
  await click('.exec-button');
  const rows=el('.exec-list li button'),labels=await rows.allTextContents();
  const selected=labels.map((s,i)=>s.includes('mj_step')?i:-1).filter(i=>i>=0);
  assert.equal(selected.length,4);assert.ok(labels.some(s=>s.includes('reference')&&s.includes('clamp')));
  assert.ok(labels.some(s=>s.includes('allocate')&&s.includes('clamp')));
  for(let i=0;i<4;i++){
    if(i)await click('.exec-button');
    await rows.nth(selected[i]).click();
    const s=await status();assert.equal(s.line,'m105');assert.ok(Math.abs(+s.time-(i+1)*.25)<1e-8);
  }
  summary.cycle={stops:labels.length,mjStep:selected};
  await click('.rv-location');
  assert.equal((await status()).mode,'guide');
  await click('.rv-guide .rv-hot .q4-read:first-of-type');
  assert.equal((await status()).mode,'raw');
  assert.equal(await el('.rv-rawbar select').inputValue(),'src/sim/mujoco.ts');
  assert.match(await el('.rv-raw .rv-hot').textContent(),/mj\.mj_step/);
  assert.equal(await el('.rv-rawbar select option').count(),13);
  await click('[data-version="trace"]');
  await click('[data-gate="0"]');await snapshot('gate 1','',1144);
  await pick('.q4-mode','zero');await snapshot('no trim','contact',1117);
  assert.equal((await status()).line,'m137');await photo('no-trim');
  await pick('.q4-mode','tight');await snapshot('94 mm','contact',1088.75);
  await click('.rv-prev');await snapshot('before contact','',1088);
  await click('.q4-tick');await snapshot('next contact','contact',1088.75);
  await pick('.q4-mode','tuned');await snapshot('same tick tuned','',1089);
  await click('.q4-min');assert.equal((await status()).activeLine,'m128');await snapshot('gate 2','',2687);await photo('closest');
  assert.match((await status()).gap,/2\.929/);assert.equal(await el('.q4-lens').isVisible(),true);
  await click('.q4-back');assert.equal(await el('.q4-motors').isVisible(),true);
  await pick('.q4-cam select','ring');assert.equal(await el('.q4-map i:visible').count(),16);await photo('track');await click('.q4-home');
  await pick('.q4-seed','54');await click('.rv-end');await snapshot('seed 54','lap',24000);
  assert.equal((await status()).passes,'16');
  await pick('.q4-seed','');await snapshot('nominal finish','lap',24000);
  await click('.q4-fit');await el('.q4-report').waitFor();
  const trialOutput=await el('.q4-choices button').allTextContents();
  assert.deepEqual(trialOutput.map(s=>s.split(' · ')[1].split(' ')[0]),['-9.017','0.653','2.122','2.090']);
  await photo('refit');await click('.q4-choices button:last-child');
  await click('.rv-end');await snapshot('fourth raw trial','lap',24000);
  await click('.reset');await click('.toggle');
  await page.waitForFunction(()=>+document.querySelector('.q4').dataset.time>50);
  await el('.toggle').click();await ready();const s=await status();
  await page.waitForTimeout(250);assert.equal((await status()).time,s.time);
  await el('.enlarge').click();assert.equal(await page.locator('.q4.expanded').count(),1);
  await page.keyboard.press('Escape');assert.equal(await page.locator('.q4.expanded').count(),0);
  await el('.pool-scene select').selectOption('skydio');
  await page.locator('.bench.x2-flip[data-ready=true] .pool-scene select').waitFor();
  assert.equal(new URL(page.url()).hash,'#skydio');assert.ok(!page.url().includes('q4Mode'));
  await page.locator('.bench.x2-flip .pool-scene select').selectOption('q4flight');await ready();
  assert.equal(new URL(page.url()).hash,'#q4flight');
  await go('?lang=zh&q4At=2687&q4Cam=slot#q4flight');
  await sizes('zh');await snapshot('二号门','',2687);
  assert.match((await status()).gap,/门/);
  await page.locator('.check-toggle').click();assert.match(await page.locator('#run-checks').innerText(),/1,600/);
  await page.keyboard.press('Escape');
  for(const row of summary.widths)assert.deepEqual(row.overflow,[],JSON.stringify(row));
  // Exercise the normal autoplay route, including an impact at a fractional tick.
  await page.emulateMedia({reducedMotion:'no-preference'});
  await go('?q4Mode=tight#q4flight');
  await page.waitForFunction(()=>document.querySelector('.q4')?.dataset.outcome==='contact');
  await snapshot('autoplay 94 mm','contact',1088.75);
  assert.equal(await el('.rv-row.on').getAttribute('data-event'),'m137');
  tamper=true;await page.reload({waitUntil:'domcontentloaded'});
  await el('.rv-wait small').waitFor();
  assert.match(await el('.rv-wait small').textContent(),/digest mismatch/);
  assert.equal(await el('.toggle').isDisabled(),true);
  assert.deepEqual(errors,[]);summary.digestMismatchBlocked=true;
  if(process.argv[3])writeFileSync(process.argv[3],JSON.stringify(summary,null,2)+'\n');
}finally{await browser.close()}
