// Exercise the actual gallery route, worker, pause controls and responsive UI.
// Run on a local installation with headless Chrome. The page has no external
// network access. Images are optional local review aids.
import {open} from './server.mjs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const docs=process.env.DOCS||fileURLToPath(new URL('../../docs/',import.meta.url));
const output=process.argv[2]?resolve(process.argv[2]):null;
if(output)await mkdir(output,{recursive:true});
const run=await open(docs,1440,970);
const {page,errors,site,version}=run;
const report={version,checks:[]};
const check=(name,data={})=>report.checks.push({name,...data});
const wait=fn=>page.waitForFunction(fn,null,{timeout:35000});
const click=s=>page.locator(s).click({timeout:10000});
const text=s=>page.locator(s).textContent();
const snap=async name=>{
  if(output)await page.locator('.bench').screenshot({path:join(output,name+'.png')});
};
async function load(q=''){
  await page.goto(site+'/?'+q+'#myo-reach',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.myo-probe,.failure',{timeout:35000});
  assert.equal(await page.locator('.failure').count(),0);
  await page.waitForSelector('.myo-options .dex-check:enabled');
  await wait(()=>globalThis.lastFrame?.reach?.n===0);
  assert.equal(await page.locator('.myo-bars button').count(),39);
  assert.equal(await page.locator('.myo-goals button').count(),5);
  assert.equal(await page.locator('.hand-modes [aria-pressed=true]').getAttribute('data-hand'),'myo-reach');
}
async function snapshot(){
  return page.evaluate(()=>{
    const s=globalThis.lastFrame,r=s.reach;
    return {time:s.time,step:r.n,seed:r.seed,mode:r.mode,src:r.mark?.src,fn:r.mark?.fn,
      peak:r.peak,success:r.success,strict:r.strict,history:r.history.join(' '),
      done:s.done,line:s.line,obs:Array.from(r.tips).join(','),calls:s.trace.ops.map(op=>op.owner)};
  });
}
async function step(){
  const n=await page.evaluate(()=>globalThis.packets);
  await click('.bench .step');
  await page.waitForFunction(n=>globalThis.packets>n,n);
  return snapshot();
}
async function finish(){
  await click('.pool-finish');
  await wait(()=>globalThis.lastFrame?.done);
  return snapshot();
}
async function checkSize(){
  const size=await page.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    const ui=['.myo-options','.myo-view','.myo-rack','.myo-window','.home','.myo-goals'];
    const rects=ui.map(s=>rect(s)),conflicts=[];
    for(let i=0;i<ui.length;i++)for(let j=i+1;j<ui.length;j++){
      const a=rects[i],b=rects[j];
      if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&
         Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)conflicts.push(ui[i]+' × '+ui[j]);
    }
    const scene=rect('.viewport');
    const cropped=ui.filter((_,i)=>rects[i].x<scene.x-1||rects[i].right>scene.right+1||
      rects[i].bottom>scene.bottom+1||rects[i].top<scene.y-1);
    const head=rect('.stage-head');
    const family=[...document.querySelectorAll('.hand-modes button')].filter(el=>{
      const r=el.getBoundingClientRect();
      return r.x<head.x-1||r.right>head.right+1||r.top<head.top-1||r.bottom>head.bottom+1;
    }).length;
    return {width:innerWidth,lang:document.documentElement.lang,conflicts,cropped,family,
      overflow:document.querySelector('.bench').scrollWidth-document.querySelector('.bench').clientWidth};
  });
  check('layout',size);
  assert.deepEqual(size.conflicts,[],JSON.stringify(size));
  assert.deepEqual(size.cropped,[],JSON.stringify(size));
  assert.equal(size.family,0,JSON.stringify(size));
  assert.ok(size.overflow<2,JSON.stringify(size));
}
try{
  await page.emulateMedia({reducedMotion:'reduce'});
  // Passively copy delivered packets. Do not alter or seed the simulation.
  await page.addInitScript(()=>{
    globalThis.packets=0;
    const BrowserWorker=Worker;
    globalThis.Worker=class extends BrowserWorker{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data})=>{
          if(data.reach){globalThis.lastFrame=data;globalThis.packets++}
        });
      }
    };
  });
  await load();await snap('reset');await checkSize();
  const initial=await snapshot();
  assert.equal(initial.seed,15970000);
  assert.equal(initial.line,-1);
  const canvas=page.locator('canvas.robot-view');
  const fingerprint=()=>canvas.evaluate(async el=>{
    const pixels=await new Promise(resolve=>el.toBlob(resolve));
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256',await pixels.arrayBuffer()))].join(',');
  });
  const startView=await fingerprint();
  const area=await canvas.boundingBox();
  await page.mouse.move(area.x+area.width*.48,area.y+area.height*.47);
  await page.mouse.down();
  await page.mouse.move(area.x+area.width*.64,area.y+area.height*.55,{steps:3});
  await page.mouse.up();
  assert.notEqual(await fingerprint(),startView);
  assert.equal((await snapshot()).obs,initial.obs);
  await click('.home');
  check('orbit keeps initial observation');
  const seen=[];
  for(let i=0;i<5;i++)seen.push((await step()).src);
  assert.deepEqual(seen,[433,186,43,25,53]);
  const before=await snapshot();
  assert.equal(initial.obs,before.obs);
  await click('.exec-button');
  const calls=await text('.exec-list');
  for(const fn of ['Controller.step','BurstCorrection.step','FingerSpread.step','HoldPulse.step','Shift.step','Reflex.step','drive','cap'])
    assert.ok(calls.includes(fn),fn);
  await click('.exec-button');
  for(let i=0;i<24;i++){
    const f=await step();
    if(f.step){assert.equal(f.step,1);assert.notEqual(f.obs,initial.obs);break}
  }
  assert.equal((await snapshot()).step,1);
  check('initial pauses',{source:seen});
  await click('.myo-options .dex-check');
  await wait(()=>lastFrame.reach.mark?.src===471);
  const picked=await snapshot();
  assert.equal(picked.step,74);assert.equal(picked.fn,'choose');
  assert.equal(await page.locator('.myo-scores:visible').count(),1);
  await snap('choice');
  await click('.myo-tables');
  await page.waitForSelector('.myo-table-panel[open]');
  assert.equal(await page.locator('.myo-cells span').count(),39);
  assert.equal(await page.locator('.myo-table-nav select').last().inputValue(),'81');
  if(output)await page.locator('.myo-table-panel').screenshot({path:join(output,'table.png')});
  await page.locator('.myo-table-nav select').first().selectOption('burst');
  assert.equal(await page.locator('.myo-table-nav select').last().locator('option').count(),130);
  await click('.myo-table-heading button');
  await click('.bench [data-version=raw]');
  assert.ok((await text('.compact')).includes('class Controller(BurstCorrection):'));
  assert.ok(await page.evaluate(()=>CSS.highlights.has('myo-line')));
  const ranked=await step();
  assert.equal(ranked.src,451);assert.equal(ranked.obs,picked.obs);
  await snap('source');
  assert.match(await text('.watch output'),/L451/);
  await click('.bench [data-version=guide]');
  assert.match(await text('.guide-text'),/five/);
  await click('.bench [data-version=trace]');
  await click('.myo-goals button:nth-of-type(2)');
  await click('.myo-bars button[data-j="9"]');
  await click('.myo-view');
  await snap('tendons');
  await click('.home');
  assert.equal(await page.locator('.myo-view').getAttribute('aria-pressed'),'false');
  assert.equal((await snapshot()).obs,picked.obs);
  check('rank and tables',{firstRow:81,secondStop:ranked.src});
  const complete=await finish();
  assert.ok(complete.success&&!complete.strict);
  assert.equal(complete.history.split(' ').length,15);
  check('first seed',{seed:complete.seed,peak:complete.peak,success:complete.success,strict:complete.strict});
  await snap('completed');
  await page.selectOption('.myo-options select','15970037');
  await wait(()=>lastFrame.reach.seed===15970037);
  await page.waitForSelector('.myo-options .dex-check:enabled');
  const miss=await finish();
  assert.ok(!miss.success&&miss.history.includes('false'));
  check('counterexample',{seed:miss.seed,peak:miss.peak,success:miss.success});
  await snap('miss');
  for(const width of [320,350,375,410,525,640,800,1024]){
    await page.setViewportSize({width,height:860});await page.waitForTimeout(100);
    await checkSize();
  }
  await page.setViewportSize({width:390,height:844});
  await load('lang=zh&myoGoal=fixed');
  await snap('phone');await checkSize();
  await click('.dex-check');
  await wait(()=>lastFrame.reach.mark?.src===424);
  assert.equal((await snapshot()).step,58);
  assert.equal((await snapshot()).mode,'fixed');
  await click('.myo-tables');
  if(output)await page.locator('.myo-table-panel').screenshot({path:join(output,'phone-table.png')});
  await click('.myo-table-heading button');
  const fixed=await finish();
  assert.ok(fixed.success&&fixed.strict);
  await snap('phone-result');
  check('fixed',{seed:fixed.seed,peak:fixed.peak,source:424});
  await page.selectOption('.myo-options select','custom');
  await page.locator('.myo-options input').fill('0');
  await page.locator('.myo-options input').press('Enter');
  await wait(()=>lastFrame.reach.seed===0);
  await page.waitForSelector('.myo-probe');
  assert.equal((await snapshot()).mode,'random');
  assert.match(page.url(),/myoSeed=0/);
  check('custom seed',{seed:0});
  for(const width of [320,375,414,610,768,1024,1280]){
    await page.setViewportSize({width,height:900});await page.waitForTimeout(100);
    await checkSize();
  }
  await click('[data-hand="ball"]');
  await page.waitForSelector('[data-hand="ball"][aria-pressed=true]');
  assert.ok(!page.url().includes('myoSeed='));
  await page.waitForSelector('.bench .step:enabled',{timeout:20000});
  await click('[data-hand="myo-reach"]');
  await page.waitForSelector('.myo-probe');
  assert.equal((await snapshot()).seed,15970000);
  check('single-ball return');
  assert.deepEqual(errors,[]);
  if(output)await writeFile(join(output,'ui.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
}finally{await run.close()}
