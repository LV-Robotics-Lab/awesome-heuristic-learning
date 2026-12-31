// End-to-end checks. Only browser-visible buttons, annotations, RGB previews,
// source and pointer controls. No access to controller or simulator internals.
import {open} from './server.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

const [docs,out]=process.argv.slice(2);
assert(docs&&out);
const parts=process.env.SCREEN_GROUP?.split(',');
const wants=key=>!parts||parts.includes(key);
const pictures=process.env.SHOT_DIR;
if(pictures)mkdirSync(pictures,{recursive:true});
const pins=JSON.parse(readFileSync(new URL('upstream.json',import.meta.url)));
const {page,site,errors,version,close}=await open(docs,1440,950);
const test={browser:version,trials:[]};
const loc=s=>page.locator(s);
const read=s=>loc(s).textContent();
const attr=(s,k)=>loc(s).getAttribute(k);
const click=s=>loc(s).click({timeout:15000});
const watch=()=>read('.stack-bench .watch output');
async function shot(name,s='.stack-bench'){
  if(!pictures)return;
  await loc(s).screenshot({path:resolve(pictures,name+'.png'),animations:'disabled',timeout:15000});
}
async function ready(){
  await page.waitForSelector('.stack-bench .step:enabled,.failure',{timeout:50000});
  assert.equal(await loc('.failure').count(),0);
  await loc('.stack-scene').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelector('.stack-scene')?.width>300);
}
async function go(query){
  await page.goto(site+'/?task=stack'+query+'#jepa-copula',{waitUntil:'domcontentloaded'});
  await ready();
  assert.equal(await loc('.table-task').inputValue(),'stack');
  assert.equal(await loc('.table-layout option').count(),59);
  assert.equal(await attr('.stack-info','data-mode'),'fixture');
  assert.equal(await read('.elapsed'),'0.000 s');
}
async function record(label){
  const placed=await read('.measure span:first-child b');
  const state=await read('.runstate'),time=await read('.elapsed');
  const count=Number(await attr('.stack-info','data-tick'));
  assert.equal(time,(.002*count).toFixed(3)+' s');
  const row={label,placed,state,time,status:await read('.stack-info'),output:await watch()};
  test.trials.push(row);
  console.log(label,state,time,row.status,placed);
  writeFileSync(out,JSON.stringify(test,null,2)+'\n');
  return row;
}
async function checkpoint(){
  await click('.stack-next');
  await page.waitForSelector('.stack-bench .step:enabled,.failure',{timeout:45000});
  assert.equal(await loc('.failure').count(),0);
}
async function finish(label){
  await click('.piper-finish');
  await page.waitForFunction(()=>document.querySelector('.failure')||
    document.querySelector('.piper-finish')?.hidden,null,{timeout:210000});
  assert.equal(await loc('.failure').count(),0);
  return record(label);
}
async function layout(){
  return page.evaluate(()=>{
    const bounds=s=>document.querySelector(s).getBoundingClientRect();
    const viewport=bounds('.stack-scene');
    const header=bounds('.stack-bench .stage-head');
    const controls=[...document.querySelectorAll('.stack-bench .stage-head select,.stack-bench .elapsed')];
    const overflow=controls.filter(c=>{
      const r=c.getBoundingClientRect();
      return r.left<header.left-1||r.right>header.right+1||r.bottom>header.bottom+1||r.top<header.top-1;
    });
    const overlap=controls.filter((a,i)=>controls.slice(i+1).some(b=>{
      const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();
      return x.left<y.right-1&&x.right>y.left+1&&x.top<y.bottom-1&&x.bottom>y.top+1;
    }));
    return {width:viewport.width,height:viewport.height,
      documentOverflow:document.documentElement.scrollWidth-window.innerWidth,
      overflow:overflow.map(c=>c.className),overlap:overlap.map(c=>c.className)};
  });
}
async function projected(points){
  // Same camera used by the original test-play-drag.mjs. This projects known
  // test coordinates to screen pixels to provide pointer input, nothing else.
  await loc('.stack-scene').scrollIntoViewIfNeeded();
  if(await attr('.stack-bench .viewport','data-camera')!=='top')await loc('.stack-view').selectOption('top');
  assert.equal(await attr('.stack-bench .viewport','data-camera'),'top');
  return page.evaluate(async list=>{
    const T=await import(new URL('lab/copula/stack/r174/three.module.min.js',location.href).href);
    const {x,y,width:w,height:h}=document.querySelector('.stack-scene').getBoundingClientRect();
    const cam=new T.PerspectiveCamera(31,w/h,.005,12);
    const target=new T.Vector3(0,.048,0),offset=new T.Vector3(0,-.001,1.52);
    offset.setLength(Math.max(offset.length(),1.07*h/w/.55));
    cam.up.set(0,0,1);cam.position.copy(target).add(offset);
    cam.lookAt(target);cam.updateMatrixWorld();
    return list.map(([u,v])=>{
      const p=new T.Vector3(u,v,.005).project(cam);
      return [x+w*(1+p.x)/2,y+h*(1-p.y)/2];
    });
  },points);
}
async function verifyDrop(name){
  await page.waitForFunction(()=>/^(Manual|手动)/.test(document.querySelector('.stack-info')?.textContent)&&
    /(?:on P|叠在 P) · 1[45]\./.test(document.querySelector('.watch output')?.textContent),null,{timeout:60000});
  assert.equal(await attr('.stack-info','data-mode'),'manual');
  const row=await record(name);
  assert.match(row.state,/Paused|已暂停/);
  assert.match(row.output,/A (?:on|叠在) P/);
  assert.ok(parseFloat(row.output.split('·').pop())>14.5);
  assert.equal(await loc('.stack-next').isEnabled(),true);
}
async function inspect(){
  await click('.stack-camera');
  assert.equal(await loc('.stack-sheet').isVisible(),true);
  const views=[];
  for(const key of ['top','left','right']){
    await click('.stack-tabs button[data-frame='+key+']');
    const hash=await loc('.stack-raw-image').evaluate(async c=>{
      const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',a));
      return [c.width,c.height,Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')];
    });
    assert.deepEqual(hash.slice(0,2),[1440,800]);
    views.push(hash[2]);
  }
  assert.equal(new Set(views).size,3);
  assert.equal(await loc('.stack-strip canvas').count(),3);
  test.inspector={rgba:views,measurement:await loc('.stack-contact').innerText()};
  await shot('inspect','.stack-sheet');
  await loc('.stack-strip').scrollIntoViewIfNeeded();
  await shot('parallax','.stack-sheet');
  await click('.sheet-close');
}
async function verifySource(name){
  const picker=loc('.stack-file');
  await picker.selectOption(name);
  await page.waitForFunction(n=>document.querySelector('.compact a')?.href.endsWith('/'+n),name);
  const text=await loc('.compact').evaluate(e=>e.firstChild.textContent);
  assert.equal(createHash('sha256').update(text).digest('hex'),pins.sha256['experiments/letters/src/'+name]);
}
try{
  await page.emulateMedia({reducedMotion:'reduce'});
  if(wants('desktop')){
  await go('');
  test.desktop=await layout();
  await shot('initial');
  await click('.stack-bench .step');
  assert.match(await read('.listing .on .statement code'),/needsFrame/);
  assert.equal(await loc('.stack-thumb').isVisible(),false);
  await click('.stack-bench .step');
  assert.match(await read('.listing .on .statement code'),/readFrame/);
  assert.equal(await loc('.stack-thumb').isVisible(),true);
  await record('three exposures');
  await click('.stack-bench .exec-button');
  const paths=await read('.exec-list');
  assert.match(paths,/TableCamera.capture/);
  assert.match(paths,/sideViews/);
  assert.equal(paths.match(/readRenderTargetPixels/g)?.length,2); assert.match(paths,/×2/);
  assert.doesNotMatch(paths,/LetterEye.observe|Policy.step|mj_step/);
  await click('.stack-bench .exec-button');
  await checkpoint();
  const first=await record('height decision');
  assert.match(first.output,/A.*10\.\d+ mm/);
  await shot('decision');
  await inspect();
  await click('.stack-bench [data-version=guide]');
  assert.match(await read('.guide-text'),/hidden letter|oblique RGB/i);
  await click('.stack-bench [data-version=raw]');
  await verifySource('letter-recovery.js');
  await verifySource('policy-v2.js');
  await click('.stack-bench [data-version=trace]');
  for(let i=0;i<11;i++){
    await checkpoint();
    if((await read('.listing .on .statement code')).includes('loadedFingers'))break;
  }
  assert.match(await read('.listing .on .statement code'),/loadedFingers/);
  assert.match((await record('loaded lift')).status,/two fingers/);
  await shot('lift');
  await loc('.stack-view').selectOption('front');
  await shot('both-arms');
  assert.equal(await read('.elapsed'),'2.300 s');
  await click('.stack-bench .home');
  assert.equal(await loc('.stack-view').inputValue(),'close');
  const score=await finish('A on P preset');
  assert.equal(score.time,'19.370 s');
  assert.equal(score.placed,'4 / 4');
  await shot('settled');
  const [a,p]=await projected([[.1185,-.112],[.0395,-.112]]);
  await page.mouse.move(...a);await page.mouse.down();
  await page.mouse.move(...p,{steps:3});
  assert.match(await attr('.stack-drop','data-label'),/A on P/);
  await shot('holding');
  await page.mouse.up();
  await verifyDrop('mouse after completion');
  await click('.stack-camera');
  test.dragContact=await loc('.stack-contact').innerText();
  assert.match(test.dragContact,/Support load at release check · 0\.0[1-9]\d N/);
  await loc('.stack-contact').scrollIntoViewIfNeeded();
  await shot('release-check','.stack-sheet');
  await click('.sheet-close');
  assert.equal((await finish('mouse recovery')).placed,'4 / 4');
  await click('.stack-restack');
  await verifyDrop('short drag button');
  await click('.stack-bench .reset');
  await page.waitForFunction(()=>document.querySelector('.stack-info')?.dataset.tick==='0');
  assert.equal(await attr('.stack-info','data-mode'),'fixture');
  assert.equal(await loc('.stack-thumb').isVisible(),false);
  }
  if(wants('ee')){
  if(!wants('desktop'))await go('');
  await loc('.table-layout').selectOption('28');await ready();
  await loc('.table-revision').selectOption('single');await ready();
  assert.equal(await loc('.table-layout').inputValue(),'28');
  assert.match(page.url(),/revision=single/);
  await click('.stack-bench [data-version=raw]');await verifySource('agent.min.js');
  await click('.stack-bench [data-version=trace]');
  await click('.stack-bench .step');await click('.stack-bench .step');
  assert.match(await watch(),/1 × RGB/);
  const timeout=await finish('EE single camera');
  assert.match(timeout.status,/17 retries/);
  assert.equal(timeout.time,'50.000 s');
  await loc('.table-revision').selectOption('recovery');await ready();
  const repaired=await finish('EE recovery');
  assert.equal(repaired.time,'19.370 s');
  assert.equal(repaired.placed,'2 / 2');
  }
  if(wants('sides')){
  await go('&layout=46');
  await checkpoint();
  const wait=await record('camera outage');
  assert.match(wait.output,/Separate the letters/);
  assert.equal(wait.time,'0.000 s');
  await click('.stack-camera');
  async function imageNonempty(side){
    await click('.stack-tabs button[data-frame='+side+']');
    return loc('.stack-raw-image').evaluate(c=>
      new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer).some(x=>x!==0));
  }
  for(const view of ['top','left','right'])assert.equal(await imageNonempty(view),view==='top');
  await click('.sheet-close');
  for(let i=0;i<14&&parseFloat(await read('.elapsed'))<1.8;i++)await checkpoint();
  const resumed=await record('camera return');
  assert.equal(resumed.time,'1.800 s');
  assert.match(resumed.output,/10\.\d+ mm/);
  await click('.stack-camera');
  for(const view of ['top','left','right'])assert.equal(await imageNonempty(view),true);
  await click('.sheet-close');
  }
  if(wants('shift')){
  await go('&layout=58');
  await click('.stack-jump');
  await page.waitForSelector('.stack-bench .step:enabled,.failure',{timeout:160000});
  const at19=await record('published mouse input at 19.010');
  assert.equal(at19.time,'19.010 s');
  assert.equal(at19.placed,'1 / 4');
  await shot('shift-19');
  await click('.stack-jump');
  await page.waitForSelector('.stack-bench .step:enabled,.failure',{timeout:160000});
  const at32=await record('published mouse input at 32.798');
  assert.equal(at32.time,'32.798 s');
  assert.equal(at32.placed,'3 / 4');
  await shot('shift-32');
  assert.equal((await finish('Shift recovery')).placed,'4 / 4');
  }
  if(wants('touch')){
  await page.setViewportSize({width:390,height:844});
  await go('&layout=50&lang=zh');
  test.phone=await layout();
  const [from,to]=await projected([[.157,-.002],[-.048,.030]]);
  const touch=await page.context().newCDPSession(page);
  const drag=(type,[x,y]=[])=>touch.send('Input.dispatchTouchEvent',
    {type,touchPoints:x==null?[]:[{x,y,radiusX:5,radiusY:5,id:1}]});
  await drag('touchStart',from);
  await drag('touchMove',to);
  await shot('touch','.stack-bench .stage');
  await drag('touchEnd');
  await verifyDrop('touch while paused');
  await click('.stack-bench .toggle');
  await page.waitForFunction(()=>parseFloat(document.querySelector('.elapsed').textContent)>1,null,{timeout:40000});
  await click('.stack-bench .toggle');
  await record('pause during recovery');
  await shot('zh','.stack-bench .stage');
  assert.equal((await finish('touch recovery')).placed,'4 / 4');
  await loc('.table-layout').selectOption('47');await ready();
  const rejected=await finish('blank overhead');
  assert.equal(rejected.time,'0.000 s');
  assert.match(rejected.status,/首帧/);
  await loc('.table-task').selectOption('cube');
  await page.waitForSelector('.stack-bench',{state:'detached'});
  await loc('.table-task').selectOption('stack');await ready();
  assert.equal(await loc('.table-layout').inputValue(),'49');
  await record('return to stack');
  }
  for(const view of [test.desktop,test.phone].filter(Boolean)){
    assert.deepEqual(view.overflow,[]);
    assert.deepEqual(view.overlap,[]);
    assert.ok(view.documentOverflow<=0);
  }
  assert.deepEqual(errors,[]);
  writeFileSync(out,JSON.stringify(test,null,2)+'\n');
} catch(e){
  console.error('At',page.url(),errors);
  if(pictures)await page.screenshot({path:resolve(pictures,'error.png')}).catch(()=>{});
  throw e;
}finally{await close()}
