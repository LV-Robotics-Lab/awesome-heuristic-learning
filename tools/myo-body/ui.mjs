// Exercise the actual gallery route, worker, pause controls and responsive UI.
// Run on a local installation with headless Chrome. The page has no external
// network access beyond the pinned, verified model wheel. Images are optional local review aids.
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
async function load(q='myoTask=body'){
  await page.goto(site+'/?'+q+'#myo-reach',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.mb-badge,.failure',{timeout:35000});
  assert.equal(await page.locator('.failure').count(),0);
  await page.waitForSelector('.myo-options .dex-check:enabled');
  await wait(()=>globalThis.lastFrame?.reach?.n===0);
  assert.equal(await page.locator('.mb-rack option').count(),354);
  assert.equal(await page.locator('.myo-system').inputValue(),'body');
  assert.equal(await page.locator('.hand-modes [aria-pressed=true]').getAttribute('data-hand'),'myo-reach');
}
async function snapshot(){
  return page.evaluate(()=>{
    const s=globalThis.lastFrame,r=s.reach;
    return {time:s.time,step:r.n,seed:r.seed,mode:r.mode,key:r.mark?.key,policy:r.policy,src:r.mark?.line,fn:r.mark?.fn,
      peak:r.peak,success:r.success,strict:r.strict,history:r.history.join(' '),
      done:s.done,line:s.line,obs:Array.from(r.path||r.tips).join(','),calls:s.trace.ops.map(op=>op.owner)};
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
    const ui=['.myo-options','.mb-inset>div','.mb-rack','.mb-strip','.home','.mb-inset>b','.mb-badge'];
    if(document.querySelector('.mb-detail:not([hidden])'))ui.push('.mb-detail');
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
  assert.equal(initial.seed,15970075);
  assert.equal(initial.line,-1);
  const canvas=page.locator('canvas.robot-view');
  const fingerprint=()=>canvas.evaluate(async el=>{
    const pixels=await new Promise(resolve=>el.toBlob(resolve));
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256',await pixels.arrayBuffer()))].join(',');
  });
  const startView=await fingerprint();
  const area=await canvas.boundingBox();
  await page.mouse.move(area.x+area.width*.48,area.y+area.height*.47);
  await page.mouse.down();await page.mouse.move(area.x+area.width*.64,area.y+area.height*.55,{steps:3});await page.mouse.up();
  assert.notEqual(await fingerprint(),startView);
  assert.equal((await snapshot()).obs,initial.obs);await click('.home');
  check('orbit keeps the observation');
  const seen=[];
  for(let i=0;i<6;i++)seen.push((await step()).key);
  assert.deepEqual(seen,['B15','B22','W155','W42','W47','W70']);
  const chose=await snapshot();
  assert.equal(initial.obs,chose.obs);
  assert.ok(chose.calls.some(s=>s.endsWith('Controller.__call__ › choose')));
  await snap('choice');
  await click('.exec-button');
  assert.ok((await text('.exec-list')).includes('choose'));
  await click('.exec-button');
  await click('.bench [data-version=raw]');
  assert.ok((await text('.compact')).includes('class ActivationFeedback:'));
  const again=await step();
  assert.equal(again.src,70);
  assert.match(await text('.watch output'),/whole_body.py.*L70/);
  assert.ok(await page.evaluate(()=>CSS.highlights.has('myo-line')));
  await snap('source');
  await click('.bench [data-version=guide]');
  assert.match(await text('.guide-text'),/blend|354|reach/);
  await click('.bench [data-version=trace]');
  let changed=false;
  for(let i=0;i<25;i++){
    const f=await step();
    if(f.step){assert.equal(f.step,1);assert.notEqual(f.obs,initial.obs);changed=true;break}
  }
  assert.ok(changed);
  await click('.dex-check');await wait(()=>lastFrame.reach.mark?.key==='W118');
  const reflex=await snapshot();
  assert.equal(reflex.step,65);
  assert.equal(reflex.src,118);
  assert.ok(reflex.calls.some(s=>s.endsWith('Controller.__call__ › adjust')));
  await snap('reflex');
  await click('.mb-zoom');await click('.mb-xray');
  await page.selectOption('.mb-rack select','215');
  await snap('muscle');
  assert.equal((await snapshot()).obs,reflex.obs);
  await click('.home');
  const ok=await finish();
  assert.ok(ok.success&&!ok.strict&&Math.abs(ok.peak-22.43917)<.0001);
  assert.equal(ok.history.split(' ').length,15);
  await snap('completed');
  check('feedback',{first:seen,reflex:reflex.step,seed:ok.seed,peak:ok.peak});
  for(const width of [320,350,375,390,410,460,525,575,620,640,800,1024,1280]){
    await page.setViewportSize({width,height:900});await page.waitForTimeout(160);
    await checkSize();
  }
  await click(".bench .reset");await wait(()=>!lastFrame.done);
  await page.selectOption('.body-policy','open');
  await wait(()=>lastFrame.reach.policy==='open'&&lastFrame.reach.n===0);
  await page.waitForSelector('.dex-check:enabled');
  assert.match(page.url(),/myoPolicy=open/);
  await click('.dex-check');await wait(()=>lastFrame.reach.mark?.key==='P20');
  const plan=await snapshot();
  assert.equal(plan.step,0);assert.equal(plan.obs,initial.obs);
  assert.ok(plan.calls.some(s=>s.endsWith('plan › _body')));
  await snap('plan');
  const miss=await finish();
  assert.equal(miss.seed,ok.seed);
  assert.ok(!miss.success&&Math.abs(miss.peak-27.48466)<.0001);
  check('open loop',{seed:miss.seed,peak:miss.peak});
  await page.setViewportSize({width:390,height:844});
  await load('lang=zh&myoTask=body&myoGoal=fixed');
  await snap('phone');await checkSize();
  const fixed=await finish();
  assert.ok(fixed.success&&fixed.strict);
  check('fixed',{seed:fixed.seed,policy:fixed.policy,peak:fixed.peak});
  await snap('phone-result');
  for(const width of [320,375,414,610,768,1024,1280]){
    await page.setViewportSize({width,height:900});await page.waitForTimeout(150);await checkSize();
  }
  await page.selectOption('.myo-system','hand');
  await wait(()=>lastFrame.reach?.tips?.length===15);
  assert.ok(!page.url().includes('myoTask='));
  await page.waitForSelector('.myo-options .dex-check:enabled');
  await page.selectOption('.myo-system','body');
  await wait(()=>lastFrame.reach?.path?.length===3);
  assert.match(page.url(),/myoTask=body/);
  check('return through hand picker');
  assert.deepEqual(errors,[]);
  if(output)await writeFile(join(output,'ui.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
}finally{await run.close()}
