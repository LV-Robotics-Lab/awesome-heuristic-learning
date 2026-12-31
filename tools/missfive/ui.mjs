// Drive the actual gallery and inspect the worker messages it paints.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const site=new URL(process.env.SITE||'http://127.0.0.1:8080/');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=1']});
try{
  const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:1360,height:950}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('favicon'))errors.push(m.text())});
  await page.addInitScript(()=>{
    const Native=window.Worker;
    window.n=0;
    window.Worker=class extends Native{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data:s})=>{
          if(s.error)console.error(s.error);
          if(!s.five)return;
          const {line,time,pos,rot,five,trace}=s;
          const {pixels,...data}=five;
          if(s.reset)window.sensor=null;
          if(pixels)window.sensor=pixels;
          window.frame={n:++n,line,time,pos:[...pos],rot:[...rot],five:data,
            value:s.values[line],op:trace.ops.at(-1),size:trace.ops.length};
        });
      }
    };
  });
  const $=s=>page.locator(s);
  const current=()=>page.evaluate(()=>window.frame);
  const shot=name=>process.env.OUT?$('.bench').screenshot({path:join(process.env.OUT,name+'.png')}):null;
  async function ready(){
    await $('.step:enabled').waitFor();
    assert.equal(await $('.table-source').inputValue(),'make-it-miss');
    assert.equal(await $('.lab-tabs a[aria-current]').getAttribute('href'),'#fivedemos');
    assert.equal(await $('.stage .robot-view').count(),1);
  }
  async function open(params){
    await page.goto('about:blank');
    await page.goto(new URL(params+'#make-it-miss',site).href,{waitUntil:'domcontentloaded'});
    await ready();
  }
  async function layout(width){
    await page.setViewportSize({width,height:width>1030?950:860});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const issues=await page.evaluate(()=>{
      const nodes=[...document.querySelectorAll('.stage-head select,.stage-head .elapsed,.missfive-tools>*,'+
        '.stage .home,.pool-finish,.piper-camera,.five-zoom,.measure>span')].filter(el=>el.offsetWidth&&el.offsetHeight);
      const rect=document.querySelector('.stage').getBoundingClientRect();
      const bad=[];
      for(const [i,el] of nodes.entries()){
        const a=el.getBoundingClientRect();
        if(a.left<rect.left-1||a.right>rect.right+1||a.top<rect.top-1||a.bottom>rect.bottom+1)bad.push(el.className+' outside');
        for(const other of nodes.slice(i+1)){
          const b=other.getBoundingClientRect();
          if(Math.min(a.right,b.right)>Math.max(a.left,b.left)+1&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+1)
            bad.push(el.className+' overlaps '+other.className);
        }
      }
      if(document.documentElement.scrollWidth>innerWidth+1)bad.push('horizontal overflow');
      return bad;
    });
    assert.deepEqual(issues,[],width+'px '+issues.join(', '));
  }
  async function synchronized(){
    const a=await current();
    const ui=await page.evaluate(()=>({
      line:[...document.querySelectorAll('.listing .statement')].findIndex(e=>e.parentElement.classList.contains('on')),
      value:document.querySelector('.watch output').textContent,time:document.querySelector('.elapsed').textContent,
      count:+document.querySelector('.exec-bar').dataset.operations
    }));
    assert.deepEqual(ui,{line:a.line,value:a.value,time:a.time,count:a.size});
    if(a.line>=0)assert.equal(a.op.line,a.line);
    assert.equal(a.five.checks,Math.round(a.five.at/.002));
    return a;
  }
  async function step(){
    const n=await page.evaluate(()=>window.n);
    await $('.step').click();
    await page.waitForFunction(k=>window.n>k,n);
    return synchronized();
  }
  async function finish(){
    await $('.pool-finish').click();
    await page.waitForFunction(()=>window.frame?.five?.result);
    const a=await synchronized();
    assert.ok(a.op.calls.some(c=>c.path.endsWith('.Judge.score')));
    assert.match(a.value,/penetration|穿透|no valid target|无有效目标/);
    return a.five.result;
  }
  async function pixels(){
    assert(await page.evaluate(()=>{
      const img=document.querySelector('.piper-camera canvas').getContext('2d').getImageData(0,0,1040,768).data;
      let k=0;
      for(let i=0;i<img.length;i+=4){
        if(img[i]!==sensor[k++]||img[i+1]!==sensor[k++]||img[i+2]!==sensor[k++])return false;
      }
      return k===sensor.length;
    }));
  }
  await open('?task=earbuds&revision=next&cue=white');
  assert.equal(await $('.table-revision').inputValue(),'next');
  const startSeed=await $('.table-layout').inputValue();
  assert.equal(startSeed,'8526727609902873');
  let firstResult=await finish();
  assert.equal(firstResult.ok,false);
  assert.equal(firstResult.moves,0);assert.equal(firstResult.views,1);
  assert.match(firstResult.error,/line 6/);
  await pixels();
  assert(await $('.five-zoom').isVisible());
  for(const width of [1360,1050,850,700,480,390,320]){
    await layout(width);
    if([1360,390,320].includes(width))await shot('white-'+width);
  }
  await $('.five-inspect').click();
  assert.match(await $('dialog.missfive-inspector[open]').innerText(),/band is empty/);
  await page.keyboard.press('Escape');
  await $('.five-cue').selectOption('black');await ready();
  assert.equal(await $('.table-layout').inputValue(),startSeed);
  firstResult=await finish();
  assert.equal(firstResult.ok,true);
  assert.equal(firstResult.moves,22);
  await $('.five-cue').selectOption('white');await ready();
  await $('.table-revision').selectOption('frontier');await ready();
  assert.equal(await $('.table-layout').inputValue(),startSeed);
  assert.equal(await $('.five-cue').inputValue(),'white');
  assert.equal(await $('.program-size').textContent(),'4,740 B');
  const v3=await finish();
  assert.equal(v3.ok,true);assert.equal(v3.moves,22);
  await $('.five-inspect').click();
  assert.equal(await $('dialog.missfive-inspector[open] table').first().locator('tbody tr').count(),3);
  await page.keyboard.press('Escape');await layout(1360);
  await $('.table-shift').selectOption('1');await ready();
  assert.equal(await $('.table-layout').inputValue(),await $('.table-layout option').first().getAttribute('value'));
  assert.equal(await $('.table-layout option').first().textContent(),'Pair 65');
  await open('');
  const initial=await current();
  assert.equal(await $('.program-size').textContent(),'4,050 B');
  let a;
  for(let i=0;i<20;i++){
    a=await step();
    if(a.five.stage==='servo')break;
    assert.deepEqual(a.pos,initial.pos);assert.deepEqual(a.rot,initial.rot);
    if(a.value.startsWith('RGB')){
      assert.equal(a.op.calls.filter(x=>x.path.endsWith(' › see'))[0].n,1);
      assert.equal(a.op.calls.filter(x=>x.path.endsWith('Sensor.read')).length,1);
      await pixels();
      await $('.piper-camera').click();
      assert.equal(await $('.piper-camera').getAttribute('aria-expanded'),'true');
      await $('.piper-camera').click();
    }
  }
  assert.equal(a.five.stage,'servo');
  assert.equal(a.time,'0.01 s');
  assert.notDeepEqual(a.pos,initial.pos);
  assert.equal(a.op.calls.filter(c=>c.path.endsWith('mj_step')).length,5);
  await $('.exec-button').click();
  const calls=await $('#exec-calls').innerText();
  for(const k of ['play','cv2.cvtColor','cv2.findContours','move','mj_step','meter.guard','letters.Judge.tick'])assert(calls.includes(k),k);
  await $('.exec-button').click();
  await $('[data-version=raw]').click();
  const raw=await $('.compact').evaluate(e=>e.firstChild.data);
  assert.equal(Buffer.byteLength(raw),4050);
  await $('.step').click();
  await page.waitForFunction(()=>window.frame.time==='0.02 s');
  const marked=await page.evaluate(()=>[...CSS.highlights.get('piper-current')].map(r=>r.toString()));
  assert.deepEqual(marked,[await $('.listing .on > .statement code').textContent()]);
  await $('[data-version=trace]').click();
  await $('.toggle').click();
  await page.waitForFunction(()=>window.frame.five.at>.40);
  await $('.toggle').click();
  await page.waitForTimeout(240);
  const paused=await synchronized();
  await page.waitForTimeout(170);assert.deepEqual(await current(),paused);
  await $('.reset').click();
  await page.waitForFunction(()=>window.frame.line===-1);
  assert.deepEqual((await current()).pos,initial.pos);
  await $('.table-layout').selectOption('1');await ready();
  await $('.five-jump').click();
  await page.waitForFunction(()=>window.frame.five.force);
  const pushed=await synchronized();
  assert.equal(pushed.five.pulses.length,1);
  assert.equal(pushed.five.stage,'servo');
  assert.ok(pushed.op.calls.some(c=>c.path.endsWith('meter.apply')));
  await pixels();
  for(const w of [320,375,690,842,1080,1360])await layout(w);
  await shot('push');
  const release=await finish();
  assert.equal(release.ok,true);assert.equal(release.score.pushes.length,2);
  await $('.five-inspect').click();
  const pop=$('dialog.missfive-inspector[open]');
  assert.match(await pop.innerText(),/Measured/);
  assert.equal(await pop.locator('input').inputValue(),'1');
  await pop.locator('summary').click();
  await pop.locator('ol li').first().waitFor();
  assert.equal(await pop.locator('ol li').count(),release.moves);
  assert.ok((await pop.locator('ol li').first().innerText()).startsWith('#'+release.moves+' '));
  const [download]=await Promise.all([
    page.waitForEvent('download'),pop.getByRole('button',{name:/Save view times/}).click()
  ]);
  const exported=JSON.parse(await readFile(await download.path(),'utf8'));
  const state=(await current()).five;
  assert.deepEqual(exported.actions,state.actions);
  assert.deepEqual(exported.views_s,state.captures);
  assert.deepEqual(exported.result,release);
  assert.equal(exported.layout,'1');
  await download.delete();
  await page.keyboard.press('Escape');
  for(const rev of ['once','rescan']){
    await $('.table-revision').selectOption(rev);await ready();
    assert.equal(await $('.table-layout').inputValue(),'1');
    const r=await finish();
    console.log(rev,r.views,r.moves,r.ok);
    assert.equal(r.ok,rev==='rescan');
    if(rev==='once')assert.equal(r.views,1);
  }
  await $('.five-inspect').click();
  assert.deepEqual(await pop.locator('table').first().locator('tbody tr td:first-child').allTextContents(),
    ['Once','Rescan','V1']);
  assert.deepEqual(await pop.locator('table').first().locator('tbody tr td:last-child').allTextContents(),
    ['Miss','Pass','Pass']);
  await page.keyboard.press('Escape');
  await open('?lang=zh&layout=5765513359403292');
  assert.equal(await $('.table-layout').inputValue(),'5765513359403292');
  const miss=await finish();
  console.log('published miss rerun',miss.ok,miss.score.error_mm);
  for(const w of [320,388,650,850,1140,1360])await layout(w);
  await shot('miss');
  await layout(320);
  await $('.five-inspect').click();
  assert.match(await pop.innerText(),/有效抬起/);
  assert(await pop.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.keyboard.press('Escape');await shot('phone');
  await layout(1360);
  for(const task of ['cube','earbuds','pens','letters']){
    await $('.table-task').selectOption(task);await ready();
    assert.equal(await $('.table-task').inputValue(),task);
    const r=await finish();
    await pixels();
    console.log(task,r.views,r.moves,r.ok);
    await shot(task);
  }
  await $('.five-inspect').click();
  await pop.locator('input').fill('9007199254740991');
  await pop.locator('select').selectOption('software');
  await pop.locator('form button').click();await ready();
  assert.equal(await $('.table-layout').inputValue(),'9007199254740991');
  const seeded=new URL(page.url());
  assert.equal(seeded.searchParams.get('fixture'),'software');
  assert.equal(seeded.searchParams.get('lang'),'zh');
  for(let i=0;i<3;i++)await step();
  assert.equal((await current()).five.camera,'software');
  await pixels();
  await $('.table-shift').selectOption('1');await ready();
  assert.equal(await $('.table-layout').inputValue(),'9007199254740991');
  assert.equal(await $('.table-shift').inputValue(),'1');
  await $('.table-source').selectOption('one-miss');await $('.step:enabled').waitFor();
  assert.equal(await $('.table-source').inputValue(),'one-miss');
  assert.equal(new URL(page.url()).searchParams.has('fixture'),false);
  assert.deepEqual(errors,[]);
  console.log('Worker, visible operations, camera pixels, calls, pause, raw highlights, reset, shove, variants and layout passed');
}finally{await browser.close()}
