// Test the actual route, release downloads, worker messages, menus and layout.
import {open} from './server.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';

const run=await open({w:1440,h:960});
const {site,page,errors,version}=run;
const dir=process.argv[2]&&resolve(process.argv[2]);
if(dir)await mkdir(dir,{recursive:true});
const checks=[];
const check=(name,data={})=>{checks.push({name,...data});console.log(name,JSON.stringify(data))};
const click=s=>page.locator(s).click({timeout:7000});
const text=s=>page.locator(s).textContent();
const snap=async name=>{if(dir)await page.locator('.bench').screenshot({path:join(dir,name+'.png')})};
const wait=fn=>page.waitForFunction(fn,null,{timeout:20000});
async function pulse(){
  const start=await page.evaluate(()=>self.sequence);
  await click('.rg .cg-call');
  await page.waitForFunction(i=>self.sequence>i&&document.querySelector('.rg .cg-call:enabled'),start);
  return frame();
}
async function frame(){
  return page.evaluate(()=>{
    const v=self.latest;
    const p=v.lanes.find(k=>k.name===v.focus);
    return {id:v.focus,seed:v.seed,steps:v.lanes.map(x=>x.steps),state:p.state,frame:p.ticks,why:p.answer,done:v.done,
      phase:p.events.at(-1).phase,path:p.events.at(-1).path,line:p.events.at(-1).line,
      physics:p.physics.map(x=>x.path.at(-1)),count:p.helpers.filter(x=>['acc','accel'].includes(x.target)).reduce((s,v)=>s+v.n,0)};
  });
}
async function finish(){
  await click('.cg-end');
  await wait(()=>self.latest?.done);
  const f=await frame();
  assert.equal(await page.locator('.rg-lane[data-solved=true]').count(),f.steps.length);
  return f;
}
async function size(width){
  await page.setViewportSize({width,height:950});
  await page.waitForTimeout(135);
  const info=await page.evaluate(()=>{
    const get=s=>document.querySelector(s);
    const over=['.bench','.stage-head','.editor-head','.tools','.rg-sensors','.rg-race','.rg-observation','.measure']
      .map(s=>[s,get(s).scrollWidth-get(s).clientWidth]).filter(([,px])=>px>1);
    return {lang:document.documentElement.lang,width:innerWidth,over};
  });
  check('layout',info);
  assert.deepEqual(info.over,[]);
}
async function visit(lang='en',gauge='B1_2',seed='3088134597945439696'){
  await page.goto(site+'/?lang='+lang+'&env=acro&policy=gauges&gauge='+gauge+'&start='+seed+'#classic',
    {waitUntil:'domcontentloaded'});
  await page.waitForSelector('.rg .cg-call:enabled,.rg .cg-wait button:not([hidden]),.failure',{timeout:42000});
  if(!await page.locator('.rg .cg-call:enabled').count())throw Error((await text('.bench')).slice(0,500));
  await wait(()=>self.latest);
  assert.equal((await frame()).seed,seed);
  assert.equal((await frame()).id,gauge);
}
try{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    const W=self.Worker;
    self.sequence=0;
    self.Worker=class extends W{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data})=>{
          if(data.result?.lanes){
            self.latest=data.result;
            self.sequence++;
          }
        });
      }
    };
  });
  await visit();await snap('start');
  const first=await frame();
  assert.equal(await page.locator('.rg .cg-seed option').count(),400);
  assert.deepEqual(first.steps,[0,0]);assert.equal(first.phase,'input');
  const a=await pulse();assert.equal(a.phase,'pixels');
  assert.deepEqual(a.path,['decide','observe']);
  assert.deepEqual(first.state,a.state);await snap('pixels');
  const b=await pulse();assert.equal(b.phase,'estimate');
  const c=await pulse();assert.equal(c.phase,'prior');
  for(let k=0;k<40;k++){
    if((await frame()).phase==='decide')break;
    await pulse();
  }
  const chosen=await frame();
  assert.equal(chosen.phase,'decide');
  assert.deepEqual(first.state,chosen.state);
  assert.ok(chosen.count>0);
  await snap('decide');
  await click('.rg .exec-button');
  assert.match(await text('.rg-calls'),/advance.*step.*acc/s);
  await snap('calls');await click('.rg .exec-button');
  const done=await pulse();
  assert.equal(done.phase,'apply');assert.deepEqual(done.steps,[1,1]);
  assert.notDeepEqual(first.state,done.state);
  assert.equal(done.physics.filter(x=>x.endsWith('_dsdt')).length,4);
  check('from RGB to RK4',{stack:a.path,acc:chosen.count,physical:done.physics});
  await click('.rg [data-pane=source]');
  assert.match(await text('.rg .cg-code'),/def decide/);
  await snap('source');
  await click('.rg [data-pane=explain]');
  assert.match(await text('.cg-guide'),/4,096/);
  await click('.rg [data-pane=trace]');
  await click('.rg-lane[data-name=C1_2]');
  await wait(()=>self.latest.focus==='C1_2');
  assert.deepEqual((await frame()).steps,[1,1]);
  assert.match(page.url(),/gauge=C1_2/);
  await click('.rg .toggle');
  await wait(()=>self.latest.lanes[0].steps>=12);
  await click('.rg .toggle');
  await page.waitForTimeout(220);
  const mid=await frame();
  await snap('swing');
  await page.waitForTimeout(320);
  assert.deepEqual(mid,await frame());
  check('pause',{steps:mid.steps});
  const pair=await finish();
  assert.deepEqual(pair.steps,[76,64]);
  await snap('finished');
  check('first pair',{steps:pair.steps});
  for(const n of [1440,1200,1024,890,821,820,760,590,480,414,390,360,320])await size(n);
  await snap('small');
  await size(1280);
  for(const [id,steps] of [['2',[69,63]],['3',[71,63]],['0',[323]]]){
    await page.selectOption('.cg-policy',id);
    await wait(()=>!self.latest.done&&document.querySelector('.cg-call:enabled'));
    const r=await finish();
    assert.deepEqual(r.steps,steps);check('reset to '+id,{steps:r.steps});
  }
  await snap('initial-rule');
  await visit('zh','C3_2','4031476163120155714');
  await size(390);
  const flip=await finish();assert.deepEqual(flip.steps,[64,77]);
  await snap('counterexample');check('third pair reversal',{steps:flip.steps});
  for(const n of [320,375,520,610,850,925,1200])await size(n);
  await page.selectOption('.cg-seed','2108742464830733641');
  await wait(()=>self.latest.seed==='2108742464830733641'&&!self.latest.done);
  assert.equal(await page.evaluate(()=>self.latest.lanes[0].resetULP),1);
  await click('.cg-step');await wait(()=>self.latest.lanes[0].steps===1);
  await click('.rg .reset');await wait(()=>self.latest.lanes[0].steps===0);
  check('reset in wider range');
  await click('.rg+.lab-note .check-toggle');
  await wait(()=>document.querySelector('#run-checks:not([hidden])')?.dataset.method==='rgb-gauges/BROWSER.md');
  await page.selectOption('.cg-policy','golf');
  await page.waitForSelector('.cg:not(.rg) .cg-call:enabled');
  assert.doesNotMatch(page.url(),/gauge=/);
  await page.selectOption('.cg-policy','gauges');
  await page.waitForSelector('.rg .cg-call:enabled');
  check('through Gymnasium 1.4.0 and back');
  assert.deepEqual(errors,[]);
  if(dir)await writeFile(join(dir,'ui.json'),JSON.stringify({version,checks},null,2)+'\n');
} catch(err){
  console.error(err);
  console.error(await page.locator('.bench').first().textContent({timeout:1200}).then(x=>x.slice(0,330)).catch(()=>'(no bench)'));
  await snap('error').catch(()=>{});
  process.exitCode=1;
}finally{await run.close()}
