// Smoke-test the integrated site including a failing baseline, previous
// states, source locations, version changes and the mobile Chinese page.
import {resolve} from 'node:path';
import {mkdirSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {launch} from './server.mjs';
import {variants,link} from '../../docs/lab/offline-browser/sources.js';
const dir=resolve(process.argv[2]),shots=process.env.HCU_SCREEN;
if(shots)mkdirSync(shots,{recursive:true});

await launch(dir,async(page,origin,version,requests)=>{
  const bench=page.locator('.bench.offline-browser'),loc=s=>bench.locator(s);
  const click=s=>loc(s).click();
  const state=()=>bench.evaluate(b=>({...b.dataset}));
  const wait=async criteria=>{
    await page.waitForFunction(criteria=>{
      const b=document.querySelector('.bench.offline-browser');
      return b&&(b.querySelector('.rv-wait small')||Object.entries(criteria).every(([k,v])=>b.dataset[k]===String(v)));
    },criteria);
    if(await loc('.rv-wait small').count())throw Error(await loc('.rv-wait').innerText());
  };
  const start=async(seed,stage,zh=false)=>{
    await page.goto(origin+'/?lang='+(zh?'zh':'en')+'&hcuSeed='+seed+'&hcuPolicy='+stage+'#offline-browser');
    if(process.env.HCU_BAD){
      await loc('.rv-wait small').waitFor();
      assert.equal(await loc('.hc-world iframe').count(),0);
      await loc('.rv-wait input').setInputFiles(dir);
    }
    await wait({ready:true,busy:false,seed,stage,cursor:0,op:'mount'});
  };
  const next=async(op)=>{
    const cursor=Number((await state()).cursor)+1;
    await click('.step');await wait({busy:false,cursor,...(op?{op}:{})});
    const ref=await loc('.listing .on').evaluate(n=>({...n.dataset,text:n.querySelector('code').textContent}));
    const lines=readFileSync(resolve(dir,ref.source),'utf8').split('\n');
    assert.equal(lines[ref.pos-1].trim(),ref.text);
  };
  const finish=async(pass=true)=>{
    await click('.rv-end');await wait({busy:false,op:'grade',done:true});
    assert.equal(await loc('.hc-result').getAttribute('data-status'),pass?'pass':'fail');
    assert.equal(await loc('.listing .on').getAttribute('data-source'),'cases.py');
  };
  const stage=async key=>{
    await click('.hc-compare [data-stage="'+key+'"]');
    await wait({busy:false,cursor:0,stage:key,op:'mount'});
    assert.equal(await page.locator('.original-link').getAttribute('href'),link(variants[key]));
  };
  const seed=async n=>{
    await loc('.hc-case').selectOption(String(n));
    await wait({busy:false,cursor:0,seed:n,op:'mount'});
  };
  const kind=async(key,n)=>{
    await loc('.hc-kind').selectOption(key);await wait({busy:false,seed:n,cursor:0,op:'mount'});
  };
  const shot=async id=>{
    if(shots)await bench.screenshot({path:resolve(shots,id+'.png'),animations:'disabled'});
  };
  const fit=async()=>{
    const v=await bench.evaluate(root=>{
      const elements=root.querySelectorAll('.stage-head,.hc-head,.hc-compare,.hc-compare button,.measure,.tools,.editor-head,.hc-request');
      const overflow=Array.from(elements).filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2)
        .map(el=>[el.className,el.scrollWidth,el.clientWidth]);
      const boxes=Array.from(elements).map(el=>Array.from(el.children)
        .filter(n=>n.matches('select,button:not([hidden]),strong,output,span'))
        .map(n=>n.getBoundingClientRect()).filter(r=>r.width>0&&r.height>0));
      for(const row of boxes){
        for(let i=0;i<row.length;i++)for(let j=i+1;j<row.length;j++){
          const a=row[i],b=row[j];
          if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&
             Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)overflow.push('overlap');
        }
      }
      return overflow;
    });
    assert.deepEqual(v,[],'Controls '+JSON.stringify(v));
  };

  await start(930839168,'02');
  const sandbox=await loc('.hc-world iframe').evaluate(el=>({
    hidden:el.contentDocument===null,policy:el.sandbox.value,offline:el.srcdoc.includes("connect-src 'none'")&&
      el.srcdoc.includes("form-action 'none'"),inert:el.inert
  }));
  assert.deepEqual(sandbox,{hidden:true,policy:'allow-scripts allow-forms',offline:true,inert:true});
  const frame=await (await loc('.hc-world iframe').elementHandle()).contentFrame();
  const guard=await frame.evaluate(async()=>{
    let parentBlocked=false,connectionBlocked=false;
    try{void parent.document.body}catch{parentBlocked=true}
    try{await fetch('/blocked-by-workbench-csp')}catch{connectionBlocked=true}
    return {parentBlocked,connectionBlocked,origin:self.origin};
  });
  assert.deepEqual(guard,{parentBlocked:true,connectionBlocked:true,origin:'null'});
  await next('view');
  assert.equal(await loc('.hc-index').count(),1);
  await finish(false);await fit();await shot('lookup-miss');
  await stage('03');await next('view');await next('click');
  await click('.hc-before');
  assert.equal(await loc('.hc-surface').getAttribute('data-review'),'true');
  assert.equal(await loc('.hc-press').count(),1);
  assert.equal(await loc('.hc-world iframe[sandbox=""]').count(),1);
  await shot('before-click');await click('.hc-before');
  assert.equal(await loc('.hc-world iframe').count(),1);
  await click('[data-version=raw]');
  assert.equal(await loc('.rv-raw select').inputValue(),variants['03']);
  assert.match(await loc('.rv-hot code').textContent(),/ui\.click/);
  await click('[data-version=trace]');await finish();
  await click('.exec-button');
  assert.equal(await loc('.exec-list li').count(),Number((await state()).cursor)+1);
  assert.match(await loc('.exec-list').innerText(),/act › UI\.click/);
  await loc('.exec-list li button').nth(2).click();
  await wait({op:'click',cursor:2});
  assert.equal(await loc('.hc-world iframe').count(),2);
  await click('.rv-prev');await wait({cursor:1,op:'view'});
  await next('click');await finish();
  await stage('frozen');await click('.toggle');await wait({op:'view',busy:false});
  await click('.toggle');
  const held=await state();await page.waitForTimeout(820);
  assert.equal((await state()).cursor,held.cursor);
  await finish();await click('.reset');await wait({cursor:0,busy:false,op:'mount'});
  await kind('tap',930839166);await stage('02');await finish(false);
  await click('.hc-details');assert.equal(await loc('.hc-raster').count(),1);await click('.hc-close');
  await stage('frozen');await finish();assert.equal(await loc('.hc-center').count(),1);
  await shot('tap-hit');await click('.rv-prev');await click('.rv-prev');
  assert.equal((await state()).op,'tap');await click('.hc-before');await click('.hc-zoom');
  await click('[data-version=guide]');await loc('.rv-guide section.rv-hot').waitFor();
  await click('[data-version=trace]');
  await kind('export',930839210);await finish();await click('.hc-details');
  assert.match(await loc('.hc-body').innerText(),/id,customer,amount,status/);
  await click('.hc-close');
  await kind('ticket',930839204);await finish();
  assert.equal(await loc('.listing [data-op=click]').filter({hasText:'Previous month'}).count(),3);
  await shot('ticket');
  await seed(930839132);await finish();
  assert.equal(await loc('.listing [data-op=select]').count(),1);
  await seed(930839141);await finish();
  assert.match(await loc('.hc-result').innerText(),/No target/);
  await seed(930839204);await click('.rv-end');await page.waitForTimeout(75);await click('.reset');
  await wait({cursor:0,busy:false});await page.waitForTimeout(350);
  assert.equal((await state()).op,'mount');assert.equal(await loc('.hc-world iframe').count(),1);
  await page.locator('.check-toggle').click();
  await page.locator('[data-method="offline-browser/BROWSER.md"]').waitFor();
  await page.setViewportSize({width:390,height:844});
  await start(930839204,'frozen',true);await finish();await fit();
  assert.match(await loc('.hc-result').innerText(),/通过/);
  const back=loc('.listing .rv-row').filter({hasText:'上一月'});
  assert.equal(await back.count(),3);await back.nth(1).locator('.statement').click();
  await click('.hc-before');await fit();await shot('month-zh');
  for(const width of [320,360,768,860,1100,1280]){
    await page.setViewportSize({width,height:830});await page.waitForTimeout(75);await fit();
  }
  await shot('calendar-zh');
  await page.evaluate(()=>{location.hash='langid'});
  await bench.waitFor({state:'detached'});
  assert.equal(new URL(page.url()).searchParams.has('hcuPolicy'),false);
  assert.equal(new URL(page.url()).searchParams.has('hcuSeed'),false);
  console.log(JSON.stringify({version,guard,sandbox,localPicker:!!process.env.HCU_BAD,upstream:requests.length,
    viewportWidths:[320,360,390,768,860,1100,1280,1420],passed:true}));
})
