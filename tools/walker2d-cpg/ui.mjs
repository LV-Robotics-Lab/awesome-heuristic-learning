import {createRequire} from 'node:module';
import {local} from './offline.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright-core');
const [base,target,images]=process.argv.slice(2);
const root=new URL(base);
assert.ok(['127.0.0.1','localhost','[::1]'].includes(root.hostname));
if(images)mkdirSync(images,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--enable-unsafe-swiftshader','--disable-background-networking','--num-raster-threads=1','--renderer-process-limit=1']});
const context=await browser.newContext({reducedMotion:'reduce',serviceWorkers:'block',viewport:{width:1440,height:970}});
await local(context,base);
await context.addInitScript(()=>{
  const Native=window.Worker;
  window.Worker=class extends Native{
    constructor(...options){
      super(...options);
      this.addEventListener('message',({data})=>{
        if(data.error)console.error(data.error);
        if(data.cpg)window.walk=data;
      });
    }
  };
});
const page=await context.newPage();
const errors=[],results=[],reviews=[],verification=[];
async function checkLinks(){
  const button=page.locator('button.check-toggle');
  await button.click();
  const panel=page.locator('#run-checks');
  await panel.waitFor();
  const result=await panel.evaluate(el=>({
    width:innerWidth,route:location.search,
    fit:el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1,
    links:Array.from(el.querySelectorAll('a'),a=>a.href)
  }));
  const text=await panel.innerText();
  for(const expected of ['5,908.58','1,475,844'])assert.ok(text.includes(expected),text);
  assert.ok(result.fit);
  assert.equal(result.links.length,3);
  for(const name of ['README.md','trials.csv'])
    assert.ok(result.links.some(url=>url.endsWith('/tools/walker2d-cpg/'+name)));
  verification.push(result);
  await button.press('Escape');
  await panel.waitFor({state:'hidden'});
}
page.setDefaultTimeout(20000);
page.on('pageerror',e=>{console.warn(e.message);errors.push(e.message)});
page.on('response',r=>{if(r.status()>=400)console.warn(r.status(),r.url())});
page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')console.warn(m.type(),m.text().slice(0,800))});
const q=s=>page.locator('.bench '+s).first();
const click=s=>q(s).click();
const waitFor=(f,x)=>page.waitForFunction(f,x);
async function shot(name){
  if(images)await page.locator('.bench').first().screenshot({path:join(images,name+'.png')});
}
async function open(method,seed,zh=false,cue=null){
  const url=new URL(base);
  url.searchParams.set('control','walker');url.searchParams.set('policy',method);url.searchParams.set('seed',seed);
  if(zh)url.searchParams.set('lang','zh');
  if(cue)url.searchParams.set('walkerCue',cue);
  url.hash='envpool';
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  if(cue)await waitFor(([id,last])=>window.walk?.cpg.method===id&&window.walk.cpg.last===last&&!!document.querySelector('.cpg-start'),[method,cue.startsWith('plan')?'residual':(cue==='landing'||cue.startsWith('drift-'))?'feet':'touch']);
  else await waitFor(m=>window.walk?.cpg.method===m&&document.querySelector('.cpg-gauges output')?.textContent==='0.00',method);
  assert.equal(await q('.walker-method select').inputValue(),method);
  assert.equal(await q('.cpg-start select').inputValue(),String(seed));
  assert.equal(await q('.cpg-start select').locator('option').count(),50);
  await q('.stage').scrollIntoViewIfNeeded();
}
async function info(){
  return page.evaluate(()=>{
    const {cpg,time,trace,line}=window.walk;
    const stage=document.querySelector('.stage');
    const rect=k=>stage.querySelector(k)?.getBoundingClientRect();
    const overlaps=(a,b)=>a&&b&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
    const collides=[];
    for(const [a,b] of [['.cpg-gauges','.cpg-motors'],['.cpg-actions','.home'],['.cpg-actions','.pool-finish'],['.cpg-actions','.cpg-plan'],['.cpg-gauges','.cpg-futures'],['.cpg-futures','.cpg-plan'],['.cpg-futures','.cpg-actions'],
      ['.pool-scene','.walker-method'],['.walker-method','.cpg-start'],['.cpg-start','.elapsed']])
      if(overlaps(rect(a),rect(b)))collides.push(a+' '+b);
    const right=['.cpg-gauges','.cpg-motors','.home','.walker-method','.cpg-start'].filter(key=>{
      const r=rect(key);return r.left<stage.getBoundingClientRect().left-1||r.right>stage.getBoundingClientRect().right+1;
    });
    return {width:innerWidth,method:cpg.method,seed:cpg.seed,step:cpg.steps,time,score:cpg.score,choice:cpg.choice,
      command:cpg.command,state:cpg.last,owner:trace.ops.at(-1)?.owner,line,phase:cpg.phase,
      status:document.querySelector('.watch').innerText,overlap:collides,overflow:right};
  });
}
try{
  async function inspectForecast(width){
    await waitFor(()=>document.querySelectorAll('[data-forecast]:enabled').length===12&&!document.querySelector('.step').disabled);
    const before=await info();
    assert.equal(before.choice,5);
    const boxes=page.locator('.bench [data-forecast]');
    await boxes.nth(4).click();
    await waitFor(()=>!document.querySelector('.cpg-study').hidden);
    const read=()=>page.evaluate(()=>{
      const panel=document.querySelector('.cpg-study');
      const i=Number(panel.querySelector('select').value);
      const {n,score,q,samples}=window.walk.cpg.forecasts[i];
      const at=Number(panel.querySelector('input').value),j=(at-1)*36;
      const cells=[...panel.querySelectorAll('td')].map(el=>Number(el.title));
      const ok=cells.every((v,k)=>v===samples[j+[24,30,18][k%3]+Math.floor(k/3)]);
      const predicted=at===n?q:samples.subarray(j+36,j+45);
      return {i,n,at,score,ok,travel:panel.querySelector('[data-travel]').textContent,
        x:predicted[0],z:predicted[1],source:panel.querySelector('code').textContent,
        height:panel.querySelector("svg").getBoundingClientRect().height,
        overlap:panel.querySelector("table").getBoundingClientRect().bottom>panel.querySelector(".cpg-scrub").getBoundingClientRect().top,
        overflow:panel.scrollWidth>panel.clientWidth+1,scroll:panel.scrollHeight>panel.clientHeight+1};
    });
    const check=async()=>{
      const {source,...item}=await read();reviews.push({width,...item});
      assert.ok(item.ok&&source.includes('self.gait.act(obs)'));
      assert.ok(item.height>80&&!item.overlap&&!item.overflow);
      assert.ok(item.travel.includes(item.x.toFixed(3))&&item.travel.includes(item.z.toFixed(3)));
      return item;
    };
    assert.equal((await check()).at,1);
    assert.equal(new URL(page.url()).searchParams.get('walkerCue'),'plan-5-1');
    await shot('inspect-'+width);
    await click('.cpg-study [data-next]');assert.equal((await check()).at,2);
    await click('.cpg-study [data-back]');assert.equal((await check()).at,1);
    await q('.cpg-study [data-frame]').press('End');
    const end=await check();assert.equal(end.at,end.n);
    await shot('inspect-end-'+width);
    await q('.cpg-study [data-choice]').selectOption('3');
    assert.equal((await check()).i,3);
    await click('.cpg-study [data-close]');
    assert.equal(new URL(page.url()).searchParams.get('walkerCue'),'plan');
    assert.deepEqual(await info(),before);
  }
  async function afterInspect(){
    const request=await page.evaluate(()=>{
      const {forecasts,choice}=window.walk.cpg;
      const a=forecasts[choice-1];
      return Array.from(a.samples.subarray(18,24),Math.fround);
    });
    for(const key of ['next','action','step','score','feet']){
      await click('.step');
      await waitFor(x=>window.walk?.cpg.last===x,key);
    }
    const live=await info();
    assert.deepEqual(live.command,request);
    assert.equal(live.step,1);
    return {command:live.command,time:live.time,score:live.score,
      position:await page.evaluate(()=>Array.from(window.walk.pos))};
  }
  await open('cpg-run',1000);
  await click('[data-touch]');
  await waitFor(()=>window.walk.cpg.last==='touch');
  console.log('first',JSON.stringify(await info()));
  await shot('touch');await checkLinks();
  for(const width of [1440,1140,980,810,530,390,360,320]){
    await page.setViewportSize({width,height:980});
    await page.evaluate(()=>new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f))));
    const current=await info();
    results.push(current);
    if([980,390,320].includes(width))await shot('touch-'+width);
  }
  await click('.cpg-actions [data-report]');
  await waitFor(()=>document.querySelectorAll('.cpg-report tbody tr').length===6);
  await shot('compare-320');
  await click('.cpg-report header button');
  await page.setViewportSize({width:1400,height:970});
  await click('[data-version="raw"]');
  await q('.cpg-source select').selectOption('1');
  const digest=createHash('sha256').update(await page.evaluate(()=>document.querySelector('.cpg-source').nextSibling.data)).digest('hex');
  assert.equal(digest,'2c1042a120f0ad761f20c22cb2bfd3ae8c7351821cfb7632b198b57a9e8b40d2');
  await shot('config');
  await click('[data-version="trace"]');await click('.exec-button');
  await shot('calls');await click('.exec-button');
  await click('.pool-finish');await waitFor(()=>window.walk.done);
  const final=await info();results.push(final);
  assert.equal(final.step,1000);assert.equal(final.score.toFixed(2),'5901.04');
  await shot('finished');
  await click('[data-report]');await shot('compare');
  await click('[data-run="cpg-walk"]');
  await waitFor(()=>window.walk?.cpg.method==='cpg-walk'&&!!document.querySelector('.cpg-start'));
  await click('[data-touch]');await waitFor(()=>window.walk?.cpg.last==='touch');
  results.push(await info());await shot('walk');
  await open('cpg-mpc',1000,true,'plan');
  assert.equal((await info()).step,0);
  results.push(await info());await shot('first-plan');
  await inspectForecast(1400);
  const after=await afterInspect();
  await page.setViewportSize({width:320,height:970});
  await click('[data-plan]');
  await waitFor(()=>window.walk?.cpg.last==='residual');
  results.push(await info());await shot('first-plan-320');
  await inspectForecast(320);
  await click('[data-plan]');await waitFor(()=>window.walk?.cpg.last==='residual'&&!document.querySelector('.step').disabled);
  const clean=await afterInspect();
  assert.deepEqual(after,clean);
  await page.setViewportSize({width:1440,height:970});
  await click('[data-touch]');await waitFor(()=>window.walk?.cpg.last==='touch');
  results.push(await info());await shot('plan');
  await click('.step');await waitFor(()=>window.walk?.cpg.last!=='touch');
  results.push(await info());
  await page.emulateMedia({reducedMotion:'no-preference'});
  await open('cpg-walk',1000,false,'touch');
  await waitFor(()=>document.querySelector('.runstate')?.textContent==='Paused');
  await page.emulateMedia({reducedMotion:'reduce'});
  results.push(await info());
  await open('cpg-reset',1000,false,'touch');
  results.push(await info());
  await open('cpg-basic',1000,false,'landing');
  results.push(await info());
  await open('cpg-mpc',1000,false,'plan');
  for(const width of [1440,1140,980,810,580,550,530,450,425,410,390,360,350,320]){
    await page.setViewportSize({width,height:980});
    await page.evaluate(()=>new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f))));
    results.push(await info());
    if([1440,450,320].includes(width))await shot('english-'+width);
  }
  await inspectForecast(320);
  for(const [width,height] of [[1280,720],[1366,768],[1024,768],[821,670]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f))));
    results.push(await info());await shot('short-'+width);
    await inspectForecast(width);
  }
  await page.setViewportSize({width:1400,height:970});
  await open('cpg-mpc',1000,false,'plan-5-8');
  await waitFor(()=>document.querySelector('.cpg-study:not([hidden]) [data-frame]')?.value==='8');
  assert.equal(await q('.cpg-study [data-choice]').inputValue(),'4');
  await shot('direct-candidate');await checkLinks();
  await click('.cpg-study [data-next]');
  assert.equal(new URL(page.url()).searchParams.get('walkerCue'),'plan-5-9');
  await click('.cpg-study [data-close]');
  assert.equal(new URL(page.url()).searchParams.get('walkerCue'),'plan');
  const drift=[];
  async function seeDrift(step,width,save=false){
    await waitFor(n=>window.walk?.cpg.steps===n&&
      document.querySelector('.cpg-drift:not([hidden]) select:enabled')!==null,step);
    const r=await page.evaluate(async()=>{
      const {checkpoints}=await import(new URL('lab/envpool/cpg/checkpoints.js',location.href).href);
      const d=document.querySelector('.cpg-drift'),key=d.querySelector('select').value;
      const {state,motors}=checkpoints[key];
      const {sample,command,steps,score}=window.walk.cpg;
      const max=(a,b)=>Math.max(...a.map((x,j)=>Math.abs(x-b[j])));
      const motion=max(state,sample),control=max(motors,command);
      const rows=[...d.querySelectorAll('tbody tr')];
      const boxes=[...d.children].map(e=>e.getBoundingClientRect());
      const overlap=boxes.slice(1).some((b,i)=>boxes[i].bottom>b.top+1);
      const overflow=d.scrollWidth>d.clientWidth+1||d.scrollHeight>d.clientHeight+1;
      const expected=rows.map(row=>Number(row.cells[3].title));
      const drawn=[...d.querySelectorAll('svg')].every(svg=>svg.querySelectorAll('path[d]').length>=5);
      const panel=document.querySelector('.bench .scrollcode');
      const target=panel.querySelector('.on')?.getBoundingClientRect();
      const bounds=panel.getBoundingClientRect();
      const inView=!!target&&target.top>=bounds.top-1&&target.bottom<=bounds.bottom+1;
      return {key,steps,score,control,motion,expected,drawn,overlap,overflow,inView,source:new URL(location).searchParams.get('walkerCue')};
    });
    assert.equal(r.steps,step);
    assert.equal(r.source,'drift-'+r.key);
    assert.equal(r.drawn,true);
    assert.deepEqual(r.expected,[r.motion,r.control]);
    if(step===3){assert.ok(r.motion>0&&r.motion<1e-10);assert.equal(r.control,0)}
    if(step===192)assert.ok(r.control>0&&r.control<1e-5);
    if(step===270)assert.ok(r.control>1e-5);
    if(step===1000)assert.equal(r.score.toFixed(2),'2020.07');
    if(save)await shot('drift-'+step+'-'+width);
    assert.ok(r.inView&&!r.overlap&&!r.overflow,JSON.stringify(r));
    drift.push({width,...r});
  }
  await open('cpg-run',1000);
  await click('[data-report]');
  await click('[data-drift]');
  await seeDrift(192,1400,true);
  await click('.cpg-drift [data-prev]');
  await seeDrift(3,1400,true);
  await q('.cpg-drift select').selectOption('threshold');
  await seeDrift(270,1400);
  await click('.cpg-drift [data-next]');
  await seeDrift(1000,1400,true);
  assert.ok(await page.evaluate(()=>window.walk.done));
  for(const [width,height] of [[1280,720],[1024,768],[821,670],[400,920],[320,920]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f))));
    await seeDrift(1000,width,true);
  }
  const paired=await info();results.push(paired);
  await click('.cpg-drift [data-close]');
  assert.deepEqual(await info(),paired);
  assert.ok(!new URL(page.url()).searchParams.has('walkerCue'));
  await click('[data-report]');
  await click('[data-drift]');
  await seeDrift(192,320,true);
  await open('cpg-basic',1004,true,'drift-state');
  await seeDrift(3,320,true);await checkLinks();
  await page.setViewportSize({width:1400,height:970});
  await open('cpg-fsm',1046,true);
  await click('.pool-finish');await waitFor(()=>window.walk.done);
  results.push(await info());await shot('fall');
  assert.equal((await info()).step,612);
  assert.equal(errors.length,0);
  assert.deepEqual(results.filter(x=>x.overlap.length||x.overflow.length),[]);
  writeFileSync(target,JSON.stringify({version:browser.version(),selectedConfig:digest,results,reviews,drift,verification,reviewReset:clean,errors},null,2)+'\n');
  console.log('done',results.filter(v=>v.overlap.length||v.overflow.length));
}catch(e){
  await shot('failure').catch(()=>{});
  console.error(await page.locator('.bench').first().innerText({timeout:1200}).catch(()=>null));
  throw e;
}finally{await browser.close()}
