// Gallery integration, digest failure and post-load isolation tests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {launch,site} from './context.mjs';

const work=path.resolve(process.argv[2]),mirror=process.env.OCR_FIXTURES;
const {page,browser,ctx,errors}=await launch();
const blocked=[];
const shots=process.env.OCR_SCREENSHOTS;
let offline=false,corrupt=false;
try{
  if(mirror)await ctx.route(/^https:\/\/(raw\.githubusercontent\.com|huggingface\.co)\/.*/,r=>{
    const name=new URL(r.request().url()).pathname.split('/').at(-1);
    return r.fulfill({path:path.join(mirror,r.request().url().includes('/examples/')?'space':'upstream',name),
      headers:{'Access-Control-Allow-Origin':'*'}});
  });
  ctx.on('request',r=>{if(offline)blocked.push(new URL(r.url()).origin)});
  const $=s=>page.locator(s);
  const show=(s,v='visible')=>$(s).waitFor({state:v});
  const click=s=>$(s).click();
  const image=async name=>{
    if(shots)await $('.bench.ocr').screenshot({path:path.join(work,name+'.png')});
  };
  const tag=t=>show('.bench.ocr[data-operation="'+t+'"]');
  const value=s=>$(s).textContent();
  const position=async n=>show('.bench.ocr[data-position="'+n+'"]');
  const done=async()=>{
    await click('.oc-end');
    await show('.bench.ocr[data-state=done]');
  };
  const start=async sel=>{
    await click(sel);
    await tag('input');
  };
  async function stopRequests(){
    await page.waitForLoadState('networkidle');
    await ctx.setOffline(true);offline=true;
  }
  async function allowRequests(){
    offline=false;await ctx.setOffline(false);
  }
  async function fit(width){
    await page.setViewportSize({width,height:850});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const bounds=await page.evaluate(()=>{
      const bench=document.querySelector('.bench.ocr');
      return [document.documentElement.scrollWidth-innerWidth,bench.scrollWidth-bench.clientWidth,
        ...Array.from(bench.querySelectorAll('.stage-head,.oc-operation,.oc-visual,.measure,.editor-head,.tools')).map(e=>e.scrollWidth-e.clientWidth)];
    });
    assert(Math.max(...bounds)<=1,'Overflow at width '+width+' · '+bounds.join(','));
  }
  // The reader must refuse to start on a byte change, even at a valid URL.
  await ctx.route('**/lab/ocr/kernel.js',async r=>{
    if(!corrupt)return r.continue();
    const resp=await r.fetch(),bytes=Buffer.from(await resp.body());
    bytes[0]^=1;
    await r.fulfill({response:resp,body:bytes});
  });
  corrupt=true;
  await page.goto(new URL('#ocr',site).href);
  await show('.oc-status button');
  assert.match(await value('.oc-status span'),/SHA-256.*kernel\.js/);
  assert(await $('.oc-open').isDisabled());
  assert(await $('input[type=file]').isDisabled());
  assert(await $('.oc-print input').isDisabled());
  assert.equal(await $('iframe[sandbox="allow-scripts"]').count(),0);
  corrupt=false;
  await click('.oc-status button');
  await tag('input');
  const frame=$('iframe[sandbox="allow-scripts"]');
  assert.equal(await frame.count(),1);
  assert.match(await frame.getAttribute('srcdoc'),/connect-src 'none'/);
  const ws=page.workers().filter(w=>w.url().startsWith('blob:null/'));
  assert.equal(ws.length,1);
  assert(await ws[0].evaluate(async()=>{
    if(self.origin!=='null'||typeof WebSocket!=='undefined'||typeof XMLHttpRequest!=='undefined')return false;
    try{await fetch('https://ocr.invalid/unavailable');return false}
    catch(e){return e.message==='Offline runtime'}
  }));
  await stopRequests();
  const samples=await $('.oc-example option').count();
  assert.equal(samples,7);
  assert.equal(await $('.oc-results button').count(),0);
  await position(1);
  await click('.step');
  await position(2);
  await tag('otsu');
  await page.waitForTimeout(330);await position(2);
  assert.equal(await $('.oc-image').getAttribute('data-mask'),'true');
  await $('.speed select').selectOption('.5');
  await click('.toggle');await page.waitForFunction(()=>+document.querySelector(".bench.ocr").dataset.position>=5);await click('.toggle');
  const frozen=await $('.bench.ocr').getAttribute('data-position');
  await page.waitForTimeout(360);await position(frozen);
  assert.equal(await $('.oc-results button').count(),0);
  await start('.reset');
  for(let i=2;i<=17;i++){await click('.step');await position(i)}
  await tag('trial');
  assert.match(await value('.watch span'),/read\.py L124/);
  assert.equal(await $('.oc-scores button').count(),4);
  assert.equal(await $('.oc-results button').count(),0);
  await click('.oc-scores button:first-child');
  await page.waitForFunction(()=>/linear\[/.test(document.querySelector('.oc-weights pre').textContent));
  assert.equal(await $('.oc-source-header select').inputValue(),'han.npz');
  await $('.oc-indices input').nth(1).fill('24');
  await $('.oc-indices input').nth(1).press('Tab');
  await page.waitForFunction(()=>/linear\[24,/.test(document.querySelector('.oc-weights pre').textContent));
  await image('weights');
  await click('[data-version=guide]');
  assert.match(await value('.oc-focus strong'),/Test a split/);
  await click('[data-version=raw]');
  assert.equal(await $('.oc-source-header select').inputValue(),'read.py');
  assert.equal(await value('.oc-source .oc-active i'),'124');
  assert.equal(await $('.oc-source-header option').count(),9);
  await click('[data-version=trace]');
  await click('.exec-button');
  assert.equal(await $('.exec-list li').count(),17);
  assert.match(await value('.exec-list'),/Bank\.score/);
  await click('.exec-list li:nth-child(6) button');await position(6);
  await click('.step');await position(7);
  await done();
  await position(205);
  assert.equal(await $('.oc-results button').count(),4);
  assert.equal(await $('.oc-history option').count(),205);
  await image('mixed');
  await $('.oc-history').selectOption('21');
  await position(22);
  assert.equal(await $('.oc-results button').count(),0);
  assert.equal(await $('.oc-cost').getAttribute('data-update'),'true');
  await image('prefix');
  for(const w of [900,820,540,390,320,1440]){await fit(w);if(w===390)await image('mobile')}
  await done();await click('.oc-results button:first-child');await tag('kept');
  await $('.oc-example').selectOption('page2.png');await tag('input');await done();
  assert.equal(await $('.oc-results button').count(),9);
  await image('ticket');
  await $('.oc-example').selectOption('demo.png');await tag('input');
  await $('.oc-mode').selectOption('detect');await tag('input');await done();
  await tag('detected');
  assert.equal(await $('.oc-results button').count(),4);
  assert.equal(await $('.oc-scores button').count(),0);
  await $('.oc-mode').selectOption('line');await tag('input');
  await $('.oc-lang').selectOption('en');await tag('input');
  // Filenames are never shown or sent to the worker.
  const file=(buffer,name='unnamed-local-test.png')=>$('.stage-head input[type=file]').setInputFiles({
    name,buffer,mimeType:'image/png'});
  await file(Buffer.from('not an image'));
  await show('.oc-status:visible');
  assert.equal(await $('.oc-results button').count(),0);
  const picture=fs.readFileSync(path.join(work,'22.png'));
  await file(picture);await tag('input');await done();
  assert.equal(await $('.oc-results button').count(),1);
  const expected=JSON.parse(fs.readFileSync(path.join(work,'frames-22.json'))).last.data[0].text;
  assert.equal(await value('.oc-results button span'),expected);
  assert(!((await value('.bench.ocr')).includes('unnamed-local-test')));
  const jpeg=async width=>{
    const data=await page.evaluate(width=>{
      const c=document.createElement('canvas');c.width=width;c.height=112;
      const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,width,112);
      g.fillStyle='black';g.font='44px Arial, sans-serif';g.fillText('INVOICE',25,72);
      return c.toDataURL('image/jpeg',.97).split(',')[1];
    },width);
    await $('.stage-head input[type=file]').setInputFiles({name:'example.jpg',mimeType:'image/jpeg',buffer:Buffer.from(data,'base64')});
  };
  await jpeg(2410);await show('.oc-status:visible');
  assert.equal(await $('.oc-results button').count(),0);
  await jpeg(246);await tag('input');await done();
  assert.equal(await value('.oc-results button span'),'INVOICE');
  // Exercise trace truncation on a deliberately long image, without
  // assuming that every row or character on this extra page is correct.
  const longPage=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=524;c.height=988;
    const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
    g.fillStyle='black';g.font='27px Arial, sans-serif';
    for(let i=0;i<23;i++)g.fillText('OFFLINE READER '+(100+i),24,40+i*41);
    return c.toDataURL('image/png').split(',')[1];
  });
  await $('.oc-mode').selectOption('page');await tag('input');
  await file(Buffer.from(longPage,'base64'));await tag('input');await done();
  assert.equal(await $('.oc-history option').count(),721);
  assert.match(await value('.runstate'),/trace capped/);
  assert((await $('.oc-results button').count())>10);
  assert.equal(await $('.oc-scores button').count(),0);
  await $('.oc-example').selectOption('typed');await tag('input');
  await $('.oc-print input').fill('LAMPS');
  await start('.oc-print button');await done();
  assert.equal(await value('.oc-results button span'),'LAMPS');
  await image('print');
  await click('.check-toggle');
  assert.match(await value('#run-checks'),/9,143/);
  await click('.check-toggle');
  await click('.enlarge');await show('.bench.expanded');await page.keyboard.press('Escape');
  assert.equal(await $('.bench.expanded').count(),0);
  assert.deepEqual(blocked,[]);
  console.log('English UI passed. '+samples+' image options, manual pauses, calls, weights, source, reset, history and local input.');
  await allowRequests();
  await page.goto(new URL('?lang=zh#ocr',site).href);
  await tag('input');await stopRequests();
  await $('.oc-example').selectOption('crop2.png');await tag('input');await done();
  assert.equal(await $('.oc-results button').count(),1);
  await click('[data-version=guide]');
  assert.match(await value('.oc-guide'),/切分/);
  await fit(390);await image('zh');
  await fit(320);await fit(1440);
  await click('[data-version=trace]');
  await $('.oc-example').selectOption('page2.png');await tag('input');
  await $('.oc-example').selectOption('crop1.png');await tag('input');
  await done();
  assert.equal(await $('.oc-results button').count(),1);
  assert.deepEqual(blocked,[]);
  assert.deepEqual(errors,[]);
  console.log('Chinese UI passed. Source integrity failure blocked input. No post-load requests in either language.');
}finally{await browser.close()}
