/** Integrated UI regression. A new disposable browser only. Network requests
 * for the classifiers go directly to the hash-pinned author URLs. */
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {raw,variants} from '../../docs/lab/ftlc/source.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const arg=k=>process.argv.includes(k)?process.argv[process.argv.indexOf(k)+1]:null;
const host=new URL(arg('--url')||'http://127.0.0.1:4308/');
assert.ok(['127.0.0.1','localhost','[::1]'].includes(host.hostname));
const mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',folder=arg('--screenshots');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||(existsSync(mac)?mac:undefined),
  args:['--disable-default-apps','--disable-sync','--disable-extensions','--disable-background-networking',
    '--disable-component-update','--disable-gpu','--renderer-process-limit=1']});
try{
  const page=await browser.newPage({viewport:{width:1360,height:980},reducedMotion:'reduce'});
  const errors=[],sent=[],models=[];
  let reject=false;
  page.setDefaultTimeout(12500);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))sent.push(r.method())});
  await page.route(/^https:/,route=>{
    const req=route.request(),url=req.url();
    if(url.startsWith(raw)){
      assert.equal(req.method(),'GET');
      assert.ok(!req.headers().cookie&&!req.headers().referer);
      const path=url.slice(raw.length);models.push(path);
      assert.ok(['stroke/classifier.c','jointspin/classifier.c','web/classifier.wasm','web/jointspin.wasm'].includes(path));
      if(reject&&path.endsWith('.wasm'))return route.fulfill({status:200,body:Buffer.alloc(variants.stroke.length)});
      return route.continue();
    }
    if(url.startsWith('https://storage.googleapis.com/')||url.startsWith('https://raw.githubusercontent.com/fgnt/mnist/'))return route.continue();
    return route.abort();
  });
  const app=page.locator('.ftlc'),s=x=>app.locator(x),txt=x=>s(x).textContent();
  const attr=x=>app.getAttribute('data-ft-'+x);
  async function open(query,model='stroke'){
    await page.goto(new URL('?'+query+'#ftlc',host).href,{waitUntil:'domcontentloaded'});
    if(!reject)await ready(model);
  }
  async function ready(model){
    await page.waitForSelector('.ftlc[data-ft-model="'+model+'"][data-cursor="-1"]',{timeout:65000});
    assert.equal(await txt('.ft-result'),'f → —');
  }
  async function at(n,pos){
    await page.waitForSelector('.ftlc[data-cursor="'+n+'"][data-ft-pos="'+pos+'"]');
    assert.equal(await s('.rv-row.on').getAttribute('data-pos'),String(pos));
    assert.equal(await attr('label')!=='',pos===6);
  }
  const step=async(n,pos)=>{await s('.step').click();await at(n,pos)};
  async function seek(n,pos){
    await s('.rv-seek').evaluate((el,k)=>{el.value=k;el.dispatchEvent(new Event('input',{bubbles:true}))},n);
    await at(n,pos);
  }
  async function finish(label){
    await s('.rv-end').click();
    await page.waitForSelector('.ftlc[data-done="true"]');
    if(label!=null)assert.equal(await attr('label'),String(label));
  }
  async function snap(name){if(folder)await app.screenshot({path:folder+'/'+name+'.png',animations:'disabled'})}
  async function pane(i){await s('[data-pane="'+i+'"]').click();await s('[data-tab="'+i+'"]').waitFor()}
  async function rawCheck(id){
    await s('[data-version="raw"]').click();await s('.rv-raw mark').waitFor();
    assert.equal(await s('.rv-raw select').inputValue(),'classifier.c');
    const code=await s('.rv-srcrow code').evaluateAll(rows=>rows.map(e=>e.textContent).join('\n').trimEnd()+'\n');
    assert.equal(createHash('sha256').update(code).digest('hex'),variants[id].c);
    assert.equal(await txt('.rv-raw mark'),await txt('.rv-row.on code'));
    assert.ok([2,3].includes((await txt('.ft-live-byte')).length));
    assert.ok((await s('.rv-raw a').getAttribute('href')).endsWith('/'+id+'/classifier.c#L3'));
  }
  async function bounds(){
    const failures=await app.evaluate(el=>{
      return [...el.querySelectorAll('.ft-viz,.ft-top,.ft-ink,.ft-in,.ft-scores,.ft-tabs,.ft-row,.ft-write,.ft-params,.ft-tests,.stage-head,.editor-head,.tools,.measure')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.clientWidth,e.scrollWidth]);
    });
    assert.deepEqual(failures,[]);
  }
  await open('ftIndex=211');
  assert.deepEqual(models.slice().sort(),['stroke/classifier.c','web/classifier.wasm']);
  assert.equal(await attr('live'),'true');
  await step(0,1);await step(1,2);
  assert.match(await txt('.ft-xy'),/13\.84, 14\.19/);
  assert.match(await txt('.ft-skew'),/-0.284/);
  await step(2,3);
  assert.match(await txt('.ft-foot'),/754 → 728/);
  assert.equal(await attr('bin'),'');
  const pause=await app.getAttribute('data-cursor');await page.waitForTimeout(230);
  assert.equal(await app.getAttribute('data-cursor'),pause);
  await s('.exec-button').click();
  assert.match(await txt('.exec-list li:last-child code'),/f › cos ×3456/);
  await s('.exec-list li:nth-child(2) button').click();await at(1,2);
  await finish(3);await at(157,6);await bounds();await snap('single');
  await seek(28,4);assert.equal(await attr('bin'),'127');await rawCheck('stroke');
  await step(29,4);assert.equal(await attr('bin'),'126');await snap('source');
  await s('[data-version="guide"]').click();assert.match(await txt('.rv-guide .rv-hot h4'),/§4/);
  await s('[data-version="trace"]').click();
  await pane(2);assert.equal(await txt('.ft-pack'),'6 / 384 B');
  await s('.ft-k').fill('0');assert.equal(await txt('.ft-params tbody tr:first-child td:last-child'),'—');
  await s('.ft-follow').click();assert.notEqual(await txt('.ft-params tbody tr:first-child td:last-child'),'—');
  await pane(0);await s('.ft-variant').selectOption('jointspin');await ready('jointspin');
  assert.equal(models.length,4);
  await finish(5);await at(648,6);
  const chosen=Number(await attr('plane'));await s('.ft-facing').click();
  assert.equal(await attr('plane'),String((chosen+1)%4));
  await seek(161,5);assert.equal(await attr('view'),'0');
  await step(162,1);assert.equal(await attr('view'),'1');assert.equal(await attr('bin'),'');
  assert.equal(await txt('.ft-xy'),'Center —');
  await seek(174,3);await snap('scanning');
  await seek(241,4);await rawCheck('jointspin');await s('[data-version="trace"]').click();
  await pane(2);await snap('params');await pane(0);
  await s('.ft-turn').selectOption('90');await ready('jointspin');
  await s('.ft-pivot').selectOption('14');await ready('jointspin');await finish(5);
  await pane(3);await s('[data-index="149"]').click();await ready('jointspin');await finish(8);
  await s('.ft-index').fill('259');await s('.ft-index').press('Enter');await ready('jointspin');await finish(9);
  await s('.reset').click();await ready('jointspin');await s('.toggle').click();await at(0,1);await s('.toggle').click();
  await page.waitForTimeout(600);await at(0,1);
  await pane(1);
  const box=await s('.ft-write canvas').boundingBox();
  for(const [u,v]of [[.3,.23],[.78,.23],[.48,.8]]){
    await page.mouse.move(box.x+u*box.width,box.y+v*box.height,{steps:4});
    if(u===.3)await page.mouse.down();
  }
  await page.mouse.up();await snap('drawing');
  await s('.ft-apply').click();await ready('jointspin');await finish();
  assert.match(await txt('.ft-from'),/Drawing/);
  await pane(1);await s('.ft-undo').click();assert.ok(await s('.ft-apply').isDisabled());
  const png=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=c.height=28;
    const ctx=c.getContext('2d');ctx.fillStyle='#000';ctx.fillRect(0,0,28,28);
    ctx.fillStyle='#fff';ctx.fillRect(12,4,4,20);return c.toDataURL().split(',')[1];
  });
  await s('.ft-file').setInputFiles({name:'local.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await ready('jointspin');await finish();assert.match(await txt('.ft-from'),/28 × 28/);
  await seek(1,2);assert.match(await txt('.ft-skew'),/20400/);
  assert.equal(models.length,4);assert.deepEqual(sent,[]);
  for(const [lang,key]of [['en','Single view'],['zh','单视角']]){
    await open('lang='+lang+'&ftlc=jointspin&ftIndex=259&ftPivot=14&ftTurn=180','jointspin');
    assert.ok((await txt('.ft-variant')).includes(key));await finish(9);
    for(const width of [320,390,720,840,1100,1360]){
      await page.setViewportSize({width,height:985});
      for(const n of [1,2,3,0]){await pane(n);await bounds()}
      if(width===320||width===1360)await snap(lang+'-'+width);
    }
  }
  await s('.digit-picker').selectOption('mnist');await page.waitForSelector('.hp-digit');
  const q=new URL(page.url()).searchParams;
  assert.ok(!['ftlc','ftIndex','ftTurn','ftPivot'].some(k=>q.has(k)));
  reject=true;await open('ftIndex=18');
  await s('.ft-retry').waitFor();assert.equal(await attr('model'),'');
  reject=false;await s('.ft-retry').click();await ready('stroke');await finish(3);
  assert.deepEqual(errors,[]);assert.deepEqual(sent,[]);
  console.log('Passed live, controls, score visibility, uploads, calls, source, tall and narrow layout, digest rejection and retry.');
}finally{await browser.close()}
