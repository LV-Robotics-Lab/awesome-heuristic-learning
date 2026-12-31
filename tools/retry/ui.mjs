import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const base=process.argv[2]||'http://127.0.0.1:4294/';
const records=readFileSync(new URL('./trials.csv',import.meta.url),'utf8').trimEnd().split('\n').slice(1).map(r=>r.split(','));
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
const p=await browser.newPage({viewport:{width:1430,height:1000},reducedMotion:'reduce'});
p.setDefaultTimeout(44000);
const errors=[];p.on('pageerror',e=>errors.push(e.message));
const $=s=>p.locator('.retry '+s),bench=p.locator('.bench.retry');
const shot=async suffix=>{if(process.env.SHOTS)await bench.screenshot({path:process.env.SHOTS+'/'+suffix+'.png'})};
const click=s=>$(s).click();
const state=()=>bench.evaluate(b=>({...b.dataset}));
async function wait(key,value){
  await p.waitForFunction(([k,v])=>{
    const node=document.querySelector('.retry');
    if(node?.querySelector('.rv-wait small'))throw Error(node.querySelector('.rv-wait').innerText);
    return node?.dataset[k]===v;
  },[key,String(value)]);
}
async function fit(){
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const bad=await bench.evaluate(b=>{
    const box=b.querySelector('.rv-main').getBoundingClientRect();
    return [...b.querySelectorAll('.rp-tools>* , .rp-meter output, .rp-summary output, .rp-lens, .rp-lane, .rp-scene canvas')].filter(el=>{
      const r=el.getBoundingClientRect();
      return r.left<box.left-1||r.right>box.right+1||r.bottom>box.bottom+1||r.top<box.top-1;
    }).map(el=>el.className);
  });
  assert.deepEqual(bad,[]);
}
async function finish(id,v,arm){
  await wait('case',id);await wait('policy',arm);await wait('visibility',v);
  if((await state()).done!=='true')await click('.rv-end');
  await wait('done','true');
  const d=await state(),x=records.find(r=>r[0]===id&&r[1]===v&&r[2]===arm);
  assert.deepEqual([d.tick,d.position,d.reads,d.delivery,d.stopped,d.claim],['12000','224',x[6],x[7],x[8],x[10]||x[9]]);
  assert.equal(await $('.rv-row.on').getAttribute('data-source'),'workcell.py');
  await fit();
  console.log(id,v,arm,d.claim,d.stopped,d.delivery);
}
try{
  await p.goto(new URL('?fixture=T001&rule=B-timer#retry',base).href,{waitUntil:'domcontentloaded'});
  await wait('position',98);await fit();await shot('desk');
  assert.equal(await $('.table-source').inputValue(),'retry');
  assert.equal(await $('.rp-case option').count(),100);
  await click('.step');await wait('position',79);assert.equal((await state()).tick,'0');
  await click('.step');await wait('position',90);assert.equal((await state()).tick,'20');
  await click('.rp-skip');await wait('position',47);
  assert.equal((await state()).tick,'4000');
  await click('.step');await wait('position',6);
  assert.equal(await $('.rv-row.on').getAttribute('data-source'),'rules/supervisor_b.py');
  await click('[data-version=raw]');
  assert.match(await $('.rv-hot.rv-srcrow').innerText(),/observe/);
  await click('[data-version=trace]');
  await click('.step');await wait('tick',4010);
  await click('.step');await wait('position',156);
  assert.match(await $('.rp-read').innerText(),/mm/);
  await click('[data-lens=grip]');await shot('sensor');
  await click('.rv-prev');await wait('position',90);
  assert.equal(await $('.rp-read').innerText(),'—');
  await click('[data-lens=bench]');await finish('T001','clear','B-timer');
  for(const v of ['clear','partial']){
    if(v==='partial')await $('.rp-view').selectOption(v);
    for(const a of ['B','Immediate','Delayed','Two-read','B-timer']){
      await $('.rp-arm').selectOption(a);await finish('T001',v,a);
      if(a==='B')await shot(v);
    }
  }
  await $('.rp-case').selectOption('T037');await finish('T037','partial','B-timer');
  await p.setViewportSize({width:375,height:900});
  await p.goto(new URL('?lang=zh&fixture=T001&rule=Delayed&sight=partial#retry',base).href,{waitUntil:'domcontentloaded'});
  await wait('position',98);await fit();
  await finish('T001','partial','Delayed');await click('[data-lens=bin]');await shot('zh');
  await p.setViewportSize({width:320,height:850});await fit();await shot('narrow');
  await $('.table-source').selectOption('pushjepa');
  await p.waitForURL('**#pushjepa');
  await p.waitForFunction(()=>!['rule','sight','fixture'].some(k=>new URL(location.href).searchParams.has(k)));
  assert.deepEqual(errors,[]);
}catch(err){
  console.error(await p.locator('.bench').first().evaluate(b=>({...b.dataset})).catch(()=>null),errors);
  await shot('error').catch(()=>{});throw err;
}finally{await browser.close()}
