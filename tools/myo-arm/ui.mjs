// Exercise the actual gallery route, worker, pause controls and responsive UI.
// Run on a local installation with headless Chrome. The page has no external
// network access beyond the two pinned, verified model wheels. Images are optional local review aids.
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
const wait=fn=>page.waitForFunction(fn,null,{timeout:65000});
const click=s=>page.locator(s).click({timeout:10000});
const text=s=>page.locator(s).textContent();
const snap=async name=>{
  if(output)await page.locator('.bench').screenshot({path:join(output,name+'.png')});
};
async function load(q='myoTask=arm'){
  await page.goto(site+'/?'+q+'#myo-reach',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.mb-badge,.failure',{timeout:65000});
  assert.equal(await page.locator('.failure').count(),0);
  await page.waitForSelector('.myo-options .dex-check:enabled');
  await wait(()=>globalThis.lastFrame?.reach?.n===0);
  assert.equal(await page.locator('.mb-rack option').count(),50);
  assert.equal(await page.locator('.myo-system').inputValue(),'arm');
  assert.equal(await page.locator('.hand-modes [aria-pressed=true]').getAttribute('data-hand'),'myo-reach');
}
async function snapshot(){
  return page.evaluate(()=>{
    const s=globalThis.lastFrame,r=s.reach;
    return {time:s.time,step:r.n,index:r.index,j:r.j,N:r.N,round:r.round,sigma:r.sigma,mode:r.mode,key:r.mark?.key,policy:r.policy,src:r.mark?.line,fn:r.mark?.fn,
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
  // The muscle renderer uses ResizeObserver. Wait until its WebGL viewport
  // has crossed the same resize boundary as the page controls.
  await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())))));
  const size=await page.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    const ui=['.myo-system','.mb-inset>div','.mb-rack','.mb-strip','.home','.mb-inset>b','.mb-badge','.arm-path','.arm-method','.arm-noise','.dex-check','.pool-finish'].filter(s=>rect(s).width>0);
    if(rect('.mb-plane').width)ui.push('.mb-plane');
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
  assert.equal(initial.index,24);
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
  for(let i=0;i<4;i++)seen.push((await step()).key);
  assert.deepEqual(seen,['T72','M66','M26','M51']);
  const plan=await snapshot();
  assert.equal(initial.obs,plan.obs);
  assert.ok(plan.calls.some(s=>s.endsWith('feedforward › features › smooth')));
  await click('.exec-button');
  assert.ok((await text('.exec-list')).includes('features'));
  await click('.exec-button');
  await click('.bench [data-version=raw]');
  assert.ok((await text('.compact')).includes('class Correct:'));
  const through=await step();
  assert.equal(through.src,26);
  assert.match(await text('.watch output'),/motor.py.*L26/);
  assert.ok(await page.evaluate(()=>CSS.highlights.has('myo-line')));
  await snap('source');
  await click('.arm-gains');
  await page.waitForSelector('.arm-gains-panel[open]');
  assert.equal(await page.locator('.arm-matrix tbody tr').count(),83);
  assert.equal(await page.locator('.arm-matrix tbody button').count(),249);
  await click('.arm-matrix [data-at="248"]');
  assert.match(await text('.arm-gains-panel output'),/gain\[82, 2\] = /);
  await click('.arm-gains-panel .myo-table-heading button');
  assert.equal((await snapshot()).obs,through.obs);
  check('249 gain values without advancing the arm');
  await click('.bench [data-version=guide]');
  assert.match(await text('.guide-text'),/path|50|target/);
  await click('.bench [data-version=trace]');
  for(let i=0;i<9;i++)await step();
  let x=await snapshot();
  assert.equal(x.key,'T42b');
  assert.equal(x.step,1);assert.notEqual(x.obs,initial.obs);
  await click('.dex-check');await wait(()=>lastFrame.reach.mark?.key==='T50'&&lastFrame.reach.n===150);
  const start=await snapshot();
  assert.equal(start.j,0);assert.equal(start.N,276);
  assert.equal((await step()).key,'M87');
  const next=await step();
  assert.equal(next.src,91);
  assert.ok(next.calls.some(s=>s.endsWith('run_gym › Correct.__call__')));
  await snap('feedback');
  await click('.mb-zoom');await click('.mb-xray');
  await page.selectOption('.mb-rack select','26');
  await snap('channel');
  assert.equal((await snapshot()).obs,next.obs);
  await click('.home');
  const ok=await finish();
  assert.ok(ok.success&&Math.abs(ok.peak-3.876995)<.0001);
  assert.equal(ok.history.split(' ').length,30);
  await snap('completed');await checkSize();
  check('feedback',{first:seen,correction:next.src,peak:ok.peak});
  for(const width of [320,350,375,390,410,460,525,575,620,640,800,1024,1280]){
    await page.setViewportSize({width,height:900});await page.waitForTimeout(150);
    await checkSize();
  }
  await page.setViewportSize({width:1440,height:970});
  async function reset(){
    await click(".bench .reset");await wait(()=>!lastFrame.done&&lastFrame.reach.n===0);
  }
  await reset();
  await click('.arm-noise');
  await wait(()=>lastFrame.reach.sigma===.01&&lastFrame.reach.n===0);
  await page.waitForSelector('.dex-check:enabled');
  assert.match(page.url(),/myoNoise=1/);
  await click('.dex-check');await wait(()=>lastFrame.reach.mark?.key==='T50'&&lastFrame.reach.n===150);
  const noisy=[];
  for(let i=0;i<5;i++)noisy.push((await step()).key);
  assert.deepEqual(noisy,['M87','M91','M92','M72','T40']);
  assert.equal((await snapshot()).src,40);
  await snap('noise');
  const noisyOk=await finish();
  assert.ok(noisyOk.success&&Math.abs(noisyOk.peak-4.914057)<.0001);
  check('same path feedback, noise on',{first:noisy,peak:noisyOk.peak});
  await reset();
  await page.selectOption('.arm-method','rehearsed');
  await wait(()=>lastFrame.reach.policy==='rehearsed'&&lastFrame.reach.n===0);
  await page.waitForSelector('.dex-check:enabled');
  assert.match(page.url(),/myoPolicy=rehearsed/);
  assert.equal((await step()).key,'T72');
  const practice=await step();
  assert.equal(practice.key,'A38');
  assert.ok(practice.calls.some(s=>s.endsWith('Arm.__init__ › Arm.step')));
  assert.match(page.url(),/myoNoise=1/);
  await click('.dex-check');
  await wait(()=>lastFrame.reach.mark?.key==='T50'&&lastFrame.reach.round===9);
  const frozen=await snapshot();
  assert.equal(frozen.step,150);
  assert.equal(frozen.j,0);assert.equal(frozen.round,9);
  assert.equal(await page.evaluate(()=>lastFrame.reach.outcomes.length),9);
  await snap('frozen');await checkSize();
  const open=await step();
  assert.equal(open.key,'T40');
  assert.ok(open.calls.every(s=>!s.includes('Correct')));
  const miss=await finish();
  assert.ok(!miss.success&&Math.abs(miss.peak-12.68888)<.0001);
  assert.ok(miss.history.includes('false'));
  check('rehearse and disturb',{round:miss.round,peak:miss.peak,open:open.key});
  await snap('miss');
  await reset();await click('.arm-noise');
  await wait(()=>lastFrame.reach.sigma===0&&lastFrame.reach.policy==='rehearsed'&&lastFrame.reach.n===0);
  await page.waitForSelector('.dex-check:enabled');
  const clean=await finish();
  assert.ok(clean.success&&Math.abs(clean.peak-2.63136)<.0001);
  check('same path rehearsed, noise off',{round:clean.round,peak:clean.peak});
  await page.setViewportSize({width:390,height:844});
  await load('lang=zh&myoTask=arm&myoPolicy=direct&myoPath=line&myoSample=demo');
  assert.equal(await page.locator('.arm-noise').isDisabled(),true);
  await snap('phone');await checkSize();
  const demo=await finish();
  assert.ok(demo.success&&Math.abs(demo.peak-11.23841)<.0001);
  check('author line demo, direct',{steps:demo.j,peak:demo.peak});
  await snap('phone-result');
  for(const width of [320,375,414,610,768,1024,1280]){
    await page.setViewportSize({width,height:900});await page.waitForTimeout(150);await checkSize();
  }
  await page.setViewportSize({width:375,height:880});
  await reset();
  await page.selectOption('.arm-path','circle/2');
  await wait(()=>lastFrame.reach.mode==='circle'&&lastFrame.reach.index===2);
  assert.match(page.url(),/myoSample=2/);
  await page.waitForSelector('.dex-check:enabled');
  await click('.dex-check');await wait(()=>lastFrame.reach.n===150);
  await snap('phone-circle');
  await checkSize();
  await page.selectOption('.myo-system','hand');
  await wait(()=>lastFrame.reach?.tips?.length===15);
  assert.doesNotMatch(page.url(),/myoTask|myoSample|myoPath|myoPolicy|myoNoise/);
  await page.waitForSelector('.myo-options .dex-check:enabled');
  await page.selectOption('.myo-system','body');
  await wait(()=>lastFrame.reach?.path?.length===3);
  assert.match(page.url(),/myoTask=body/);
  await page.waitForSelector('.myo-options .dex-check:enabled');
  await page.selectOption('.myo-system','arm');
  await wait(()=>lastFrame.reach?.reference?.length>300);
  assert.match(page.url(),/myoTask=arm/);
  check('arm to hand to body to arm');
  assert.deepEqual(errors,[]);
  if(output)await writeFile(join(output,'ui.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
}finally{await run.close()}
