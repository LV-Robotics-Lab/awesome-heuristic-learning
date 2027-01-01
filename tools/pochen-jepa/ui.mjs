// Exercise the deployed DOM, gallery route, optional camera controls and
// JavaScript worker. All URLs must resolve inside the local preview.
import {launch} from './browser.mjs';
import {slot} from '../../docs/lab/pochen-jepa/trials.js';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';

const [root,out,runs,screen]=process.argv.slice(2);
const logs=runs?new Map(readFileSync(runs,'utf8').trim().split('\n')
  .map(r=>{const v=JSON.parse(r);return [v.case,v]})):null;
const source=new URL('../../docs/lab/pochen-jepa/lib.rs.txt',import.meta.url);
const expected=createHash('sha256').update(readFileSync(source)).digest('hex');
const {page,browser}=await launch(root),errors=[];
page.setDefaultTimeout(13000);
page.on('pageerror',err=>errors.push(err.message));
page.on('console',m=>{if(m.type()==='warning'&&!m.text().includes('GPU stall'))console.log(m.text().slice(0,125))});
await page.emulateMedia({reducedMotion:'reduce'});
const find=s=>page.locator('.bench.pc '+s).first(),click=s=>find(s).click(),txt=s=>find(s).textContent();
const ready=async()=>{
  await page.waitForFunction(()=>document.querySelector('.bench.pc .step:enabled')||
    /Unavailable|不可用/.test(document.querySelector('.runstate')?.textContent));
  if(!await find('.step').isEnabled())throw Error(await txt('.viewport'));
};
async function current(){
  return page.evaluate(()=>({
    elapsed:document.querySelector('.elapsed').textContent,
    label:document.querySelector('.pc-event strong').textContent,
    detail:document.querySelector('.pc-event span').textContent,
    last:document.querySelector('.pc-event').dataset.result,
    active:document.querySelector('.listing .on b')?.textContent,
    shot:document.querySelector('.pc-photo-id').textContent,
    stack:document.querySelector('.exec-path')?.textContent
  }));
}
async function imageHash(){
  return page.evaluate(async()=>{
    const c=document.querySelector('.pc-image'),x=c.getContext('2d').getImageData(0,0,320,240);
    const raw=x.data.filter((v,i)=>i%4!==3);
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),n=>n.toString(16).padStart(2,'0')).join('');
  });
}
async function resize(width=1416,height=920){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
}
async function photo(name,cls='.stage'){
  if(!screen)return;
  mkdirSync(screen,{recursive:true});
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const el=cls==='.bench'?page.locator('.bench.pc').first():find(cls);
  await el.screenshot({path:path.join(screen,name+'.png'),animations:'disabled'});
}
async function open(lang,layout,sight='live'){
  const u=new URL(root);u.hash='pochen-jepa';u.searchParams.set('lang',lang);
  if(layout)u.searchParams.set('layout',layout);
  if(sight!=='live')u.searchParams.set('sight',sight);
  console.log('open',u.href);
  await page.goto(u.href,{waitUntil:'domcontentloaded'});
  await ready();
  assert.equal(await find('.table-source').inputValue(),'pochen-jepa');
  assert.equal(await find('.table-task').inputValue(),slot(layout||'standard-0').task);
  assert.equal(await find('.table-layout').inputValue(),layout||'standard-0');
  assert.equal(await find('.table-layout').locator('option').count(),200);
  assert.equal(await find('.pc-sight').inputValue(),sight);
  assert.equal((await current()).elapsed,'0.000 s');
  assert.equal(await find('.pc-monitor').isVisible(),false);
  assert.equal(await find('.pc-proof').isVisible(),false);
  assert.equal((await current()).last,'');
  assert.equal(await txt('.toggle'),lang==='zh'?'运行':'Run');
  assert(!errors.length,errors.join(', '));
}
async function choose(selector,value){
  const current=await find('.table-task').elementHandle();
  await find(selector).selectOption(value);
  await page.waitForFunction(sel=>!sel.isConnected,current);
  await ready();
  assert.equal(await find(selector).inputValue(),value);
  assert(!await find('.pc-monitor').isVisible());
}
async function fit(size){
  await resize(size,size<600?815:945);
  const check=await page.evaluate(()=>{
    const zone=s=>document.querySelector('.bench.pc '+s).getBoundingClientRect();
    const bounds=zone('.stage'),view=zone('.viewport');
    const overflow=[];
    for(const name of ['.stage-head select','.pc-focus','.pc-next','.pc-jump','.pc-sight','.pool-finish','.home','.pc-monitor','.measure','.pc-arm','.pc-deck']){
      for(const el of document.querySelectorAll('.bench.pc '+name)){
        const r=el.getBoundingClientRect();
        if(!r.width)continue;
        if(r.left<bounds.left-2||r.right>bounds.right+2||r.bottom>bounds.bottom+2||
           (name==='.pc-monitor'&&(r.bottom>view.bottom+2||r.left<view.left-2)))
          overflow.push([name,Math.round(r.left-bounds.left),Math.round(r.right-bounds.right),Math.round(r.bottom-view.bottom)]);
      }
    }
    return {width:window.innerWidth,bench:Math.round(bounds.width),view:Math.round(view.height),
      pageOver:document.documentElement.scrollWidth-window.innerWidth,overflow};
  });
  console.log(check);
  assert(check.view>140&&check.pageOver<=1&&!check.overflow.length,JSON.stringify(check));
  return check;
}
async function jump(){
  const prior=(await current()).elapsed;
  await click('.pc-jump');
  await page.waitForFunction(old=>document.querySelector('.elapsed').textContent!==old&&
    document.querySelector('.reset:enabled'),prior);
  const state=await current();
  console.log('pause',state);
  assert(!state.last);
  assert.equal(await find('.pc-focus').getAttribute('aria-pressed'),'true');
  assert(await find('.pc-monitor').isVisible());
  assert(!await find('.pc-proof').isVisible());
  return state;
}
async function finish(layout,sight='live'){
  await click('.pool-finish');
  await page.waitForFunction(()=>document.querySelector('.pc-event')?.dataset.result);
  const state=await current();
  console.log('done',state);
  assert(await find('.step').isDisabled());
  assert(await find('.pc-next').isDisabled());
  if(sight==='live'){
    const row=logs?.get(layout);
    if(row){
      assert.equal(state.last==='pass',row.success);
      assert.equal(state.elapsed,(.002*row.steps).toFixed(3)+' s');
      assert((await find('.table-layout').getAttribute('title')).includes(row.seed));
    }
    if(logs?.size===3000){
      await find('.pc-proof').waitFor();
      assert.equal(await find('.pc-proof').locator('span').count(),3);
    }
  }else{
    assert.equal(state.last,'miss');
    assert(!await find('.pc-proof').isVisible());
  }
  return state;
}
async function rgb(){
  await click('.pc-next');
  await find('.pc-monitor').waitFor();
  const seen=await current();
  assert.equal(seen.elapsed,'0.080 s');
  assert.match(seen.shot,/0\.08 s/);
  const frame=await imageHash(),key=await find('.table-layout').inputValue();
  if(logs?.has(key))assert.equal(frame,logs.get(key).first);
  return frame;
}
async function inspect(){
  const frame=await rgb();
  assert.equal(await find('.pc-focus').getAttribute('aria-pressed'),'false');
  await click('.pc-focus');
  assert.equal(await find('.pc-focus').getAttribute('aria-pressed'),'true');
  assert.equal(await imageHash(),frame);
  await click('.home');
  assert.equal(await find('.pc-focus').getAttribute('aria-pressed'),'false');
  assert.equal(await imageHash(),frame);
  assert.equal(await find('.pc-switch button:nth-child(2)').isEnabled(),false);
  for(let i=0;i<40&&!await find('.pc-switch button:nth-child(2)').isEnabled();i++){
    const prev=await find('.exec-bar').getAttribute('data-operations');
    await click('.step');
    await page.waitForFunction(before=>document.querySelector('.exec-bar').dataset.operations!==before,prev);
  }
  const state=await current();
  console.log('mask',state);
  assert.equal(state.active,'133');
  await click('.pc-switch button:nth-child(2)');
  assert.notEqual(await imageHash(),frame);
  await click('.pc-zoom');
  assert.equal(await find('.pc-zoom').getAttribute('aria-expanded'),'true');
  await photo('ui-accepted');
  await click('.pc-zoom');
  await click('.pc-switch button');
  assert.equal(await imageHash(),frame);
  await click('.exec-button');
  await find('#exec-calls').waitFor();
  assert.match(await txt('#exec-calls'),/scan_region/);
  await photo('ui-history','.bench');
  await click('.exec-button');
  await click('[data-version=raw]');
  const raw=await find('.compact').evaluate(el=>el.firstChild.data);
  assert.equal(createHash('sha256').update(raw).digest('hex'),expected);
  assert.match(await txt('.watch output'),/lib\.rs · L133/);
  assert(await page.evaluate(()=>CSS.highlights.has('pochen-line')));
  await photo('ui-source','.bench');
  await click('.step');
  await page.waitForFunction(()=>!document.querySelector('.watch output').textContent.includes('L133'));
  await click('[data-version=guide]');
  assert((await txt('.guide-text')).length>45);
  await click('[data-version=trace]');
  await click('.reset');
  await page.waitForFunction(()=>!document.querySelector('.listing .on')&&document.querySelector('.pc-monitor').hidden);
  assert.equal(await rgb(),frame);
  return state;
}
const result={chrome:browser.version(),viewports:[],trials:[]};
async function record(layout,sight='live'){
  const state=await finish(layout,sight);
  result.trials.push({layout,sight,elapsed:state.elapsed,result:state.last});
}
async function motion(){
  await click('.reset');
  await page.waitForFunction(()=>document.querySelector('.elapsed')?.textContent==='0.000 s');
  await click('.toggle');
  await page.waitForFunction(()=>document.querySelector('.pc-monitor')?.hidden===false);
  await page.waitForFunction(()=>parseFloat(document.querySelector('.elapsed').textContent)>.1);
  await click('.toggle');
  // Drain the one already-issued preview message before timing the pause.
  await page.waitForTimeout(170);
  const old=(await current()).elapsed;
  await page.waitForTimeout(130);
  assert.equal((await current()).elapsed,old);
}
try{
  await resize();
  await open('en');
  await photo('ui-default','.bench');
  result.mask=(await inspect()).active;
  await jump();
  await photo('ui-handoff','.bench');
  await click('.pc-slides');
  await find('.pc-joints').waitFor();
  assert.equal(await find('.pc-joints').locator('td').count(),28);
  assert.equal(await find('.pc-joints').locator('td.pc-want').count(),14);
  const values=await find('.pc-joints').locator('td').allTextContents();
  assert(values.every(v=>v&&Number.isFinite(+v)));
  assert(values.some((v,i)=>i%2&&v!==values[i-1]));
  await photo('ui-joints');
  await click('.pc-hide');
  for(const width of [1440,1180,1080,1024,960,825,820,720,540,413,393,375,360,320]){
    result.viewports.push(await fit(width));
    if([825,375,320].includes(width))await photo('ui-w'+width);
  }
  await resize();
  await record('standard-0');
  await motion();
  await choose('.table-task','cube_turn');
  await jump();
  await photo('ui-cube','.bench');
  await click('.pc-focus');
  assert.equal(await find('.pc-focus').getAttribute('aria-pressed'),'false');
  await photo('ui-cube-wide');
  await record('standard-1');
  await choose('.table-revision','perturbed');
  await choose('.table-layout','perturbed-495');
  await record('perturbed-495');
  await choose('.table-task','marker_insertion');
  await choose('.table-layout','perturbed-350');
  await jump();
  await photo('ui-marker');
  await record('perturbed-350');
  await photo('ui-marker-end');
  await choose('.pc-sight','gray');
  await record('perturbed-350','gray');
  await resize(393,845);
  await open('zh','standard-10');
  await jump();
  await photo('ui-recovery-zh');
  await record('standard-10');
  await choose('.pc-sight','stale');
  await record('standard-10','stale');
  await resize();
  await open('zh','perturbed-13');
  await jump();
  await photo('ui-recovery','.bench');
  await record('perturbed-13');
  await choose('.table-task','jepa');
  await choose('.table-revision','dev');
  await jump();
  await photo('ui-letters','.bench');
  await record('dev-3');
  await open('en','perturbed-15');
  const change=await jump();
  assert.equal(change.active,'554');
  assert.match(change.label,/Changed pixels/);
  assert.match(change.detail,/> 140/);
  assert.equal(await find('.pc-switch button:nth-child(2)').getAttribute('aria-pressed'),'true');
  await click('.pc-zoom');
  await photo('ui-delta','.bench');
  await click('.pc-zoom');
  await record('perturbed-15');
  await open('zh','perturbed-684');
  await record('perturbed-684');
  await photo('ui-miss','.bench');
  await click('.pc-focus');
  await photo('ui-final-detail');
  await click('.enlarge');
  await page.waitForSelector('.bench.pc.expanded');
  await fit(390);
  await photo('ui-expanded-390');
  await click('.enlarge');
  await page.waitForSelector('.bench.pc:not(.expanded)');
  // Keep the round trip local. This neighbour needs no third-party CDN.
  await find('.table-source').selectOption('fivedemos');
  await page.waitForFunction(()=>location.hash==='#fivedemos');
  await page.waitForFunction(()=>document.querySelector('.table-source')?.value==='fivedemos');
  await page.locator('.stage-head .table-source').first().selectOption('pochen-jepa');
  await page.waitForFunction(()=>location.hash==='#pochen-jepa');
  await ready();
  assert.equal(await find('.table-source').inputValue(),'pochen-jepa');
  assert(!errors.length,errors.join(', '));
  writeFileSync(out,JSON.stringify(result,null,2)+'\n');
}catch(e){
  console.log('Page errors',errors);
  await photo('ui-problem','.bench').catch(()=>{});
  throw e;
}finally{
  await browser.close();
}
