// Observe rendered coordinates, commands and measured line values during
// live playback, after a manual pause and through individual branch changes.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const [native,out]=process.argv.slice(2);
if(!native)throw Error('ui.mjs native-output [screenshots]');
if(out)fs.mkdirSync(out,{recursive:true});
const site=new URL(process.env.SITE||'http://127.0.0.1:4348/');
const browser=await chromium.launch({headless:true,channel:process.env.HP_BROWSER||'chrome',
  args:['--renderer-process-limit=1','--num-raster-threads=1','--enable-unsafe-swiftshader']});
const snapshot=(page,key,selector='.bench')=>out&&page.locator(selector).screenshot({path:path.join(out,key+'.png')});
const data=mode=>fs.readFileSync(new URL('../../docs/lab/koriwalker/'+mode+'.py.txt',import.meta.url),'utf8');
function replayCheck(seed,policy){
  const bytes=fs.readFileSync(path.join(native,seed+'-'+policy+'.f64'));
  const values=new Float64Array(bytes.buffer,bytes.byteOffset,bytes.length/8);
  const t=values.length/32-1,at=i=>values.subarray(i*32,(i+1)*32);
  return record=>{
    const {step,score,x,angle,pending,motors,cmd}=record;
    assert.ok(step>=0&&step<=t);
    const row=at(step);
    assert.equal(score,row[30]);
    assert.equal(x,row[29]);
    assert.equal(angle,row[0]);
    const when=step+Number(pending);
    const expected=!when?['—','—','—','—']:Array.from(at(when).slice(24,28),v=>(v<0?'':'+')+v.toFixed(2));
    assert.deepEqual(motors,expected);
    if(pending)assert.equal(cmd,'a = agent.step_heuristic(s)');
    if(cmd==='env.step(a)')assert.equal(record.value,'r = '+row[28].toFixed(4)+'   ∑ = '+row[30].toFixed(4));
    if(cmd==='contact = (T, U)')assert.equal(record.value,'['+row[8]+', '+row[13]+']');
    if(record.outcome)assert.equal(step,t);
  };
}
try{
  const errors=[];
  const page=await browser.newPage({viewport:{width:1440,height:920},reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.stack));
  page.setDefaultTimeout(22000);
  await page.addInitScript(()=>{
    // Observe the transforms sent to the 2D renderer. Its final rotation
    // places the central pivot, using the hull's actual x and angle.
    const observed=new WeakMap(),last=new WeakMap(),p=CanvasRenderingContext2D.prototype;
    const {translate,rotate}=p;
    p.translate=function(x,y){last.set(this,x);return translate.call(this,x,y)};
    p.rotate=function(angle){observed.set(this.canvas,{x:last.get(this),angle});return rotate.call(this,angle)};
    const q=css=>document.querySelector(css);
    window.measureWalker=()=>{
      const data=q('.classic').dataset;
      return {step:parseInt(q('.stage-head .elapsed').textContent),score:Number(data.score),
        ...observed.get(q('.cl-physical')),outcome:data.outcome,
        cmd:q('.listing>div.on code')?.textContent.trim(),value:q('.watch output').textContent,
        pending:q('.kw-motors').dataset.pending==='yes',
        motors:Array.from(document.querySelectorAll('.kw-channel b'),e=>e.textContent),
        owner:q('.exec-path').textContent};
    };
  });
  const controls=page.locator('.cl-controls select');
  const [pick,variant,seed]=[0,1,2].map(i=>controls.nth(i));
  const state=()=>page.evaluate(()=>measureWalker());
  const visible=async()=>assert.ok(await page.evaluate(()=>{
    const r=document.querySelector('.listing>div.on').getBoundingClientRect();
    const box=document.querySelector('.scrollcode').getBoundingClientRect();
    return r.top>=box.top-1&&r.bottom<=box.bottom+1;
  }),'Highlighted operation outside the code viewport');
  const pause=()=>page.evaluate(()=>{if(document.querySelector('.bench.playing'))document.querySelector('.toggle').click()});
  const restart=()=>page.evaluate(()=>{
    if(document.querySelector('.bench.playing'))document.querySelector('.toggle').click();
    document.querySelector('.reset').click();
  });
  for(const lang of ['en','zh']){
    const route='?env=walker&policy=feedback&start=1009515986&lang='+lang+'#classic';
    let release;
    const gate=new Promise(resolve=>{release=resolve}),delay='**/koriwalker/bridge.py*';
    await page.route(delay,async r=>{await gate;await r.continue()});
    await page.goto(new URL(route,site).href,{waitUntil:'domcontentloaded'});
    try{
      await page.locator('button.check-toggle[aria-expanded]').click();
      assert.match(await page.locator('#run-checks').innerText(),/297,074/);
    }finally{release()}
    await page.locator('.kw-motors').waitFor();
    await page.unroute(delay);
    assert.equal(await variant.inputValue(),'feedback');
    assert.equal(await seed.inputValue(),'1009515986');
    assert.equal(await seed.locator('option').count(),80);
    assert.equal(await seed.locator('optgroup').count(),2);
    const check=replayCheck('1009515986','feedback');
    check(await state());
    assert.ok(await page.locator('#run-checks').isVisible());
    assert.match(await page.locator('#run-checks').innerText(),/297,074/);
    await page.locator('.check-toggle').click();
    for(const phase of [1,2,0]){
      await page.locator('.kw-motors button').click();
      const item=await state();
      check(item);
      assert.equal(item.step,0);
      assert.equal(item.cmd,'self.mode = '+phase);
      assert.equal(item.value,String(phase));
      assert.match(item.owner,/Step\.step_heuristic/);
    }
    await page.locator('.reset').click();
    const readings=await page.evaluate(()=>{
      const states=[];
      for(let i=0;i<120;i++){
        document.querySelector('.step').click();
        const row=measureWalker();
        states.push(row);
        if(row.step===2)break;
      }
      return states;
    });
    assert.equal(readings.at(-1).step,2);
    readings.forEach(check);
    assert.equal(readings[0].value,'foot = 0.584326228660911   heel = -0.2421433305097617');
    assert.equal(readings[1].value.split(', ').length,24);
    assert.equal(readings.filter(s=>s.pending).length,2);
    assert.equal(readings.filter(s=>s.cmd==='contact = (T, U)').length,2);
    assert.equal(readings.filter(s=>s.cmd==='if len(self.p) > 20:'&&s.value==='False').length,2);
    assert.ok(readings.some(s=>s.cmd==='z = push'));
    assert.ok(!readings.some(s=>s.cmd.includes('kick')));
    await page.locator('.exec-button').click();
    const calls=await page.locator('.exec-list').innerText();
    for(const name of ['Step.step_heuristic','np.clip','kernel.motor','kernel.advance','kernel.ray'])assert.ok(calls.includes(name),name);
    await snapshot(page,lang+'-calls');
    await page.locator('.exec-button').click();
    await visible();
    await page.locator('[data-version=raw]').click();
    assert.equal(await page.locator('.compact').evaluate(e=>e.firstChild.textContent),data('policy'));
    assert.match(await page.locator('.original-link').getAttribute('href'),/biped_policy\.py$/);
    await page.locator('[data-version=trace]').click();
    await visible();
    await page.locator('.toggle').click();
    await page.waitForFunction(()=>measureWalker().step>=48);
    await pause();
    const live=await state();
    assert.equal(live.cmd,'env.step(a)');
    check(live);
    await visible();
    await page.waitForTimeout(140);
    assert.deepEqual(await state(),live);
    for(const width of [1440,834,390,320]){
      await page.setViewportSize({width,height:900});
      await page.waitForTimeout(90);
      const overflow=await page.evaluate(()=>{
        const nodes=Array.from(document.querySelectorAll('.classic,.classic>div,.cl-controls select,.kw-motors,.kw-channel,.kw-channel span,.kw-motors button,.cl-legend,.cl-event'));
        return nodes.filter(e=>e.offsetWidth&&(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1||
          e.matches('.kw-channel span')&&e.offsetHeight>18)).map(e=>e.className||e.tagName);
      });
      assert.deepEqual(overflow,[],lang+' '+width+' '+overflow);
      check(await state());
      await visible();
      await snapshot(page,lang+'-'+width,width===1440?'.bench':'.stage');
    }
    await page.locator('.cl-legend button').click();
    check(await state());
    assert.equal((await state()).outcome,'fell');
    assert.equal(await page.locator('.cl-event').getAttribute('data-ok'),'false');
    await snapshot(page,lang+'-fall','.classic');
    await variant.selectOption('nofoot');
    await restart();
    assert.equal(await seed.inputValue(),'1009515986');
    await page.locator('[data-version=raw]').click();
    assert.match(await page.locator('.compact').innerText(),/p\[16\] = p\[17\] = 0/);
    await page.locator('[data-version=trace]').click();
    await page.locator('.cl-legend button').click();
    replayCheck('1009515986','nofoot')(await state());
    assert.equal((await state()).outcome,'finish');
    await variant.selectOption('gym');
    await seed.selectOption('141573682');
    await restart();
    await page.locator('[data-version=raw]').click();
    assert.ok((await page.locator('.compact').innerText()).includes(data('gym').trim()));
    await page.locator('[data-version=trace]').click();
    await page.locator('.cl-legend button').click();
    replayCheck('141573682','gym')(await state());
    assert.equal((await state()).outcome,'limit');
    assert.equal(await page.locator('.cl-event').getAttribute('data-ok'),'false');
    await snapshot(page,lang+'-timeout','.classic');
    await variant.selectOption('nofoot');
    await seed.selectOption('518006945');
    await page.locator('.cl-legend button').click();
    replayCheck('518006945','nofoot')(await state());
    await variant.selectOption('gait2');
    assert.equal(await seed.locator('option').count(),50);
    assert.equal(await page.locator('.kw-motors').isVisible(),false);
    await pick.selectOption('acro');
    await variant.selectOption('treeyeert');
    assert.equal(await page.locator('.cl-threshold').isVisible(),true);
    await page.locator('.cl-flip').click();
    assert.match(await page.locator('.stage-head .elapsed').innerText(),/^58 /);
    await pick.selectOption('walker');
    await variant.selectOption('feedback');
    assert.equal(await seed.inputValue(),'518006945');
    await restart();
    replayCheck('518006945','feedback')(await state());
    await page.setViewportSize({width:1440,height:920});
    await page.goto(new URL('experiments/?lang='+lang+'#walker',site).href);
    await page.locator('#walker .run').click();
    await page.locator('.kw-motors').waitFor();
    assert.equal(await variant.inputValue(),'feedback');
    assert.equal(await seed.inputValue(),'141573682');
    assert.equal(new URL(page.url()).searchParams.get('lang')||'en',lang);
    console.log(lang,'step, phase, pause, motors, pose, end conditions, seeds, baseline, widths and link passed');
  }
  // Cold switching from the classic solver loads Python only on demand.
  await page.goto(new URL('?env=walker&policy=gait2&start=1025#classic',site).href);
  await page.locator('.cl-physical').waitFor();
  await variant.selectOption('feedback');
  await page.locator('.kw-motors').waitFor();
  await restart();
  assert.equal(await seed.inputValue(),'141573682');
  await variant.selectOption('improved');
  assert.equal(await seed.inputValue(),'1025');
  assert.deepEqual(errors,[]);
  console.log('On-demand loading and independent Classic seed retained');
}finally{await browser.close()}
