// Usage: node ui.mjs SOURCE [scratch directory]
// Serves the official STL bytes to this process only. No mesh is bundled.
import assert from 'node:assert/strict';
import {resolve,basename} from 'node:path';
import {mkdirSync} from 'node:fs';
import {local} from './local.mjs';

const [source,folder]=process.argv.slice(2);
const browser=await local();
const {page,origin,errors}=browser;
page.setDefaultTimeout(7500);
const el=s=>page.locator(s).first();
const click=s=>el(s).click({timeout:4500});
const set=(s,v)=>el(s).selectOption(String(v),{timeout:4500});
const text=s=>el(s).textContent();
const wait=async(f,detail,timeout=10000)=>{
  await page.waitForFunction(f,detail,{timeout});
};
const status=()=>page.evaluate(()=>{
  const q=s=>document.querySelector(s);
  return {state:q('.runstate')?.textContent,
    trial:{...q('.bench')?.dataset},url:location.href,
    line:q('.dz-row.on')?.innerText,
    outputs:[...document.querySelectorAll('.dz-joints output')].map(e=>e.textContent),
    tag:q('.dz-tag')?.innerText,lanes:q('.dz-meter')?.innerText,
    alert:q('.dz-alert')?.innerText,warning:q('.rv-wait')?.innerText};
});
const idle=async()=>wait(()=>!document.querySelector('.bench')?.classList.contains('playing')&&
  !!document.querySelector('.bench')?.dataset.trial&&document.querySelector('.rv-wait')?.hidden&&
  !document.querySelector('.toggle').disabled);
const check=async({width=1440,height=940,shot}={})=>{
  await page.setViewportSize({width,height});
  await page.evaluate(()=>document.fonts.ready);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const info=await page.evaluate(()=>{
    const find=s=>document.querySelector(s);
    const extras=['.bench','.stage-head','.dz-meter','.dz-joints','.tools','.watch','.editor-head','.rv-main','.measure'];
    const overflow=extras.filter(s=>find(s).scrollWidth>find(s).clientWidth+1);
    const viewport=document.documentElement.scrollWidth-innerWidth;
    const scene=find('.dz-world canvas').getBoundingClientRect();
    return {overflow,viewport,scene:[scene.width,scene.height],bench:find('.bench').getBoundingClientRect().height};
  });
  console.log(width,info);
  if(folder&&shot)await el('.bench').screenshot({path:resolve(folder,shot+'.png')});
  assert(info.viewport<=1&&!info.overflow.length,JSON.stringify(info));
  assert(info.scene[0]>200&&info.scene[1]>150);
};
async function load(query){
  await page.goto(origin+'/index.html?'+query+'#microduck-zero',{waitUntil:'domcontentloaded'});
  await wait(()=>document.querySelector('.rv-wait')?.hidden||document.querySelector('.rv-wait small'),null,30000);
  assert(await el('.rv-wait').isHidden(),await text('.rv-wait'));
  await idle();
}
try{
  if(folder)mkdirSync(folder,{recursive:true});
  await page.route('**/pollen-robotics/microduck_rl/**/*.stl',route=>
    route.fulfill({path:resolve(source,'model/assets',basename(new URL(route.request().url()).pathname)),
      headers:{'Access-Control-Allow-Origin':'*'},contentType:'application/octet-stream'}));
  await page.emulateMedia({reducedMotion:'reduce'});
  await load('duck=sprint-walk&duckTick=107');
  console.log(await status());
  await check({shot:'single'});
  assert.equal((await status()).trial.tick,'107');
  await click('.dz-jump');
  await idle();
  const flight=await status();
  assert.equal(flight.trial.phase,'solve');
  assert.equal(flight.trial.samples,'437');
  await click('.dz-advance');await idle();
  assert.equal((await status()).trial.samples,'438');
  await click('.dz-next');await idle();
  assert.equal((await status()).trial.tick,'110');
  await click('.dz-jump');await idle();
  const brake=await status();
  console.log('brake',brake);
  assert.equal(brake.trial.line,'174');assert.equal(brake.trial.phase,'c');
  await click('.rv-end');await idle();
  const finish=await status();
  assert.equal(finish.trial.tick,'448');
  assert.match(finish.lanes,/6\.94 s/);assert.match(finish.lanes,/Pass/);
  await check({shot:'finish'});
  await click('.dz-score');
  assert.match(await text('.dz-summary'),/2\.0404/);
  await click('.dz-summary .dz-close');
  await click('.check-toggle');
  assert((await el('.check-links a:nth-child(1)').getAttribute('href')).endsWith('/tools/microduck-zero/README.md'));
  assert((await el('.check-links a:nth-child(2)').getAttribute('href')).endsWith('/tools/microduck-zero/results.csv'));
  assert.match(await text('#run-checks'),/347,840/);
  await click('.check-toggle');
  await set('.dz-trial','push-251-back-6');await idle();
  await click('.dz-jump');await idle();
  const event=await status();
  console.log('push',event);
  assert.equal(event.trial.line,'81');assert.equal(event.trial.tick,'186');
  assert.equal(event.trial.samples,event.trial.other);assert.match(event.tag,/0.5 N/);
  await check({shot:'push'});
  await click('.exec-button');
  assert.equal(await el('.exec-list').isVisible(),true);
  const listed=page.locator('.exec-list button').filter({hasText:'L125'}).nth(3);
  assert.match(await listed.innerText(),/zero_step_gait/);
  await listed.click();await idle();
  const stop=await status();
  console.log('rewind',stop);
  assert.equal(stop.trial.line,'125');assert.equal(stop.trial.phase,'c');
  assert.match(stop.url,/duckOp=/);
  await click('[data-version=guide]');
  assert.match(await text('.rv-guide'),/left_knee/);
  assert.match(await text('.rv-guide'),/zero_step_gait/);
  await click('.dz-link');
  assert.match(await text('.rv-raw pre'),/zero_sprint_gait/);
  await click('[data-version=trace]');
  await click('.step');await idle();
  assert.notEqual((await status()).url,stop.url);
  await click('.rv-end');await idle();
  const late=await status();
  assert.equal(late.trial.tick,'452');assert.match(late.lanes,/Pass.*Fell/s);
  await check({shot:'late'});
  await set('.dz-trial','push320-251-back-3');await idle();
  await click('.rv-end');await idle();
  const early=await status();
  assert.match(early.lanes,/Fell.*Pass/s);
  await check({shot:'early'});
  await click('.dz-pick');await set('.dz-suite','round');await set('.dz-case','178');
  assert.equal(await page.locator('.dz-case option').count(),254);
  await click('.dz-submit button[type=submit]');await idle();
  await click('.rv-end');await idle();
  assert.equal((await status()).trial.tick,'440');
  await click('.reset');await idle();
  await click('.step');await idle();
  assert.equal((await status()).trial.phase,'py');
  await page.goto(stop.url,{waitUntil:'domcontentloaded'});await idle();
  const restored=await status();
  assert.equal(restored.trial.line,'125');assert.deepEqual(restored.outputs,stop.outputs);
  await load('lang=zh&duck=push-251-forward-6&duckTick=187');
  const cn=await status();
  assert.equal(cn.trial.samples,'748');assert.equal(cn.trial.samples,cn.trial.other);
  assert.match(cn.tag,/向前/);
  for(const width of [1024,835,768,430,390,355,320])await check({width,height:850,shot:'zh-'+width});
  await set('.dz-camera','feet');await click('.dz-home');
  await click('.dz-pick');await set('.dz-suite','push');
  await check({width:320,height:800,shot:'setup'});
  await set('.dz-window',400);await set('.dz-direction','sideL');await set('.dz-offset',13);
  await set('.dz-case',203);await click('.dz-submit button[type=submit]');await idle();
  assert.equal((await status()).trial.trial,'push400-203-sideL-13');
  await click('.dz-jump');await idle();
  assert.equal((await status()).trial.tick,'213');
  await click('.dz-pair');await idle();
  assert.equal((await status()).trial.other,'');
  await click('.enlarge');await check({width:390,height:840,shot:'expanded'});await click('.enlarge');
  await set('.walking-picker','go2');
  await wait(()=>location.hash==='#go2');
  assert(!page.url().includes('duck'));
  await page.setViewportSize({width:1440,height:940});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(origin+'/index.html#microduck-zero',{waitUntil:'domcontentloaded'});
  await wait(()=>Number(document.querySelector('.bench')?.dataset.tick)>4,null,30000);
  assert.equal((await status()).state,'Running');
  await click('.toggle');await idle();
  assert.equal((await status()).state,'Paused');
  await click('.toggle');
  await wait(()=>document.querySelector('.runstate')?.textContent==='Complete',null,30000);
  assert.equal((await status()).trial.tick,'448');
  assert.deepEqual(errors,[]);
  console.log('passed',browser.version);
}catch(e){
  console.error(await status());
  if(folder)await page.screenshot({path:resolve(folder,'failure.png'),fullPage:false});
  throw e;
}finally{await browser.close()}
