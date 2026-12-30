// Chrome drives the gallery and the regular controls. No reference data
// is passed into the browser. The optional --network checks the two remote
// paths used on the public site instead of fulfilling the private cache.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {labels,sourceSpec} from '../../../docs/lab/cifar100/book/data.js';
import {weightDigest} from '../../../docs/lab/cifar100/book/core.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const [checkout,base='http://127.0.0.1:4198/',network]=process.argv.slice(2);
const hash=b=>createHash('sha256').update(b).digest('hex');
const dir=resolve(checkout,'cifar100/no-imports');
const load=file=>readFileSync(resolve(dir,file));
const rows=gunzipSync(load('results/predictions.csv.gz')).toString().trim().split(/\r?\n/);
const column=rows.shift().split(',').indexOf('rules');
const ref=rows.filter(row=>row.startsWith('test,')).map(row=>row.split(','));
assert.equal(hash(Buffer.from(ref.map(row=>+row[column]))),
  '8649b63df916bdd841c7a618a522ed38d9268b175be7f866e5d8eb772eeff5c6');
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true,
  args:['--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage({viewport:{width:1440,height:930},serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const take=x=>page.locator(x);
  for(const [file,path,digest] of [
    ['cifar-rules.bin','weights/rules',weightDigest],
    [sourceSpec.file,'native/rules.c',sourceSpec.digest]
  ]){
    const body=load(path);
    assert.equal(hash(body),digest);
    const url=new URL('media/sources/'+file,base);
    if(['localhost','127.0.0.1','[::1]'].includes(url.hostname))
      await page.route(url.href,r=>network==='--network'?r.fulfill({status:404,body:''}):
        r.fulfill({body,contentType:'application/octet-stream'}));
  }
  await page.goto(base+'#cifar100',{waitUntil:'domcontentloaded'});
  await take('.cr-end').waitFor({timeout:40000});
  assert.equal(await take('.cf-model').count(),0);
  assert.equal(await take('.cr-strip button[aria-pressed=true]').getAttribute('aria-label'),'#1 · forest');
  assert.match(await take('.cr-published').innerText(),/72\.07%/);
  assert.equal(await take('.cr-strip div button').count(),36);
  const input=await take('.cr-example canvas').evaluate(canvas=>canvas.toDataURL().split(',')[1]);
  if(await take('.bench.playing').count())await take('.toggle').click();
  await take('.reset').click();
  await take('.step').click();
  assert.match(await take('.exec-path').innerText(),/begin/);
  // Inspect each suspension with the page paused. A map may change only
  // when the corresponding computation has actually completed.
  assert.equal(await take('.cr-maps [data-line]').count(),0);
  const step=async line=>{
    await take('.step').click();
    assert.equal(await take('.cr').getAttribute('data-line'),String(line));
  };
  const first=take('.cr-maps canvas').first();
  const bytes=()=>first.evaluate(c=>c.toDataURL());
  await step(2);
  assert.equal(await take('.cr-maps [data-line]').count(),1);
  assert.equal(await bytes(),'data:image/png;base64,'+input);
  await step(3);
  for(const [i,n] of [32,46,64,90,126].entries()){
    await step(4);assert.equal(await first.evaluate(c=>c.width),n);
    const rgb=await bytes();await step(5);
    assert.equal(await first.evaluate(c=>c.width),272);
    const h=await bytes();assert.notEqual(h,rgb);
    await step(6);assert.notEqual(await bytes(),h);
    if(!i)assert.equal(await take('.cr-ranks').isVisible(),false);
  }
  await step(7);for(let i=0;i<7;i++)await step(8);
  await step(9);
  assert.match(await take('.cr-progress code').innerText(),/1 \/ 24/);
  assert.equal(await take('.cr-maps .computed').count(),0);
  await step(3);assert.equal(await take('.cr-maps [data-line]').count(),1);
  const stable=await bytes();
  await page.waitForTimeout(650);
  assert.equal(await bytes(),stable);
  assert.equal(await take('.cr').getAttribute('data-line'),'3');
  await take('.cr-end').click();
  assert.equal(await take('.cr').getAttribute('data-line'),'14');
  assert.equal(await take('.cr-rank span').first().textContent(),'forest');
  assert.equal(await take('.cr-rank code').first().textContent(),'81716');
  await take('.exec-button').click();
  assert.match(await take('.exec-list').innerText(),/propose ×64/);
  assert.match(await take('.exec-list').innerText(),/vote.*winner/);
  await take('.exec-button').click();

  await take('.cr-controls input').evaluate(el=>{el.value=288;el.dispatchEvent(new Event('input'))});
  await step(12);
  assert.match(await take('.measure').innerText(),/Leader/);
  await step(13);
  assert.match(await take('.measure').innerText(),/Leader/);
  await step(14);
  assert.match(await take('.measure').innerText(),/Result/);
  await take('.cr-inspect').click();
  await take('.cr-row').selectOption('64');
  assert.equal(await take('.cr-class').inputValue(),'33');
  assert.match(await take('.cr-eq').innerText(),/81713 \+ 3 = 81716$/);
  await take('.cr-class').selectOption('99');
  assert.match(await take('.cr-byte').innerText(),/^\[1616307, 1616308\)\s+02/);
  await take('.cr-class').selectOption('55');
  await take('.cr-row').selectOption('2');
  assert.match(await take('.cr-byte').innerText(),/^\[1612404, 1612406\)\s+80 0b · bit 7 → 10111$/);
  assert.equal(await take('.cr-options .picked').getAttribute('title'),'q[7]');
  const download=page.waitForEvent('download');
  await take('.cr-download').click();
  assert.equal(hash(readFileSync(await (await download).path())),weightDigest);
  await take('.cr-close').click();

  await take('[data-version=raw]').click();
  await page.waitForFunction(()=>document.querySelector('.compact').textContent.includes('void predict('));
  assert.equal(hash(await take('.compact').evaluate(el=>el.firstChild.textContent)),sourceSpec.digest);
  await take('[data-version=guide]').click();
  assert.equal(await take('.listing .comment').count(),14);
  await take('[data-version=trace]').click();

  const names=labels(false),ids=[];
  let correct=0;
  for(let i=0;i<36;i++){
    // Change the image and use the same finish button as a visitor.
    const [predicted,truth]=await page.evaluate(i=>{
      document.querySelectorAll('.cr-strip div button')[i].click();
      document.querySelector('.cr-end').click();
      return [document.querySelector('.cr-rank span').textContent,document.querySelector('.cr-example b').textContent];
    },i);
    const id=names.indexOf(predicted);
    assert.equal(id,+ref[i][column],'Reference mismatch at image '+i);
    assert.equal(names.indexOf(truth),+ref[i][2]);
    ids.push(id);
    if(predicted===truth)correct++;
  }
  assert.equal(correct,27);
  assert.equal(hash(Buffer.from(ids)),'cf4b2822af71605096f5d0f2dbb91153da079f1b3f299bceb457cc1939cacdaa');
  console.log('Chrome on images #0–35',JSON.stringify({matches:ids.length,correct,sha256:hash(Buffer.from(ids))}));

  const requests=[];
  const record=req=>{
    // Chromium may request the same site icon when the sample URL changes.
    if(req.method()==='GET'&&!req.postData()&&req.url()===new URL('assets/mark.svg?v=hl1',base).href)return;
    requests.push([req.method(),req.url()]);
  };
  page.on('request',record);
  await take('.cr-strip input').setInputFiles({name:'local.png',mimeType:'image/png',buffer:Buffer.from(input,'base64')});
  await page.waitForFunction(()=>document.querySelector('.cr-example b').textContent==='Local photo');
  await take('.cr-end').click();
  assert.equal(await take('.cr-rank code').first().innerText(),'81716');
  page.off('request',record);
  assert.deepEqual(requests,[]);
  await page.goto(base+'?lang=zh&example=0&rule=289&class=55&row=2#cifar100',{waitUntil:'domcontentloaded'});
  await take('.cr-sheet').waitFor({timeout:40000});
  assert.match(await take('.cr-byte').innerText(),/10111$/);
  await take('.cr-close').click();
  assert.equal(await take('.cr-rank span').first().textContent(),'桥');
  assert.equal(await take('.cr-example b').textContent(),'山');
  for(const width of [1440,1030,822,390,320]){
    await page.setViewportSize({width,height:930});
    const overflow=await page.evaluate(()=>['.bench','.stage-head','.cr','.cr-controls','.cr-top','.cr-ranks','.editor-head','.measure'].filter(q=>{
      const el=document.querySelector(q);
      return el.scrollWidth>el.clientWidth+1;
    }));
    assert.deepEqual(overflow,[],'Overflow at width '+width);
  }
  assert.deepEqual(errors,[]);
  console.log('Trace, source, signed cross-byte vote, local PNG, Chinese deep link and viewport checks passed.');
}finally{await browser.close()}
