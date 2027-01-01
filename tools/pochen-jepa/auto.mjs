// Observe the gallery while it runs normally. No worker injection,
// prerecorded frames, manual skips or calls to the run-to-end control.
import {launch} from './browser.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const [root,destination,logs]=process.argv.slice(2);
const rows=new Map(readFileSync(logs,'utf8').trim().split('\n')
  .map(line=>{const row=JSON.parse(line);return [row.case,row]}));
const {page,browser}=await launch(root);
const observations=[];
const failures=[];
page.on('pageerror',e=>failures.push(e.message));

async function run(key,lang,width,speed){
  const expected=rows.get(key),u=new URL(root);
  u.hash='pochen-jepa';u.searchParams.set('layout',key);u.searchParams.set('lang',lang);
  await page.setViewportSize({width,height:920});
  // Pause only while installing a read-only DOM observer.
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(u.href);
  await page.waitForSelector('.bench.pc .toggle:enabled');
  await page.locator('.bench.pc .speed select').selectOption(speed);
  await page.locator('.bench.pc .viewport').scrollIntoViewIfNeeded();
  await page.evaluate(()=>{
    const scope=document.querySelector('.bench.pc'),get=s=>scope.querySelector(s);
    const event=get('.pc-event'),monitor=get('.pc-monitor');
    const result=window.pcTest={exposures:[],errors:[],waits:0,maskVisits:0,cameraStops:0,
      calls:false,actionStops:0,poses:0,driftChecks:0,opens:0};
    let stamp=0,previous=-1,active=null,signature=null;
    const clock=get('.elapsed'),frame=get('.pc-image');
    new MutationObserver(()=>{
      const t=parseFloat(clock.textContent);
      if(t<stamp)result.errors.push('clock reversed');
      if(t!==stamp){
        stamp=t;
        result.poses++;
      }
      const n=+(get('.listing .on b')?.textContent||-1);
      const path=get('.exec-path').textContent;
      if(path.includes('run › task_'))result.calls=true;
      if(active!==n){
        if(n===133)result.maskVisits++;
        if(n===533)result.driftChecks++;
        if(n===456)result.opens++;
        if(n===554&&event.textContent.includes('> 140'))result.waits++;
        if(n===264||n===257)result.actionStops++;
        active=n;
      }
      const k=Number(monitor.dataset.request);
      if(monitor.hidden||!k||previous===k)return;
      if(k!==result.exposures.length+1)result.errors.push('skipped request '+k);
      const exposure=Number(monitor.dataset.exposure);
      const channel=Number(monitor.dataset.camera);
      if(Math.abs(t-.002*exposure)>1e-8)result.errors.push('clock at image '+k);
      if(n>832)result.cameraStops++;
      const bytes=frame.getContext('2d').getImageData(0,0,320,240).data;
      let v=0;
      for(let i=0;i<bytes.length;i+=97)v=(Math.imul(v,33)+bytes[i])>>>0;
      if(signature===v)result.errors.push('duplicate sampled image '+k);
      signature=v;
      result.exposures.push([exposure,channel]);
      previous=k;
    }).observe(scope,{subtree:true,childList:true,characterData:true,attributes:true,
                       attributeFilter:['data-request','data-result','data-operations']});
  });
  await page.locator('.bench.pc .toggle').click();
  await page.waitForFunction(()=>document.querySelector('.bench.pc .pc-event')?.dataset.result&&
      document.querySelector('.bench.pc .step').disabled,null,{timeout:200000});
  const observed=await page.evaluate(()=>({
    ...window.pcTest,seconds:parseFloat(document.querySelector('.bench.pc .elapsed').textContent),
    passed:document.querySelector('.bench.pc .pc-event').dataset.result==='pass'
  }));
  const cameras=[0,0,0];
  for(const [,channel] of observed.exposures)cameras[channel]++;
  console.log(key,width,speed,cameras,observed.poses,observed.passed,observed.errors);
  assert.deepEqual(observed.errors,[]);
  assert.deepEqual(cameras,expected.frames);
  assert.equal(observed.seconds,expected.seconds);
  assert.equal(observed.passed,expected.success);
  assert.equal(observed.waits,expected.detected);
  assert.deepEqual(observed.exposures[0],[40,0]);
  assert.equal(observed.cameraStops,observed.exposures.length);
  assert(observed.calls&&observed.poses>=20&&observed.maskVisits>0);
  if(expected.task==='cube_turn')assert(observed.driftChecks>=1);
  if(expected.task==='airpods_insertion')assert(observed.opens>=1);
  observations.push({case:key,lang,width,speed,...observed});
}
try{
  for(const test of [
      ['standard-0','en',1400,'1'],['standard-1','zh',393,'1'],
      ['perturbed-350','en',1024,'2'],['standard-10','zh',375,'2'],
      ['perturbed-15','en',1080,'2']]){
    await run(...test);
  }
  assert.deepEqual(failures,[]);
  writeFileSync(destination,JSON.stringify(observations,null,2)+'\n');
}finally{await browser.close()}
