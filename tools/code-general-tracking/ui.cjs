const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.BASE_URL||'http://127.0.0.1:4325/';
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--num-raster-threads=1']});
  try{
    const p=await browser.newPage({viewport:{width:1360,height:900},reducedMotion:'reduce'});
    p.setDefaultTimeout(180000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const q=s=>p.locator('.code-general-tracking '+s);
    const at=i=>q('.rv-row[data-pos="'+i+'"].on').waitFor();
    const frame=async i=>assert.equal(await q('.cgt-space').getAttribute('data-frame'),String(i));
    const checkWidth=async width=>{
      await p.setViewportSize({width,height:900});
      const bad=await p.evaluate(()=>['.stage','.cgt-head','.cgt-plan','.cgt-actions','.stage-head','.measure','.watch','.rv-main']
        .filter(s=>{const e=document.querySelector('.code-general-tracking '+s);return e.scrollWidth>e.clientWidth+2}));
      assert.deepEqual(bad,[],'Overflow at '+width+' px '+bad);
    };
    await p.goto(base+'#code-general-tracking');
    await at(1);await frame(0);
    assert.equal(await q('.g1-skill').inputValue(),'26');
    for(const i of [2,3,4,5,11,12,13,14,15,16,17,18]){
      await q('.step').click();await at(i);await frame(i===18?1:0);
    }
    await q('.exec-button').click();
    const calls=await q('#exec-calls').innerText();
    for(const name of ['observe','Tracker._row','g1_roll','Tracker._improve','Tracker._simulate','Body.step','riccati'])assert(calls.includes(name),name);
    await q('.exec-button').click();
    await q('.rv-row[data-pos="13"] button').click();await at(13);
    assert.equal(await q('.cgt-plan output').last().textContent(),'—');
    await frame(0);
    await q('[data-version=raw]').click();
    assert.equal(await q('.rv-raw select').inputValue(),'tracker.py');
    assert.match(await q('.rv-raw .rv-hot').textContent(),/self\._cost/);
    await q('[data-version=trace]').click();
    await q('.cgt-actions button').nth(1).click();await at(16);
    assert.equal(await q('.cgt-plan strong').getAttribute('data-short'),'true');
    await q('.cgt-joint').selectOption('15');
    await q('.cgt-layout').selectOption('overlay');
    await q('.cgt-camera button').click();
    for(const w of [1440,1152,978,768,430,390,360,320])await checkWidth(w);
    await q('.rv-end').click();
    await q('.cgt-space[data-frame="400"]').waitFor();
    assert.match(await q('.cgt-phase').textContent(),/1\.06 mm/);
    await q('.reset').click();await at(1);await frame(0);
    await q('.cgt-test').selectOption('side');
    await q('.rv-end').click();
    await q('.cgt-space[data-frame="400"]').waitFor();
    assert.match(await q('.cgt-phase').textContent(),/27\.87 mm/);
    await p.goto(base+'?lang=zh&cgtFrame=126&cgtTest=side#code-general-tracking');
    await q('.cgt-space[data-frame="126"]').waitFor();
    assert.match(await q('.cgt-shift').textContent(),/0\.15 m\/s/);
    await q('.cgt-actions button').nth(1).click();await at(16);
    for(const w of [320,375,768,1180,1380])await checkWidth(w);
    await q('.g1-skill').selectOption('12');
    await p.locator('.bench.boneseed').waitFor();
    assert(!p.url().includes('cgt'));
    assert.deepEqual(errors,[]);
    console.log('Both 400-step runs and shared tick 126 verified. Trace, planning costs, original, two languages and 13 layouts passed.');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
