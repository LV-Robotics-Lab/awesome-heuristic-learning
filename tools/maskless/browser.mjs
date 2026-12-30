// Test the actual gallery route and worker. No evaluator inputs are served here.
import {launch} from './harness.mjs';
import {resolve} from 'node:path';
import {mkdirSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {upstream} from '../../docs/lab/maskless/manifest.js';

delete process.env.MASKLESS_REFERENCE;
const {page,origin,close,errors}=await launch(process.argv.find(s=>/^https?:/.test(s)));
const inputs=JSON.parse(readFileSync(new URL('../../docs/lab/maskless/inputs.json',import.meta.url)));
const native=JSON.parse(readFileSync(new URL('./native.json',import.meta.url)));
const q=s=>page.locator(s),bench=q('.bench.maskless'),canvas=q('.ms-canvas');
const play=q('.maskless .toggle'),step=q('.maskless .step'),frame=q('.ms-next'),end=q('.ms-end');
const view=q('.ms-view'),clip=q('.ms-clip'),model=q('.ms-model'),watch=q('.maskless .watch output');
const status=q('.ms-status'),values=()=>q('.ms-numbers output').allTextContents();
const state=()=>bench.evaluate(el=>({...el.dataset}));
const wait=name=>q('.maskless[data-operation="'+name+'"]').waitFor();
const version=name=>q('.maskless [data-version="'+name+'"]').click();
const loading=()=>q('.maskless .step:enabled').waitFor({timeout:50000});
const stopped=()=>q('.maskless .runstate').evaluate(el=>el.textContent);
const sha=data=>createHash('sha256').update(data).digest('hex');
const picture=()=>canvas.evaluate(el=>{
  const bytes=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
  let x=2166136261;
  for(let i=0;i<bytes.length;i++)x=Math.imul(x^bytes[i],16777619);
  return x;
});
async function exactRGB(key,index){
  const digest=await canvas.evaluate(async el=>{
    const src=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
    const data=new Uint8Array(el.width*el.height*3);
    for(let i=0,k=0;i<src.length;i++)if(i%4<3)data[k++]=src[i];
    const hash=await crypto.subtle.digest('SHA-256',data);
    return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
  });
  assert.equal(digest,inputs[key].frames[index][2]);
}
async function shot(label){
  if(!process.env.MASKLESS_SHOTS)return;
  mkdirSync(process.env.MASKLESS_SHOTS,{recursive:true});
  await bench.screenshot({path:resolve(process.env.MASKLESS_SHOTS,label+'.png')});
}
async function fits(width){
  await page.setViewportSize({width,height:960});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const overflow=await page.evaluate(()=>{
    const nodes=document.querySelectorAll('.maskless,.maskless .stage,.maskless .stage-head,.ms-toolbar,.ms-screen,.ms-details,.maskless .editor,.maskless .editor-head,.maskless .tools,.maskless .measure,.maskless .watch,.ms-files,.ms-text,.ms-guide,.ms-numbers,.listing .statement');
    return [...nodes].filter(e=>e.clientWidth&&e.scrollWidth-e.clientWidth>2).map(e=>[e.className,e.scrollWidth,e.clientWidth]);
  });
  assert.deepEqual(overflow,[],'overflow at '+width+' '+JSON.stringify(overflow));
  const visible=await page.evaluate(()=>{
    const row=document.querySelector('.maskless .listing .on .statement');
    if(!row?.clientWidth)return true;
    const a=row.getBoundingClientRect(),b=row.closest('.scrollcode').getBoundingClientRect();
    return a.top>=b.top-1&&a.bottom<=b.bottom+1;
  });
  assert.ok(visible,'selected operation outside code viewport at '+width);
}
async function scrub(index){
  await q('.ms-history').evaluate((input,n)=>{input.value=n;input.dispatchEvent(new Event('input'))},index);
  assert.equal((await state()).frame,String(index));
}
async function ready(){
  await loading();
  assert.equal((await state()).position,'0');
  assert.equal((await state()).frame,'0');
}
async function one(){
  const previous=Number((await state()).position);
  await step.click();
  await q('.maskless[data-position="'+(previous+1)+'"]').waitFor();
}
async function complete(){
  await end.click();
  await q('.maskless[data-frame="59"][data-operation="previous"]').waitFor({timeout:35000});
  assert.equal(await end.isDisabled(),true);
}
async function matching(key,index){
  const expected=native.runs[key].rows[index-1].area;
  const actual=(await values()).map(x=>Number(x.replace(/[^0-9]/g,'')));
  assert.deepEqual(actual,expected,key+' '+index);
}
const monitor=[];
page.on('response',r=>{if(r.ok()&&r.url().match(/maskless/i))monitor.push(r.url())});
page.on('pageerror',e=>console.error(e.stack));
page.on('console',m=>{if(m.type()==='error'&&!m.text().startsWith('Failed to load resource'))console.error(m.text().slice(0,460))});
page.setDefaultTimeout(12000);
try{
  await page.goto(origin+'/?lang=en#maskless');
  await ready();
  assert.equal(await clip.inputValue(),'rink');assert.equal(await model.inputValue(),'kernel');
  assert.equal(await canvas.getAttribute('data-view'),'labels');
  const original=await picture(),areas=await values();
  assert.equal(areas.length,2);
  await shot('start');await fits(1360);
  await view.selectOption('rgb');
  assert.notEqual(await picture(),original);await exactRGB('rink',0);
  await view.selectOption('auto');
  await one();await wait('seed');
  await frame.click();await q('.maskless[data-frame="1"][data-operation="previous"]').waitFor();
  assert.equal((await state()).frame,'1');assert.equal((await state()).focus,'output');
  await scrub(0);await one();await wait('input');
  assert.deepEqual(await values(),['—','—']);
  await view.selectOption('posterior');assert.equal(await canvas.getAttribute('data-view'),'rgb');
  await view.selectOption('auto');
  for(let i=0;i<6;i++)await one();
  assert.equal((await state()).operation,'search');
  const a=await picture();
  for(let i=0;i<10;i++)await one();
  assert.notEqual(await picture(),a);
  assert.match(await watch.textContent(),/121\/121/);
  await shot('search');
  await q('.maskless .exec-button').click();
  const visits=q('.maskless .exec-list li');
  assert.equal(await visits.count(),17);
  assert.match(await visits.last().textContent(),/track › b › uniform_filter ×11/);
  await visits.nth(6).locator('button').click();
  assert.equal(await picture(),a);
  await version('raw');
  assert.match(await q('.ms-text mark').textContent(),/C\+=/);
  await shot('raw');
  for(const [file,digest] of Object.entries(upstream)){
    await q('.ms-files select').selectOption(file);
    const source=await q('.ms-text code').evaluateAll(cs=>cs.map(c=>c.textContent).join('\n'));
    assert.equal(sha(source),digest,file+' listing');
  }
  await version('trace');
  await frame.click();await wait('previous');await matching('rink-kernel',1);
  await q('.maskless [data-kind=smooth] button').click();
  assert.equal(await canvas.getAttribute('data-view'),'posterior');
  assert.deepEqual(await values(),['—','—']);
  await shot('posterior');
  const bounds=await canvas.boundingBox();
  await page.mouse.move(bounds.x+bounds.width*.18,bounds.y+bounds.height*.56);
  await q('.ms-lens').waitFor();
  assert.match(await q('.ms-probe').textContent(),/≈/);
  await shot('probe');
  await page.mouse.move(0,0);
  await one();await wait('update');
  await one();await wait('output');await matching('rink-kernel',1);
  await one();await wait('previous');
  await end.click();
  await page.waitForFunction(()=>Number(document.querySelector('.maskless').dataset.frame)>=5);
  await play.click();const paused=await state();
  await page.waitForTimeout(260);assert.deepEqual(await state(),paused);
  await one();await wait('input');
  await complete();
  await matching('rink-kernel',59);
  for(const index of [20,21,22,33,59]){
    await scrub(index);await matching('rink-kernel',index);
    if(index===21){
      assert.equal((await state()).focus,'output');
      assert.match(await watch.textContent(),/px/);
      await shot('contact');
    }
  }
  await scrub(22);
  await q('.maskless [data-kind=support] button').click();
  await shot('support');
  await q('.ms-edit').click();await wait('edit');
  await q('.ms-class').selectOption('0');
  await canvas.focus();await canvas.press('ArrowRight');await canvas.press('Space');
  await q('.ms-class').selectOption('1');await canvas.press('Space');
  assert.equal(await q('.ms-drawing').isVisible(),true);
  assert.equal(await q('.maskless .exec-bar').isVisible(),false);
  await shot('brush');
  const edited=await values();
  assert.notDeepEqual(edited,areas);
  const box=await canvas.boundingBox();
  await page.mouse.move(box.x+box.width*.4,box.y+box.height*.48);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width*.43,box.y+box.height*.51,{steps:3});
  await page.mouse.up();
  assert.notDeepEqual(await values(),edited);
  await q('.ms-apply').click();await ready();
  assert.equal((await state()).edited,'true');
  assert.notEqual(await picture(),original);
  await frame.click();
  await q('.maskless[data-frame="1"][data-operation="previous"]').waitFor();
  assert.notDeepEqual((await values()).map(x=>Number(x.replace(/[^0-9]/g,''))),native.runs['rink-kernel'].rows[0].area);
  await q('.ms-edit').click();await q('.ms-revert').click();await q('.ms-apply').click();await ready();
  assert.equal(await picture(),original);assert.equal((await state()).edited,'false');
  await model.selectOption('refine');await ready();
  await end.click();await q('.maskless .reset').click();await ready();
  await page.waitForTimeout(220);assert.equal((await state()).position,'0');
  await complete();await matching('rink-refine',59);
  await version('guide');assert.match(await q('.ms-reading').textContent(),/ZemingL/);
  await fits(390);await version('raw');await fits(320);await version('trace');
  await shot('narrow');
  await q('.maskless .enlarge').click();await page.keyboard.press('Escape');
  assert.equal(await bench.evaluate(e=>e.classList.contains('expanded')),false);
  await fits(1360);
  await clip.selectOption('chair');await ready();
  assert.equal(new URL(page.url()).searchParams.get('maskClip'),'chair');
  assert.equal(new URL(page.url()).searchParams.get('maskMode'),'refine');
  await complete();await matching('chair-refine',59);
  await scrub(8);await shot('reflection');
  await view.selectOption('rgb');await exactRGB('chair',8);
  assert.equal((await state()).focus,'input');
  await view.selectOption('posterior');
  assert.equal((await state()).focus,'align');
  await q('.maskless [data-kind=align] button').click();
  assert.equal(await canvas.getAttribute('data-view'),'posterior');
  await q('.check-toggle').click();assert.match(await q('#run-checks').innerText(),/236/);
  await q('.check-toggle').press('Escape');
  await q('.lab-tabs a[href="#commands"]').click();
  await bench.waitFor({state:'detached'});
  for(const k of ['maskClip','maskMode'])assert.equal(new URL(page.url()).searchParams.has(k),false);
  await page.goto(origin+'/?lang=zh&maskClip=chair#maskless');await ready();
  assert.match(await q('.ms-edit').textContent(),/编辑首帧/);
  assert.equal(await clip.inputValue(),'chair');
  await complete();await matching('chair-kernel',59);await shot('zh');
  await fits(390);await shot('zh-mobile');await fits(320);
  await q('.ms-edit').click();await fits(320);await q('.ms-cancel').click();
  await fits(1360);
  assert.match(await stopped(),/已完成/);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(origin+'/?lang=en#maskless');
  await q('.maskless .speed select').selectOption('4');
  await page.waitForFunction(()=>Number(document.querySelector('.maskless')?.dataset.frame)>=4,null,{timeout:55000});
  await play.click();
  const live=await state();
  assert.equal(live.operation,'previous');
  assert.equal(live.focus,'output');
  await matching('rink-kernel',Number(live.frame));
  await page.waitForTimeout(260);
  assert.deepEqual(await state(),live);
  assert.deepEqual(errors,[]);
  assert.ok(!monitor.some(u=>u.includes('/tools/')||u.includes('/_truth/')||u.includes('browser.json')||u.includes('native.json')));
  console.log('Pass. All four clips and trackers, source hashes, brush, pause, step, review, jumps, EN/zh, 320–1360.');
}catch(error){
  console.error(page.url(),await status.getAttribute('title').catch(()=>null));
  if(await bench.isVisible().catch(()=>false)){
    console.error(await state(),await watch.textContent());
    await shot('error').catch(()=>{});
  }
  throw error;
}finally{await close()}
