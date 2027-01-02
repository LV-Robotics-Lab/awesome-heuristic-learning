import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--num-raster-threads=1']});
try{
  const p=await browser.newPage({reducedMotion:'reduce',viewport:{width:1440,height:960}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(85000);
  const q=s=>p.locator('.muse-rover '+s);
  const click=s=>q(s).click();
  const ready=()=>p.waitForFunction(()=>document.querySelector('.muse-rover .rv-wait')?.hidden);
  const base=process.argv[2]||'http://127.0.0.1:8765/';
  await p.goto(base+'?museTick=105&museLine=1417#muse-rover',{waitUntil:'domcontentloaded'});
  await ready();
  assert.equal(await q('.ms-act').innerText(),'Yield');
  assert.equal(await q('.rv-location').innerText(),'L1417');
  await click('.rv-location');
  await q('.rv-srcrow.rv-hot').waitFor();
  await click('[data-version=trace]');
  await click('.step');
  assert.equal(await q('.rv-location').innerText(),'L1583');
  await click('.rv-prev');
  for(const width of [1440,390,320]){
    await p.setViewportSize({width,height:920});
    await p.waitForFunction(()=>{
      const rect=s=>document.querySelector('.muse-rover '+s).getBoundingClientRect();
      const row=rect('.rv-row.on'),box=rect('.scrollcode');
      return row.bottom<=box.bottom+2&&row.top>=box.top-2&&rect('.stage-head').right<=innerWidth+1;
    },null,{timeout:5000});
  }
  await click('.rv-end');
  assert.match(await q('.ms-act').innerText(),/^Arrived/);
  for(const [v,t] of [['57','11.3 s'],['61','11.3 s'],['62','66.1 s']]){
    await q('.ms-rev').selectOption(v);
    await ready();
    await click('.rv-end');
    assert.equal(await q('.ms-clock').innerText(),t);
    const result=await q('.ms-act').innerText();
    assert.ok(result.startsWith(v==='62'?'Arrived':'Collision'),result);
    console.log(v,t,result);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
