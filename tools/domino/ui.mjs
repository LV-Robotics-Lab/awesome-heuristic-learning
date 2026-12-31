// Use the normal viewer with no mocked assets or recorded outcomes.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const [site='http://127.0.0.1:4294/',language='en']=process.argv.slice(2);
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--renderer-process-limit=2','--num-raster-threads=1']});
try{
  const page=await browser.newPage({viewport:{width:1440,height:920},reducedMotion:'reduce'});
  page.setDefaultTimeout(90000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const root='.rv-bench.domino',board=page.locator(root);
  const wait=x=>page.waitForSelector(root+x);
  const find=s=>board.locator(s),click=s=>find(s).click();
  const step=async n=>{
    await click('.step');await wait('[data-position="'+n+'"]');
    assert.equal(await find('.rv-row.on').getAttribute('data-pos'),String(n));
    assert.doesNotMatch(await find('.watch output').innerText(),/undefined|NaN/);
  };
  const finish=async verdict=>{
    await click('.rv-end');await wait('[data-done="true"]');
    assert.equal(await board.getAttribute('data-verdict'),verdict);
    assert.doesNotMatch(await board.innerText(),/undefined|NaN/);
  };
  const url=new URL('?domino=50006#domino',site);
  if(language==='zh')url.searchParams.set('lang','zh');
  await page.goto(url.href);
  await wait('[data-position="16"]');
  assert.equal(await find('.dn-open').isDisabled(),true);
  for(const n of [3,4,5,6,7])await step(n);
  assert.equal(await board.getAttribute('data-tile'),'7');
  await click('.dn-open');
  assert.equal(await find('.dn-details tbody tr').count(),30);
  assert.equal(await find('.dn-details code').innerText(),"b'bMfyMTRHLRD[JS*jIRefRcRUPJdJ=S'");
  assert.match(await find('.dn-bar output').innerText(),/37\.272/);
  await find('.dn-choice').selectOption('1');
  await click('.dn-close');
  await step(8);
  assert.match(await find('.watch output').innerText(),/\(6, 0\.9952 rad\)/);
  assert.ok(Math.abs(Number(await board.getAttribute('data-turn'))-56.394675989)<1e-6);
  await click('.exec-button');
  assert.match(await find('.exec-list').innerText(),/n\.angle/);
  await click('.exec-button');
  await step(25);
  for(let k=1;k<=3;k++){
    await step(27);
    await wait('[data-frames="'+k+'/'+k+'"]');
  }
  await click('.exec-button');
  const trace=await find('.exec-list').innerText();
  for(const key of ['run[0]','run[1]','mj_step'])assert.ok(trace.includes(key),trace);
  await click('.exec-button');
  await step(28);
  await step(29);
  await finish('0/1');
  assert.equal(await board.getAttribute('data-frames'),'309/123');
  await click('.rv-prev');await click('[data-version=raw]');
  assert.match(await find('.rv-raw a').getAttribute('href'),/\/sim\.py#L29$/);
  await click('[data-version=trace]');
  await find('.dn-presets').selectOption('36009');await wait('[data-seed="36009"]');
  await finish('1/0');
  await find('.dn-seed').fill('65002');await click('.dn-go');await wait('[data-seed="65002"]');
  await finish('0/1');
  for(const width of [960,820,390,320]){
    await page.setViewportSize({width,height:900});
    for(const selector of ['.stage-head','.dn-toolbar','.rv-main','.measure','.editor-head']){
      assert.ok(await find(selector).evaluate(node=>node.scrollWidth<=node.clientWidth+1),width+' '+selector);
    }
  }
  await click('.dn-open');
  assert.ok(await find('.dn-details').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await click('.dn-close');
  await click('.dn-next');await wait('[data-seed="65003"][data-position="16"]');
  assert.equal(new URL(page.url()).searchParams.get('domino'),'65003');
  assert.equal(await board.getAttribute('data-tile'),'');
  assert.deepEqual(errors,[]);
  console.log(language,'passed',await browser.version());
}finally{await browser.close()}
