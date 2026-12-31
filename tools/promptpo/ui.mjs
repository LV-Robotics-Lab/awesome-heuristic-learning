// Use an isolated headless browser. No public site or running account needed.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync} from 'node:fs';
import {launch} from './server.mjs';

const data=JSON.parse(readFileSync(new URL('../../docs/lab/promptpo/scenes.json',import.meta.url)));
const [header,...lines]=readFileSync(process.argv[2]||new URL('./browser.csv',import.meta.url),'utf8').trim().split('\n');
const keys=header.split(',');
const rows=lines.map(s=>Object.fromEntries(s.split(',').map((x,i)=>[keys[i],x])));
const alt=process.env.PP_SHORT?[]:readFileSync(process.argv[3]||new URL('./arm64.csv',import.meta.url),'utf8').trim().split('\n').slice(1)
  .map(s=>Object.fromEntries(s.split(',').map((x,i)=>[keys[i],x])));
const root='.bench.promptpo',shots=process.env.PP_SCREEN;
if(shots)mkdirSync(shots,{recursive:true});
await launch('.',async(page,base,browser)=>{
  const errors=[],report={browser,layouts:[],episodes:[],stepChecks:0,sources:0};
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(30000);
  const stage=page.locator(root),loc=s=>stage.locator(s),click=s=>loc(s).click();
  const state=()=>stage.evaluate(n=>({...n.dataset}));
  const wait=s=>page.waitForSelector(root+s);
  const resize=w=>page.setViewportSize({width:w,height:w>=820?980:896});
  const shot=async name=>{if(shots)await stage.screenshot({path:shots+'/'+name+'.png'})};
  async function ready(selector=''){
    await page.waitForFunction(([cls,sel])=>document.querySelector(cls+sel+'[data-ready="true"][data-cursor="0"]')||
      document.querySelector(cls+' .rv-wait small'),[root,selector]);
    assert.equal(await loc('.rv-wait small').count(),0,await loc('.rv-wait').textContent());
    const now=await state();
    assert.equal(now.stop,'reset');
    assert.equal(now.frame,'0');
    assert.equal(await page.locator('.lab-tabs a[aria-current]').getAttribute('href'),'#envpool');
    assert.equal(await page.locator('.lab-tabs a[href="#promptpo"]').count(),0);
    await page.waitForFunction(()=>document.querySelector('.pp-view canvas')?.width>150);
  }
  async function open(key,lang='en',rep=5,seed=0){
    await page.goto(base+'/?control='+key+'&round='+rep+'&seed='+seed+'&lang='+lang+'#promptpo',{waitUntil:'domcontentloaded'});
    await ready('[data-task="'+key+'"]');
    assert.equal(await loc('.pp-seed option').count(),64);
    assert.equal(await loc('.pp-scene option').count(),6);
    assert.equal(await loc('.rv-raw select option').count(),8);
  }
  async function layout(tag){
    await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
    const bad=await stage.evaluate(n=>{
      const issues=[];
      const visible=e=>e.offsetWidth>0&&e.offsetHeight>0;
      const bounds=e=>e.getBoundingClientRect();
      for(const e of n.querySelectorAll('.stage-head,.pp-nav,.pp-strip,.pp-meter,.pp-top,.pp-values-panel .pp-tabs,.tools,.measure,.editor-head')){
        if(!visible(e))continue;
        const b=bounds(e);
        if(b.left<bounds(n).left-1||b.right>bounds(n).right+1||e.scrollWidth>e.clientWidth+2)issues.push([e.className,e.scrollWidth,e.clientWidth]);
        const boxes=[...e.children].filter(visible).map(bounds);
        for(let j=0;j<boxes.length;j++)for(const a of boxes.slice(j+1)){
          const r=boxes[j];
          if(a.left<r.right-1&&a.right>r.left+1&&a.top<r.bottom-1&&a.bottom>r.top+1)issues.push([e.className,j,'overlap']);
        }
      }
      for(const e of n.querySelectorAll('.pp-meter output,.pp-nav button,.pp-source,.pp-data div,.pp-values-panel .pp-tabs button')){
        if(visible(e)&&e.scrollWidth>e.clientWidth+2)issues.push([e.className,e.scrollWidth,e.clientWidth,e.textContent.slice(0,30)]);
      }
      if(n.scrollWidth>n.clientWidth+2)issues.push('horizontal overflow');
      const canvas=n.querySelector('.pp-view canvas');
      if(!visible(canvas)||canvas.height<90||canvas.width<230)issues.push(['no frame',canvas.width,canvas.height]);
      return issues.slice(0,6);
    });
    if(bad.length)await shot('issue-'+tag);
    assert.deepEqual(bad,[],tag+' '+JSON.stringify(bad));
    report.layouts.push(tag);
  }
  const image=async()=>loc('.pp-view canvas').evaluate(async n=>{
    const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(n.toDataURL())));
    return bytes.join('-');
  });
  async function step(){
    const old=await state();await click('.step');await wait('[data-cursor="'+(+old.cursor+1)+'"]');
    const next=await state();
    assert.equal(+next.frame,+old.frame+Number(next.stop==='step'));
    assert.equal(await loc('.rv-row.on').getAttribute('data-pos'),next.line);
    report.stepChecks++;
    return next;
  }
  async function original(){
    const s=await state();
    await click('[data-version=raw]');
    const file=await loc('.rv-row.on').getAttribute('data-source');
    const path=await loc('.rv-raw select').inputValue();
    assert.equal(path,file);
    assert.equal(await loc('.rv-raw .rv-hot i').textContent(),s.line);
    assert.ok((await loc('.rv-rawbar a').getAttribute('href')).endsWith('#L'+s.line));
    await click('[data-version=guide]');
    assert.match(await loc('.rv-guide .rv-hot h4').textContent(),new RegExp('^L'+s.line+' '));
    await click('[data-version=trace]');
    report.sources++;
  }
  async function finish(){
    const pre=await state();
    const ref=(pre.trig==='arm64'?alt:rows).find(r=>r.task===data[pre.task].task&&r.seed===pre.seed&&r.round===pre.rep);
    assert.ok(ref);
    await click('.rv-end');await wait('[data-done="true"][data-reference]');
    const s=await state();
    assert.equal(s.frame,ref.steps);assert.equal(s.stop,'total');
    assert.equal(Number(await loc('.pp-score output').getAttribute('title')),+ref.score);
    assert.ok(Number.isFinite(+s.reference));
    report.episodes.push({task:s.task,trig:s.trig,seed:+s.seed,rep:+s.rep,steps:+s.frame,score:+ref.score,stops:+s.cursor+1});
    console.error('UI',s.task,s.trig,s.rep,s.seed,s.frame,ref.score);
  }
  // Check every visit in one branch-heavy computation.
  await open('reach');await layout('reach-en');await shot('reach-en');
  const first=await image();
  let trace=[];
  while((await state()).stop!=='act'){
    const v=await step();trace.push(Number(v.line));
    assert.equal(v.frame,'0');
    if(['if','for','return','act'].includes(v.stop))await original();
    if(trace.length>75)throw Error('No action');
  }
  assert.equal(await image(),first);
  assert.ok(trace.includes(27)&&!trace.includes(28));
  assert.equal(trace.filter(p=>p===47).length,2);
  await shot('reach-act');
  await click('.exec-button');
  const calls=await loc('.exec-list li button').allTextContents();
  assert.ok(calls.some(c=>c.includes('act*')&&c.includes('arctan2')));
  await loc('.exec-list li button').filter({hasText:'L47'}).first().click();
  await wait('[data-line="47"]');
  await click('.pp-advance');await wait('[data-stop="act"]');
  await step();await wait('[data-stop="step"]');
  const post=await image();assert.notEqual(post,first);
  await click('.exec-button');
  const physical=await loc('.exec-list').textContent();
  assert.match(physical,/do_simulation/);assert.match(physical,/mj_step/);
  await shot('calls');await click('.exec-button');
  await click('.rv-prev');await wait('[data-stop="act"]');assert.equal(await image(),first);
  await step();assert.equal(await image(),post);
  await click('.pp-advance');await wait('[data-stop="total"]');
  await click('.pp-values');
  for(const pane of ['stop','input','params','gym']){
    await click('[data-pp-tab="'+pane+'"]');
    if(pane==='input')assert.match(await loc('.pp-data').textContent(),/fingertip_minus_target/);
    await layout(pane);
  }
  await click('.pp-values');await original();
  await click('.toggle');await page.waitForFunction(()=>+document.querySelector('.bench.promptpo').dataset.frame>2);
  await click('.toggle');const pause=await state();await page.waitForTimeout(180);
  assert.equal((await state()).cursor,pause.cursor);
  await finish();
  await click('.pp-compare');await ready('[data-rep="1"]');
  assert.equal(await image(),first);
  assert.equal(new URL(page.url()).searchParams.get('round'),'1');
  await finish();assert.ok(await loc('.pp-score small').isVisible());
  await click('.reset');await ready('[data-rep="1"]');
  await loc('.pp-seed').selectOption('53');await ready('[data-seed="53"]');
  assert.equal(new URL(page.url()).searchParams.get('seed'),'53');
  assert.notEqual(await image(),first);
  await click('.pp-lines');await click('.toggle');await wait('[data-stop="init"]');await click('.toggle');
  assert.equal((await state()).frame,'0');
  if(!process.env.PP_SHORT){
    for(const key of ['swim','hopper','ant','cheetah','double']){
      await resize(1440);await open(key);await layout(key);
      await click('.pp-advance');await wait('[data-stop="act"]');
      await click('.pp-advance');await wait('[data-stop="step"]');await original();
      await shot(key);
      await finish();
      await loc('.pp-round').selectOption('1');await ready('[data-rep="1"]');await finish();
      if(['ant','cheetah'].includes(key)){
        await loc('.pp-math').selectOption('arm64');
        await ready('[data-rep="1"][data-trig="arm64"]');
        assert.equal(new URL(page.url()).searchParams.get('trig'),'arm64');
        assert.equal(await loc('.rv-raw select option').count(),9);
        await finish();await shot(key+'-arm');
        await click('.pp-compare');await ready('[data-rep="5"]');await finish();
      }
    }
  }
  for(const lang of ['en','zh']){
    await resize(390);await open('ant',lang);
    await click('.pp-advance');await wait('[data-stop="act"]');
    for(const width of [320,360,390,720,820,880,1040,1260,1512]){
      await resize(width);await layout('ant-'+lang+'-'+width);
      if(width===390)await shot('ant-mobile-'+lang);
      if(width===320||width===390||width===1040){
        await click('.pp-values');await click('[data-pp-tab="input"]');
        await layout('obs-'+lang+'-'+width);
        if(width===390)await shot('obs-mobile-'+lang);
        await click('.pp-values');
      }
    }
  }
  await loc('.pp-scene').selectOption('swim');
  await ready('[data-task="swim"]');
  await shot('swim-zh');
  await page.click('.check-toggle');
  assert.match(await page.locator('.run-checks').textContent(),/PromptPO/);
  await loc('.pp-round').selectOption('more');
  await page.waitForSelector('.pool-policy select');
  assert.equal(new URL(page.url()).hash,'#envpool');
  await page.selectOption('.pool-policy select','pp1');
  await ready('[data-task="swim"][data-rep="1"]');
  assert.equal(new URL(page.url()).hash,'#promptpo');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify(report,null,2));
});
