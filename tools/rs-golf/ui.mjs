// Local gallery smoke and execution-alignment checks in a disposable browser.
// Use SITE=http://127.0.0.1:<port>/ for a server rooted at docs/.
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {launch,site} from '../mw-golf/context.mjs';

const dir=dirname(fileURLToPath(import.meta.url));
const [out,records=dir]=process.argv.slice(2);
if(out)await mkdir(out,{recursive:true});
const profiles=JSON.parse(await readFile(join(records,'profiles.json')));
const checks=JSON.parse(await readFile(join(records,'checks.json')));
const results=(await readFile(join(records,'results.csv'),'utf8')).trim().split('\n');
const columns=results.shift().split(',');
const expected=new Map(results.map(s=>{
  const row=s.split(','),x=Object.fromEntries(columns.map((k,i)=>[k,row[i]]));
  return [x.task+'/'+x.seed,x];
}));
assert.equal(Object.keys(profiles).length,4);
const {browser,page,errors}=await launch();
page.setDefaultTimeout(45000);
const bench=page.locator('.bench'),q=selector=>bench.locator(selector);
const click=selector=>q(selector).click();
const attr=name=>q('.rs-badge').getAttribute('data-'+name);
const wait=name=>q('.rs-badge[data-operation="'+name+'"]').waitFor();
const active=()=>page.evaluate(()=>[...(CSS.highlights.get('piper-current')||[])].map(r=>r.toString()).join(''));
const elapsed=()=>q('.elapsed').textContent();
const clock=n=>(n/1000).toFixed(3)+' s';
const settle=()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
const image=()=>q('canvas.robot-view').evaluate(async c=>{
  const data=await (await fetch(c.toDataURL())).arrayBuffer();
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)));
});
async function shot(key){
  if(out)await bench.screenshot({path:join(out,key+'.png')});
}
async function fit(){
  await settle();
  const {width,issues}=await page.evaluate(()=>{
    const list=['.rs-badge','.rs-tools','.rs-output','.fetch-angle','.rs-marks','.pool-finish',
      '.home','.stage-head select','.measure>span','.measure','.stage-head','.rs-sheet','.rs-tabs','.rs-rows'];
    const items=[...document.querySelectorAll(list.join(','))].filter(e=>
      e.getBoundingClientRect().width&&getComputedStyle(e).visibility==='visible');
    const issues=[];
    // Children of the scrollable inspector paint only inside its client area.
    function rect(e){
      const r=e.getBoundingClientRect(),box=e.parentElement?.closest('.rs-sheet');
      if(!box)return r;
      const c=box.getBoundingClientRect();
      return {left:r.left,right:r.right,top:Math.max(r.top,c.top),bottom:Math.min(r.bottom,c.bottom)};
    }
    for(const [i,a] of items.entries()){
      const r=rect(a);
      if(r.left<0||r.right>innerWidth+1||a.scrollWidth>a.clientWidth+1)issues.push([a.className,'overflow']);
      for(const b of items.slice(i+1)){
        if(a.contains(b)||b.contains(a))continue;
        const s=rect(b);
        if(Math.min(r.right,s.right)>Math.max(r.left,s.left)&&Math.min(r.bottom,s.bottom)>Math.max(r.top,s.top))
          issues.push([a.className,b.className]);
      }
    }
    return {issues,width:innerWidth};
  });
  assert.deepEqual(issues,[],'Control collision at '+width+' px '+JSON.stringify(issues));
}
async function open(task,seed=300000,zh=false){
  const u=new URL(site);
  u.hash='golf-robot';u.searchParams.set('task',task);u.searchParams.set('seed',seed);
  if(zh)u.searchParams.set('lang','zh');
  await page.goto(u.href,{waitUntil:'domcontentloaded'});
  await wait('reset');
  assert.equal(await q('.table-task').inputValue(),task);
  assert.equal(await q('.table-layout').inputValue(),String(seed));
  assert.equal(await q('.table-layout option').count(),500);
  assert.equal(await q('.table-task optgroup[label*="Sawyer"] option').count(),10);
  assert.equal(await q('.table-task optgroup[label="robosuite"] option').count(),4);
  assert.equal(await elapsed(),clock(0));
  assert.equal(await page.locator('#run-checks').getAttribute('data-method'),'rs-golf/README.md');
  assert.equal(await page.locator('#run-checks').getAttribute('data-result'),'rs-golf/results.csv');
  assert(await page.locator('#run-checks a').first().getAttribute('href').then(h=>h.endsWith('/tools/rs-golf/README.md')));
  await fit();
}
async function first(task){
  const {ast,ops,source}=profiles[task];
  const raw=await readFile(join(dir,'../../docs/lab/rs-golf',task+'.py.txt'),'utf8');
  assert.equal(await q('.program-size').textContent(),raw.length+' B');
  await click('[data-version="raw"]');
  assert.equal(await q('.compact').evaluate(el=>el.firstChild.data),raw);
  assert.equal(await q('.compact a').first().getAttribute('href'),source);
  let ms=0,after;
  for(const {key,line,reads=[]} of ops){
    await click('.step');await wait(key);
    if(key==='step')ms=2;
    if(key==='tail')ms=50;
    assert.equal(await elapsed(),clock(ms),task+' '+key+' time');
    assert.deepEqual(JSON.parse(await attr('reads')),reads,key+' observed subscripts');
    assert.equal(await active(),ast[key]||'',task+' '+key+' source');
    assert.equal(await q('.listing .on').evaluate(el=>Array.from(el.parentElement.children).indexOf(el)),line);
    if(key==='nut'){
      await click('.rs-inspect');
      assert.deepEqual(await q('.rs-use').evaluateAll(xs=>xs.map(x=>Number(x.dataset.index))),[16,17]);
      await click('.rs-close');
    }
    if(key==='action'){
      assert(await q('.rs-bars').isVisible());
      await settle();assert.equal(await active(),ast.action);
    }
    if(key==='torque')after=await image();
    if(key==='tail')assert.notDeepEqual(await image(),after);
  }
  assert.equal(await attr('step'),'1');
  await click('[data-version="guide"]');
  assert.match(await q('.guide-text').innerText(),/50/);
  await click('[data-version="trace"]');await click('.reset');await wait('reset');
  assert.equal(await elapsed(),clock(0));
}
async function checkpoint(task){
  const before=await image();
  await click('.rs-jump');
  const lift=task==='rs-Lift';
  await wait(lift?'success':'high');
  await q('.rs-jump').waitFor({state:'hidden'});
  assert.notDeepEqual(await image(),before);
  const record=expected.get(task+'/300000');
  if(browser.version()===checks.chrome)
    assert.equal(Number(await attr('step')),+record[lift?'first_grip':'first_goal']-(lift?0:1));
  if(lift)assert.equal(await attr('grasp'),'1');
  else{
    assert.equal(await attr('phase'),'goal');
    assert.equal(await q('.watch output').innerText(),'True');
    await click('[data-version="raw"]');assert.equal(await active(),profiles[task].ast.high);
    await click('[data-version="trace"]');
  }
  await fit();await shot(task+'-switch');
}
async function checkSignals(task,seed,r){
  const values=()=>q('.rs-rows b').allTextContents();
  const tab=i=>q('.rs-tabs button').nth(i).click();
  const numbers=s=>s.replace(' mm','').trim().split(/\s+/).map(Number);
  const same=(a,b,epsilon=0)=>{
    assert.equal(a.length,b.length);
    for(const [i,v] of a.entries())assert(Math.abs(v-b[i])<=epsilon,[task,seed,i,v,b[i]]);
  };
  await click('.rs-inspect');await tab(0);
  const next=numbers((await values()).at(-1));
  await tab(1);
  const [raw,clip,delta,angle,goal,fingers]=(await values()).map(numbers);
  assert.equal(raw.length,7);assert.equal(goal.length,3);assert.equal(fingers.length,2);
  same(raw.map(v=>Math.max(-1,Math.min(1,v))),clip);
  const bars=await q('.rs-bars b').evaluateAll(nodes=>nodes.map(v=>[Number(v.title),v.textContent]));
  same(bars.map(b=>b[0]),clip,.0000051);
  for(const [value,label] of bars)if(value&&Number(value.toFixed(2))===0)
    assert.equal(label,value<0?'<0':'>0');
  same(clip.slice(0,3).map(v=>50*v),delta,.0053);
  same(clip.slice(3,6).map(v=>.5*v),angle,.000008);
  same([fingers[0]],[-fingers[1]]);
  await tab(2);
  const joints=await values();
  assert.equal(joints.at(-1),'25 / 25');
  for(const row of joints.slice(0,-1)){
    assert.equal(numbers(row).length,7);
    assert(numbers(row).every(Number.isFinite));
  }
  await tab(3);
  const verdict=await values();
  same(next,numbers(verdict[0]));
  assert.equal(verdict.at(-2),(await attr('step'))+' / 500');
  if(task==='rs-NutAssemblySquare'&&seed===300097&&checks.chrome===browser.version())
    assert.match(verdict[1],/^(yes · yes|是 · 是)$/);
  if(checks.chrome===browser.version()&&r){
    const expected=task==='rs-Lift'?[r.first_grip]:[r.first_grip,r.first_goal,r.first_release];
    assert.deepEqual(verdict.slice(-2-expected.length,-2),expected.map(k=>k==='0'?'—':k));
    const example=checks.tasks[task].examples[seed];
    if(example){
      same(next,example.chromeFinal.map(v=>v*1000),.0051);
      if(example.judge.distance!=null)same(numbers(verdict[3]),[example.judge.distance*1000],.0051);
      assert.equal(example.judge.success,!!+r.chrome_ok);
    }
  }
  await click('.rs-close');
}
async function finish(task,seed=300000){
  await click('.pool-finish');
  await q('.rs-badge.won,.rs-badge.lost').waitFor();
  const n=Number(await attr('step')),r=expected.get(task+'/'+seed);
  assert(n>0&&n<=500);assert.equal(await elapsed(),clock(50*n));
  if(checks.chrome===browser.version()&&r){
    assert.equal(+r.chrome_steps,n);
    assert.equal(await q('.rs-badge.won').isVisible(),!!+r.chrome_ok);
  }
  assert(await q('.pool-finish').isHidden());
  await checkSignals(task,seed,r);
  await click('.exec-button');
  const calls=await q('.exec-list').innerText();
  for(const name of ['play','clip','set_goal','format_action','run_controller','mj_step1','mj_step2',
    'mj_jacSite','opspace_matrices','nullspace_torques','_get_observations','_check_success'])
    assert(calls.includes(name),name+' missing in call history');
  await click('.exec-button');await shot(task+'-'+seed);
}
async function signals(){
  await click('.rs-inspect');
  for(let i=0;i<4;i++){
    await q('.rs-tabs button').nth(i).click();
    await fit();
    assert((await q('.rs-rows b').count())>=5);
    if(i===2)await shot('joints');
  }
  await q('.rs-close').click();
  for(const view of ['full','above','grip','object','work']){
    await click('.fetch-angle');
    assert.equal(await q('.fetch-angle').getAttribute('data-view'),view);
    if(view==='grip'||view==='full')await shot(view);
  }
  await click('.rs-marks');assert.equal(await q('.rs-marks').getAttribute('aria-pressed'),'false');
  await click('.home');await click('.rs-marks');
}
async function pauseAndSplit(){
  await click('.toggle');
  await page.waitForFunction(()=>+document.querySelector('.rs-badge').dataset.step>=3);
  await click('.toggle');
  await page.waitForFunction(()=>document.querySelector('.runstate').textContent==='Paused');
  await settle();
  const state=await attr('step'),pose=await image();
  await page.waitForTimeout(450);
  assert.equal(await attr('step'),state);assert.deepEqual(await image(),pose);
  await click('.rs-inspect');await click('.rs-servo');
  await wait('reset');assert.equal(new URL(page.url()).searchParams.get('servo'),'1');
  for(const {key} of profiles['rs-Lift'].ops){
    if(key==='tail')break;
    await click('.step');await wait(key);
  }
  assert.equal(await elapsed(),clock(2));
  for(const op of ['first','torque','step']){
    await click('.step');await wait(op);
    assert.equal(await elapsed(),clock(op==='step'?4:2));
  }
  await click('.reset');await wait('reset');
  await finish('rs-Lift');
}
try{
  for(const [i,task] of Object.keys(profiles).entries()){
    if(process.env.ONLY&&process.env.ONLY!==task)continue;
    console.log(task);
    await page.setViewportSize({width:1440,height:920});
    await open(task,300000,i%2===1);await first(task);await checkpoint(task);
    if(task==='rs-NutAssemblySquare')await signals();
    await finish(task);
    await click('.reset');await wait('reset');
    if(task==='rs-Lift')await pauseAndSplit();
    for(const width of [820,530,390,350,320]){
      await page.setViewportSize({width,height:870});
      await fit();
    }
    if(task==='rs-NutAssemblySquare'){
      await click('.rs-inspect');await fit();await click('.rs-close');
      await checkpoint(task);
      if(expected.has(task+'/300097')){
        for(const seed of [300097,300098,300099]){
          await q('.table-layout').selectOption(String(seed));await wait('reset');
          assert.equal(await elapsed(),clock(0));
          const p=new URL(page.url()).searchParams;
          assert.equal(p.get('seed'),String(seed));assert(!p.has('revision'));
          await finish(task,seed);await fit();
        }
        await q('.table-task').selectOption('rs-Stack');
        await q('.rs-badge[data-operation="reset"]').waitFor();
        assert.equal(await q('.table-layout').inputValue(),'300099');
        assert.equal(await q('.program-size').textContent(),'128 B');
        assert.equal(new URL(page.url()).searchParams.get('task'),'rs-Stack');
      }
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS · '+browser.version()+' · '+(process.env.ONLY||'EN/中文 · 4 tasks')+', 6 widths, real source spans, calls, controls and clocks');
}catch(e){
  console.error('At',page.url(),await q('.watch').innerText({timeout:1000}).catch(()=>''),errors);
  if(out)await page.screenshot({path:join(out,'exception.png')});
  throw e;
}finally{await browser.close()}
