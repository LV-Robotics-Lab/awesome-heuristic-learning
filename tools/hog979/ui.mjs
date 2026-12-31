// Full local page, live worker, genuine remote dependencies and an isolated Chrome profile.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {open} from './server.mjs';

const app=await open({w:1440,h:985}),{page,site,errors,external}=app;
const dir=process.argv[2]&&resolve(process.argv[2]);
if(dir)await mkdir(dir,{recursive:true});
page.setDefaultTimeout(11000);
const checks=[],sizes=[];
const click=s=>page.locator(s).click({timeout:7500});
const text=s=>page.locator(s).textContent();
const snap=async name=>{if(dir)await page.locator('.bench').screenshot({path:resolve(dir,name+'.png')})};
const wait=k=>page.locator('.hog979[data-op="'+k+'"]').waitFor({timeout:15000});
const op=()=>page.locator('.hog979').getAttribute('data-op');
const hero=()=>page.locator('.hg-ink').evaluate(c=>c.toDataURL());
const check=(name,data={})=>{checks.push({name,...data});console.log(name,JSON.stringify(data))};
const num=async(s,k)=>{
  await page.locator(s).fill(String(k));await page.locator(s).press('Enter');
};
async function fit(width){
  await page.setViewportSize({width,height:1000});await page.waitForTimeout(110);
  const info=await page.evaluate(()=>{
    const over=['.stage-head','.editor-head','.measure','.tools','.hg-top','.hg-tabs','.hg-pair',
      '.hg-label','.hg-meta','.hg-divider','.hg-tiles','.hg-task','.hg-hint','.hg-book',
      '.hg-w-head','.hg-write-pad','.hg-w-map','.hg-places','.hg-zoom','.hg-pack']
      .flatMap(s=>[...document.querySelectorAll('.hog979 '+s)]
        .filter(x=>x.clientWidth>0&&(x.scrollWidth-x.clientWidth>2||x.scrollHeight-x.clientHeight>2))
        .map(x=>[s,x.scrollWidth-x.clientWidth,x.scrollHeight-x.clientHeight]));
    return {lang:document.documentElement.lang,width:innerWidth,op:document.querySelector('.hog979').dataset.op,pane:document.querySelector('.hg-tabs button[aria-pressed=true]').className,over};
  });
  if(info.over.length)console.log('Layout',JSON.stringify(info));
  sizes.push(info);
}
async function load(path){
  await page.goto(site+path,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('.hog979[data-ready="true"], .rv-wait small'),
    null,{timeout:60000});
  if(await page.locator('.rv-wait small').count())throw Error(await text('.rv-wait'));
  await wait('input');
  assert.equal(await page.locator('.digit-picker').inputValue(),'hog979');
  assert.match(await page.locator('.lab-tabs a[aria-current]').getAttribute('href'),/#mnist$/);
}
async function enter(k){
  await click('.rv-row[data-key="'+k+'"] button');await wait(k);
}
async function finish(){await click('.rv-end');await wait('return')}
try{
  await page.emulateMedia({reducedMotion:'reduce'});
  await load('/?hogIndex=7#hog979');
  assert.equal(await text('.hg-answer'),'f → …');
  assert(await page.locator('.hg-scores').isHidden());
  assert.equal(await page.locator('.rv-row').count(),23);
  const input=await hero();
  await snap('input');
  await click('.step');await wait('axis');
  await click('.toggle');await wait('xy');await click('.toggle');
  const paused=await op();await page.waitForTimeout(1100);assert.equal(await op(),paused);
  check('pause and step',{paused});
  await enter('grad');
  assert.notEqual(await hero(),input);
  assert.match(await text('.exec-path'),/f › gradient/);
  await snap('gradient');
  await click('.exec-button');await click('.exec-list li:nth-child(6) button');await wait('warp');
  assert.match(await text('.exec-path'),/affine_transform/);
  await click('.hg-raw');assert.equal(await hero(),input);await click('.hg-raw');
  await click('[data-version="raw"]');
  assert.match(await text('.rv-raw mark'),/^g\(X/);
  await click('[data-version="guide"]');
  assert.match(await text('.rv-guide .rv-hot'),/interpolation/);
  await click('[data-version="trace"]');
  await enter('project');await snap('projection');
  const before=await hero();
  await click('.hg-tile:nth-child(5)');assert.notEqual(await hero(),before);
  await page.locator('.hg-ink').press('ArrowDown');
  assert.equal(await page.locator('.hg-ink').getAttribute('aria-valuenow'),'21');
  assert.equal(await text('.hg-answer'),'f → …');
  await enter('features');await snap('features');
  assert(await page.locator('.hg-scores').isHidden());
  await click('.step');await wait('scores');
  assert.equal(await text('.hg-answer'),'f → …');
  assert.equal(await page.locator('.hg-scores button').count(),10);
  assert.equal(await text('.hg-scores button:last-child output'),'87.440');
  await click('.step');await wait('winner');
  assert.equal(await text('.hg-answer'),'f → …');
  await finish();
  assert.equal(await text('.hg-answer'),'f → 9  ✓');
  await snap('return');check('call revisit, original, explained, window, score and result',{image:7,score:87.440});
  await click('.hg-params');
  await num('.hg-slot',2879);
  assert.match(await text('.hg-formula'),/^W\[2879\] = .* \/\/ 81 % 3/);
  assert.match(await text('.hg-address'),/915/);
  // The first quote escape occupies two source bytes and one ordinal.
  await num('.hg-slot',30);
  assert.match(await text('.hg-address'),/361…362/);
  await click('.hg-address');assert.equal((await text('.rv-raw mark')).trim(),'5c 22');
  const bytes=await page.locator('.rv-raw .rv-srcrow code').allTextContents();
  const raw=Buffer.from(bytes.join('0a ').replace(/\s/g,''),'hex');
  assert.equal(raw.length,979);
  assert.equal(createHash('sha256').update(raw).digest('hex'),'e0af3ac5771b98185bedc0fee6ad09cd9164db913cdfefb34757d9d934d90312');
  await click('.hg-trit:nth-child(5)');
  assert.equal(await page.locator('.hg-slot').inputValue(),'2334');
  await click('[data-version="trace"]');
  await snap('weights');
  await fit(390);await fit(320);await snap('narrowWeights');
  await click('.hg-trace');await fit(320);
  check('2,880 weights, five trits, escaped ordinal and full-file digest');
  await click('.hg-miss');await finish();
  assert.equal(await page.locator('.hg-index').inputValue(),'320');
  assert.equal(await text('.hg-answer'),'f → 8 · label 9');
  await snap('narrowMiss');await fit(375);
  await click('.rv-prev');await wait('winner');assert.equal(await text('.hg-answer'),'f → …');
  await click('.reset');await wait('input');
  await click('.hg-params');await wait('weights');
  assert(await page.locator('.hg-book').isVisible());
  assert.equal(await text('.hg-answer'),'f → …');
  await click('.hg-trace');
  await num('.hg-index',902);await finish();assert.equal(await text('.hg-answer'),'f → 4  ✓');
  assert.match(await text('.hg-chart-info'),/0\.0043/);
  for(const width of [320,375,414,768,821,1024,1366])await fit(width);
  check('error, narrow win and reset',{error:320,near:902});
  const stations=await page.locator('.rv-row').evaluateAll(list=>list.map(r=>r.dataset.key));
  for(const k of stations){await enter(k);await fit(320)}
  await click('.check-toggle');assert.match(await text('#run-checks'),/9,870/);await click('.check-toggle');
  const nExternal=external.length,requests=[];
  const record=r=>requests.push({method:r.method(),url:r.url(),body:r.postData()});
  await page.context().setOffline(true);
  page.context().on('request',record);
  await click('.hg-write');
  await fit(320);await fit(390);await snap('write');
  await page.locator('.hg-pad').scrollIntoViewIfNeeded();
  const {x,y,width:w,height:h}=await page.locator('.hg-pad').boundingBox();
  await page.mouse.move(x+.52*w,y+.18*h);await page.mouse.down();
  await page.mouse.move(x+.46*w,y+.81*h,{steps:28});await page.mouse.up();
  await click('.hg-apply');await finish();
  const drawn=await text('.hg-answer');assert.equal(drawn,'f → 1');
  await snap('own');
  const png=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=c.height=28;
    const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,28,28);
    g.lineWidth=3;g.strokeStyle='#fff';g.strokeRect(8,5,12,18);
    return c.toDataURL().split(',')[1];
  });
  await click('.hg-write');
  await page.locator('.hg-file').setInputFiles({name:'digit.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await wait('input');await finish();
  const file=await text('.hg-answer');assert.equal(file,'f → 0');
  page.context().off('request',record);
  assert.equal(external.length,nExternal);
  await page.context().setOffline(false);
  // Chromium can re-request the favicon after history.replaceState.
  for(const r of requests){
    assert.equal(r.method,'GET');assert.equal(r.body,null);
    assert.equal(new URL(r.url).origin,site);
    assert.equal(new URL(r.url).pathname,'/assets/mark.svg');
  }
  assert.equal(await page.locator('.hg-index').inputValue(),'');
  check('offline drawing and PNG',{drawn,file,extraRemoteRequests:0,faviconRequests:requests.length});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await load('/?lang=zh&hogIndex=359#hog979');
  await page.locator('.speed select').selectOption('4');
  await wait('return');
  assert.equal(await text('.hg-answer'),'f → 4 · 标签 9');
  await fit(320);await fit(390);await snap('zhMiss');
  await click('.hg-params');await fit(320);await fit(390);await snap('zhWeights');
  await fit(1220);await click('.hg-trace');await snap('zh');
  await click('.enlarge');assert(await page.locator('.hog979.expanded').count());
  await page.keyboard.press('Escape');assert.equal(await page.locator('.expanded').count(),0);
  const src=await page.locator('.original-link').getAttribute('href');
  assert.match(src,/e09413711f227d591508bc6e7f9ba263451959e7\/models\/mnist980_hog.py/);
  assert.deepEqual(errors,[]);
  const duringRun=errors.slice();
  for(const f of sizes)assert.deepEqual(f.over,[]);
  await page.locator('.digit-picker').selectOption('mnist');
  await page.waitForFunction(()=>location.hash==='#mnist'&&!document.querySelector('.hog979')
    &&!new URL(location.href).searchParams.has('hogIndex'));
  check('Chinese auto, expand, source, shared tab exit');
  const report={chrome:app.version,checks,sizes,errors:duringRun};
  if(dir)await writeFile(resolve(dir,'ui.json'),JSON.stringify(report,null,2)+'\n');
}catch(err){
  console.log('At',page.url(),await page.evaluate(()=>document.querySelector('.hog979')?.dataset?.op).catch(()=>null),errors);
  if(await page.locator('.hog979').count())await snap('failure').catch(()=>{});throw err;
}finally{await app.close()}
