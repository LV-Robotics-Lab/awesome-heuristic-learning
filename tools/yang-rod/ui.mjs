// End-to-end checks use the gallery page, its worker and its served source.
// Launch a fresh, unauthenticated Chromium context with loopback requests only.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const base=new URL(process.argv[2]||'http://127.0.0.1:4176/');
if(!['127.0.0.1','localhost'].includes(base.hostname))throw Error('Loopback previews only');
const snapshot=process.env.ROD_SNAPSHOTS;
if(snapshot)mkdirSync(snapshot,{recursive:true});
const metrics=JSON.parse(readFileSync(new URL('./metrics.json',import.meta.url)));
const table=readFileSync(new URL('./results.csv',import.meta.url),'utf8').trim().split('\n');
const keys=table.shift().split(',');
const expected=table.map(s=>Object.fromEntries(s.split(',').map((v,i)=>[keys[i],v])));
const source=readFileSync(new URL('../../docs/lab/yang-rod/solver.js',import.meta.url),'utf8').split('\n');
const browser=await chromium.launch({channel:process.env.ROD_BROWSER||'chrome',headless:true,
  args:['--renderer-process-limit=1','--num-raster-threads=1','--disable-background-networking']});
const summary={browser:browser.version(),viewports:[],worker:[],branches:[],checks:[]};
const near=(a,b,threshold=1e-9)=>assert.ok(Math.abs(a-b)<threshold,String(a)+' vs '+b);
try{
  const context=await browser.newContext({reducedMotion:'reduce',viewport:{width:1440,height:1000},serviceWorkers:'block'});
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(10000);
  let tamper=false;
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==base.origin)return route.abort();
    if(tamper&&url.pathname.endsWith('/yang-rod/aluminum.bin')){
      const file=readFileSync(new URL('../../docs/lab/yang-rod/aluminum.bin',import.meta.url));
      file[1]^=4;
      return route.fulfill({body:file,contentType:'application/octet-stream'});
    }
    return route.continue();
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',msg=>{
    if(msg.type()==='error'&&!tamper&&msg.text().includes('yang-rod'))errors.push(msg.text());
  });
  const el=s=>page.locator(s),text=s=>el(s).textContent(),click=s=>el(s).click();
  const visible=s=>el(s).waitFor({state:'visible'});
  const status=()=>el('.bench').evaluate(x=>({...x.dataset}));
  const capture=async(name,target='.bench')=>{
    if(snapshot)await el(target).screenshot({path:join(snapshot,name+'.png'),animations:'disabled'});
  };
  const ready=async(params='')=>{
    await page.goto('about:blank');
    await page.goto(new URL((params?'?'+params:'')+'#yang-rod',base).href,{waitUntil:'domcontentloaded'});
    await visible('.bench.yang-rod[data-ready="true"]');
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await el('.lab-tabs [aria-current]').evaluate(e=>e.hash),'#battery53');
    assert.equal(await el('.measure-picker').inputValue(),'yang-rod');
    assert.equal((await status()).playing,'false');
  };
  const layout=async(stage='main')=>{
    const problems=await page.evaluate(()=>{
      const targets=['.stage-head','.measure','.rv-main','.yr-head','.yr-legend','.yr-laws','.yr-tools',
        '.yr-tuning','.yr-credit','.yr-sheet','.yr-table','.yr-rig button','.editor-head',
        '.tools','.exec-view','.scrollcode','.rv-row button','.yr-buttons','.rv-raw','.rv-guide'];
      const bad=[];
      for(const query of targets)for(const x of document.querySelectorAll('.bench '+query)){
        if(x.clientWidth&&x.scrollWidth>x.clientWidth+2)bad.push([query,x.clientWidth,x.scrollWidth]);
      }
      if(document.documentElement.scrollWidth>innerWidth+1)bad.push(['page',innerWidth,document.documentElement.scrollWidth]);
      for(const x of document.querySelectorAll('.bench .yr-work,.bench .yr-grapher')){
        if(x.clientHeight&&x.scrollHeight>x.clientHeight+2)bad.push(['height',x.clientHeight,x.scrollHeight]);
      }
      return bad;
    });
    assert.deepEqual(problems,[],stage+' at '+page.viewportSize().width+' px '+JSON.stringify(problems));
  };
  const assertScore=async changed=>{
    const s=await status();
    assert.equal(s.done,'true');
    const match=expected.find(r=>r.changed===String(changed)&&r.trial===s.trial&&r.law===s.law&&r.hz===s.hz);
    near(+s.rmse,+match.native);
  };
  const runTo=async pos=>{
    await el('.rv-seek').fill(String(pos));
    assert.equal((await status()).sample,String(pos));
  };
  const results=async kind=>visible('.yr-sheet[data-kind="'+kind+'"][data-state="complete"]');
  const testScores=async()=>{
    await results('test');
    return page.locator('.yr-table tbody tr').evaluateAll(rows=>rows.map(row=>({
      law:row.dataset.row,rmse:Number(row.querySelector('td:last-child').title)})));
  };
  const closeSheet=()=>click('.yr-dismiss');
  const expectLaw=law=>click('button[data-law="'+law+'"]');

  for(const [width,lang]of [[1440,'en'],[1280,'zh'],[1024,'en'],[900,'zh'],[821,'en'],[820,'zh'],[768,'en'],
      [525,'en'],[420,'en'],[390,'zh'],[375,'en'],[360,'zh'],[320,'en'],[320,'zh']]){
    await page.setViewportSize({width,height:width<821?915:865});
    await ready('lang='+lang+'&rodAt=300');
    await assertScore(false);
    await layout('complete');
    assert.equal(await text('.yr-sensor output'),'42.04');
    assert.equal(await text('.yr-selected output'),'42.70');
    assert.equal(await text('.yr-other output'),'54.86');
    await capture('tc3-'+width+'-'+lang);
    await click('.yr-test');const scores=await testScores();
    await layout('score');
    for(const x of scores)near(x.rmse,metrics.full_rate[x.law].rmse_test);
    if(width===320||width===1440)await capture('test-'+width+'-'+lang);
    await page.keyboard.press('Escape');
    await el('.yr-sheet').waitFor({state:'hidden'});
    await click('.check-toggle');
    await visible('#run-checks');assert.ok((await text('#run-checks')).includes('194,400'));
    await page.keyboard.press('Escape');
    if(width===320||width===1440){
      await click('.yr-fit');await results('fit');await layout('fit');
      await capture('fit-'+width+'-'+lang);
      await closeSheet();
      await el('.yr-rate').selectOption('1');await expectLaw('constant');await assertScore(false);
      await layout('fixed 1 Hz');
      await click('.exec-button');await layout('calls');
      await click('.exec-button');
      await click('[data-version="raw"]');await layout('raw');
      await click('[data-version="guide"]');await layout('guide');
    }
    summary.viewports.push({width,lang});
  }
  await page.setViewportSize({width:1320,height:900});
  await ready();
  assert.equal((await status()).time,'0');
  assert.equal(await text('.yr-score output'),'—');
  const gotoTag=async tag=>{
    for(let i=0;i<32;i++){
      const s=await status();
      if(s.line===tag)return;
      await click('.step');
    }
    throw Error('Missing operation '+tag);
  };
  // The highlighted rows and the files tab must display the served statements.
  const view=await el('.rv-row').evaluateAll(rows=>rows.map(r=>({
    line:+r.querySelector('b').textContent,code:r.querySelector('code').textContent,tag:r.dataset.event})));
  assert.equal(new Set(view.map(v=>v.tag)).size,view.length);
  for(const row of view)assert.equal(source[row.line-1].trim(),row.code);
  await runTo(1000);
  await gotoTag('read');
  assert.equal(await text('.yr-selected output'),'—');
  assert.equal(await text('.yr-sensor output'),'—');
  await gotoTag('beta');
  for(const [model,branch]of [['none','none'],['constant','constant'],['proportional','beta']]){
    await expectLaw(model);
    const s=await status();
    assert.equal(s.line,branch);assert.equal(s.operations,'5');
    assert.ok(s.path.endsWith('propagate › coefficients'));
    assert.equal(await el('.rv-row.on').getAttribute('data-event'),branch);
    summary.branches.push({model,branch,path:s.path});
  }
  await gotoTag('prediction');
  assert.notEqual(await text('.yr-selected output'),'—');
  assert.equal(await text('.yr-sensor output'),'—');
  assert.equal(await text('.yr-score output'),'—');
  await gotoTag('cooling');
  assert.ok((await text('.yr-cooling')).includes('°C/s'));
  await capture('prediction');
  await gotoTag('truth');
  assert.notEqual(await text('.yr-sensor output'),'—');assert.equal(await text('.yr-score output'),'—');
  await gotoTag('rmse');assert.ok((await text('.yr-score output')).includes('°C'));
  await click('.step');
  assert.equal((await status()).operations,'31');
  await click('.exec-button');
  const calls=el('.exec-list li');
  assert.equal(await calls.count(),31);
  const sequence=await calls.locator('code').allTextContents();
  assert.equal(sequence.filter(v=>v.endsWith('boundary › transform')).length,2);
  const target=sequence.findLastIndex(v=>v.endsWith('boundary › transform'));
  await capture('call-history');
  await calls.nth(target).locator('button').click();
  const picked=await status();
  assert.equal(picked.line,'drive');
  assert.equal(+picked.operations,target+1);
  assert.equal(await text('.yr-sensor output'),'—');
  await click('.rv-row.on .statement');await visible('.rv-guide .rv-hot');
  await click('.rv-guide .rv-hot .yr-source:first-of-type');
  const hotLine=el('.rv-raw .rv-hot');
  assert.equal(await hotLine.locator('i').textContent(),picked.source);
  assert.equal(await hotLine.locator('code').textContent(),source[+picked.source-1]);
  await el('.rv-rawbar select').selectOption('fit.js');
  assert.ok((await text('.rv-raw pre')).includes('function fit('));
  await click('[data-version="trace"]');
  await click('.yr-forward');
  assert.equal((await status()).time,'200.2');
  await click('.rv-prev');
  assert.equal((await status()).time,'200');
  await click('.rv-end');await assertScore(false);
  summary.checks.push('line stepping','score timing','31 calls and operations','re-entry','source locations');

  await click('.yr-other');assert.equal((await status()).compare,'constant');
  assert.equal(await text('.yr-other output'),'48.31');
  await click('.yr-error');assert.equal(await text('.yr-sensor output'),'0');
  await click('[data-probe="0"]');assert.equal(await text('.yr-sensor output'),'82.34');
  assert.equal(await el('.yr-other').isVisible(),false);
  await click('[data-probe="5"]');assert.equal(await text('.yr-sensor output'),'13.68');
  await click('[data-probe="2"]');
  await capture('residual');await click('.yr-error');
  const chart=await el('.yr-plot').boundingBox();
  await page.mouse.move(chart.x+50,chart.y+50);
  await page.mouse.down();await page.mouse.move(chart.x+chart.width*.6,chart.y+50);await page.mouse.up();
  const time=Number((await status()).time);
  assert.ok(time>150&&time<200);
  await click('.rv-end');
  for(const hz of [1,5]){
    await el('.yr-rate').selectOption(String(hz));
    for(const law of ['none','proportional','constant']){
      await expectLaw(law);await assertScore(false);
      await el('.yr-coeff input').fill('-1');
      if(law!=='none')await el('.yr-loss input').fill('1.5');
      await assertScore(true);
      for(const name of ['50al1','75al3','100al2','100al3','100al1']){
        await el('.yr-run').selectOption(name);await assertScore(true);
      }
    }
    await page.waitForURL(url=>url.searchParams.has('rodTune')&&url.searchParams.get('rodModel')==='constant');
    await page.reload();await visible('.bench[data-ready="true"]');await assertScore(true);
    await click('.yr-restore');await assertScore(false);await expectLaw('proportional');
    await click('.yr-fit');await results('fit');
    const train=()=>el('.yr-table tr[data-row="constant"] td:last-child').getAttribute('title').then(Number);
    const a=await train();
    await click('.yr-wide');await results('fit');const b=await train();
    assert.equal(await el('.yr-sheet').getAttribute('data-wide'),'true');
    if(hz===5)assert.ok(a>b);
    await capture('wide-fit-'+hz);
    await click('.yr-apply');
    assert.equal((await status()).origin,'wide');
    await click('.yr-test');const out=await testScores();
    near(out[1].rmse,.489,.001);
    if(hz===5)assert.ok(out[2].rmse>4.21);
    summary.worker.push({hz,constantTrainLocal:a,constantTrainWide:b,heldOutWide:out});
    await closeSheet();await click('.yr-restore');
  }
  summary.checks.push('sensor choice','plot drag','residuals','slider edits','two rates','URL reload','fit and test workers');

  await click('.reset');
  await el('.speed select').selectOption('line');
  await click('.toggle');await visible('.bench[data-line="read"]');
  await click('.toggle');
  assert.equal((await status()).playing,'false');
  const paused=await status();
  await page.waitForTimeout(350);assert.equal((await status()).operations,paused.operations);
  await click('.reset');await el('.speed select').selectOption('60');
  await click('.toggle');await visible('.bench[data-playing="true"]');
  await page.waitForFunction(()=>+document.querySelector('.bench').dataset.time>5);
  await click('.rv-end');await assertScore(false);
  await click('.reset');await click('.toggle');
  await visible('.bench[data-done="true"]');await assertScore(false);
  await click('.enlarge');await visible('.bench.expanded');await layout('expanded');
  await page.keyboard.press('Escape');
  await el('.bench.expanded').waitFor({state:'detached'});
  summary.checks.push('timed step','pause','seek during play','continuous 300 seconds','expanded');

  await page.setViewportSize({width:375,height:820});
  await ready('lang=zh&rodTC=2&rodAt=36');
  await el('.measure-picker').selectOption('battery53');
  await visible('.battery53 .measure-picker');assert.ok(!page.url().includes('rodTC'));
  await visible('.battery53[data-ready="true"]');
  await capture('battery-picker');
  await page.setViewportSize({width:320,height:810});
  await capture('battery-tiny');
  await el('.measure-picker').selectOption('yang-rod');
  await visible('.yang-rod[data-ready="true"]');assert.equal((await status()).time,'0');
  await click('.yr-fit');await page.keyboard.press('Escape');
  assert.ok(await el('.yr-sheet').isHidden());
  await click('.yr-test');await results('test');await closeSheet();
  summary.checks.push('measurement navigation','cancel and restart');
  tamper=true;
  await page.reload();await visible('.rv-wait small');
  assert.match(await text('.rv-wait small'),/checksum mismatch/i);
  assert.equal((await status()).ready,'false');assert.ok(await el('.toggle').isDisabled());
  summary.checks.push('corrupt input rejected');
  assert.deepEqual(errors,[]);
  writeFileSync(new URL('./ui.json',import.meta.url),JSON.stringify(summary,null,2)+'\n');
  console.log(summary.viewports.length,'viewports and languages,',summary.checks.length,'interface checks passed.');
}finally{await browser.close()}
