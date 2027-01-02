import assert from 'node:assert/strict';
import {runBrowser} from '../q4flight/harness.mjs';

const tasks=[
  ['slit',5313,2193,'h38',905,2180,'0.401'],
  ['slot',4670,1754,'v37',628,1753.75,'0.293'],
  ['gate',3580,1438,'g72',817,1329.25,'0.500'],
  ['inverted',7030,2930,'f83',5],
  ['forwardRoll',4540,1825,'f54',6],
  ['front',2620,725,'f54',7],
  ['back',2620,725,'f54',8],
  ['roll',2620,725,'f54',9]
];

await runBrowser(async({summary,page,el,ready,go,click,pick,status,snapshot,photo,sizes,tamper,errors})=>{
  const fast=process.argv.includes('--quick');
  const cycle=async()=>{
    await click('.exec-button');
    const rows=el('.exec-list li button');
    const labels=await rows.allTextContents();
    const hits=labels.map((v,i)=>v.includes('mj_step')?i:-1).filter(i=>i>=0);
    assert.equal(hits.length,4);
    assert.ok(labels.some(s=>s.includes('Controller.actuate')&&s.includes('Plant.step')));
    const stamp=+(await status()).time;
    for(const [i,index] of hits.entries()){
      if(i)await click('.exec-button');
      await rows.nth(index).click();
      const at=await status();
      assert.equal(at.line,'m105');assert.ok(Math.abs(+at.time-(stamp-.75+i*.25))<1e-6);
    }
    await click('.rv-location');await click('.rv-guide .rv-hot .q4-read:first-of-type');
    assert.match(await el('.rv-raw .rv-hot').textContent(),/mj\.mj_step/);
    assert.equal(await el('.rv-rawbar select option').count(),14);
    await click('[data-version="trace"]');
  };
  await go('?q4Mode=slit&q4At=0#q4flight');
  assert.equal((await status()).exercise,'slit');
  await click('.step');assert.equal((await status()).line,'f125');
  await click('.q4-tick');assert.equal((await status()).time,'1');
  await cycle();
  await click('[data-gate="2"]');await snapshot('trim lift','',1561);
  assert.equal((await status()).activeLine,'h80');
  await click('.exec-button');
  assert.ok((await el('.exec-list li button').allTextContents()).some(v=>v.includes('altitudeError')));
  await click('.exec-button');
  for(const [mode,end,landmark,phase,seed,impact,gap] of (fast?tasks.slice(0,1):tasks)){
    console.log('Start',mode);
    await pick('.q4-mode',mode);await click('.reset');await click('.q4-home');
    assert.equal((await status()).exercise,mode);
    assert.equal(+(await el('.rv-seek').getAttribute('max')),end);
    assert.equal(await el('.q4-seed option').count(),impact?1025:65);
    await photo(mode+'-start');
    await click('[data-version="guide"]');await click('.q4-plan summary');
    assert.equal(await el('.q4-plan tbody tr').count(),mode==='slit'?7:['slot','gate','inverted'].includes(mode)?8:4);
    assert.ok(!/NaN|undefined/.test(await el('.q4-plan').textContent()));
    await photo(mode+'-plan');
    await click('.q4-plan .q4-read:first-of-type');
    assert.equal(await el('.rv-rawbar select').inputValue(),'src/sim/'+(mode==='slot'||mode==='slit'?mode:'controller')+'.ts');
    await click('[data-version="trace"]');
    const phases=await el('[data-gate]:visible').count();
    for(let i=0;i<phases;i++){
      await click('[data-gate="'+i+'"]');
      const s=await status();
      assert.ok(+s.time>0&&s.line==='p59'&&!s.outcome,s.line);
      assert.equal(await el('[data-gate="'+i+'"].q4-next').count(),1);
      if(i===2)await photo(mode+'-lift');
      if(i===Math.floor(phases/2))await photo(mode+'-turn');
    }
    await click('.q4-min');await snapshot(mode+' landmark','',landmark);
    assert.equal(await el('[data-event="'+phase+'"].ran').count(),1);
    if(impact){
      assert.ok((await status()).gap.includes(gap));
      assert.equal(await el('.q4-lens').isVisible(),true);
      if(mode==='slit')await sizes('en');
    }else{
      assert.equal((await status()).activeLine,phase);
      await click('.q4-fit');assert.equal((await status()).mode,'guide');
      assert.match(await el('.rv-guide .rv-hot').textContent(),/r\.positionErrorMm/);
      await click('.rv-guide .rv-hot .q4-read:first-of-type');
      assert.equal(await el('.rv-rawbar select').inputValue(),'tests/verify-mujoco.mjs');
      await click('[data-version="trace"]');
    }
    await photo(mode+'-key');
    await pick('.q4-cam select','ring');await photo(mode+'-wide');
    await click('.q4-home');await photo(mode+'-chase');
    await click('.rv-end');await snapshot(mode+' nominal','pass',end);
    assert.equal((await status()).line,'j26');
    await pick('.q4-seed',seed);await snapshot(mode+' seed '+seed,'pass',end);
    if(impact){
      await click('.q4-fit');
      assert.equal(await el('.q4-mode').inputValue(),mode+'-tight');
      assert.equal(await el('.q4-seed').inputValue(),String(seed));
      assert.equal((await status()).outcome,'contact');
      await pick('.q4-seed','');await click('.reset');await click('.rv-end');
      await snapshot(mode+' contact','contact',impact);
      assert.equal((await status()).line,'m137');
      await photo(mode+'-impact');
      await click('.rv-prev');await snapshot(mode+' preceding tick','',Math.ceil(impact)-1);
      await click('.q4-tick');await snapshot(mode+' impact again','contact',impact);
      await click('.q4-fit');await snapshot(mode+' normal opening','',Math.ceil(impact));
    }else await pick('.q4-seed','');
  }
  if(fast)return;
  await pick('.q4-mode','tuned');await click('.q4-min');
  await snapshot('original circuit','',2687);
  assert.match((await status()).gap,/2\.929/);
  assert.equal((await status()).activeLine,'m128');
  assert.equal(await el('[data-gate]:visible').count(),16);
  await pick('.q4-mode','slot');await click('.q4-min');
  await go('?lang=zh&q4Mode=slot&q4Cam=slot&q4Seed=628&q4At=1754#q4flight');
  assert.equal(await el('.q4-seed').inputValue(),'628');
  await sizes('zh');await photo('zh-vertical');
  await pick('.q4-mode','inverted');await click('.q4-min');await sizes('inverted');
  assert.equal(await el('.q4-seed').inputValue(),'');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await go('?q4Mode=front#q4flight');
  await page.waitForFunction(()=>document.querySelector('.q4')?.dataset.outcome==='pass');
  await snapshot('continuous front flip','pass',2620);
  await go('?q4Mode=slit-tight#q4flight');
  await page.waitForFunction(()=>document.querySelector('.q4')?.dataset.outcome==='contact');
  await snapshot('continuous contact','contact',2180);
  tamper.on=true;await page.reload({waitUntil:'domcontentloaded'});
  await el('.rv-wait small').waitFor();
  assert.match(await el('.rv-wait small').textContent(),/digest mismatch/);
  assert.equal(await el('.toggle').isDisabled(),true);
  assert.deepEqual(errors,[]);summary.digestMismatchBlocked=true;
  for(const row of summary.widths){
    assert.deepEqual(row.overflow,[],JSON.stringify(row));
    assert.equal(row.overlap,false,JSON.stringify(row));
    assert.equal(row.badLabels,false,JSON.stringify(row));
  }
});
