// Fresh, disposable Chromium profile against a loopback preview.
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {launch,site,useWheel} from './context.mjs';

const out=process.argv[2];
if(out)await mkdir(out,{recursive:true});
const {page:p,browser,errors}=await launch();
const expected=new Map();
const report=new URL('checks.json',import.meta.url);
if(existsSync(report)&&JSON.parse(await readFile(report)).chrome===browser.version()){
  const records=(await readFile(new URL('results.csv',import.meta.url),'utf8')).trim().split('\n');
  const keys=records.shift().split(',');
  for(const row of records){
    const fields=row.split(',');
    expected.set(fields[0]+'/'+fields[1],{steps:Number(fields[keys.indexOf('chrome_steps')]),
      hit:fields[keys.indexOf('chrome_ok')]==='1'});
  }
  assert.equal(expected.size,5000);
}
const root=p.locator('.bench'),q=s=>root.locator(s),click=s=>q(s).click();
const op=name=>q('.mw-badge[data-operation="'+name+'"]').waitFor();
const shot=async key=>{if(out)await root.screenshot({path:join(out,key+'.png')})};
const canvas=()=>q('canvas.robot-view').evaluate(c=>c.toDataURL());
const active=()=>p.evaluate(()=>[...(CSS.highlights.get('piper-current')||[])].map(r=>r.toString()).join(''));
const isEnd=()=>p.waitForFunction(()=>document.querySelector('.mw-badge')?.className.match(/passed|missed/));
const keys=['mw-push','mw-door-open','mw-button-press-topdown','mw-window-close','mw-drawer-close',
  'mw-peg-insert-side','mw-pick-place','mw-drawer-open','mw-window-open','mw-reach'];
let local;
async function open(task,seed=300000,zh=false){
  const url=new URL(site);
  url.hash='golf-robot';url.searchParams.set('task',task);url.searchParams.set('seed',seed);
  if(zh)url.searchParams.set('lang','zh');
  if(local)url.searchParams.set('fetchAssets','local');
  await p.goto(url.href,{waitUntil:'domcontentloaded'});
  await op('reset');
  assert.equal(await q('.table-task').inputValue(),task);
  assert.equal(await q('.table-layout').inputValue(),String(seed));
  assert.equal(await q('.table-layout option').count(),500);
  assert.equal(await q('.table-task optgroup[label*="Sawyer"] option').count(),10);
  assert(await q('.mw-bars').isHidden());
  assert(await q('.mw-readings').isVisible());
  assert.equal(await q('.elapsed').textContent(),'0.0 ms');
  assert.equal(await p.locator('#run-checks').getAttribute('data-result'),'mw-golf/results.csv');
  assert.equal(await p.locator('#run-checks').getAttribute('data-method'),'mw-golf/README.md');
  assert(await p.locator('#run-checks a').first().getAttribute('href').then(h=>h.endsWith('/tools/mw-golf/README.md')));
}
async function inspect(){
  const [w,overlap,overflow]=await p.evaluate(()=>{
    const size=s=>document.querySelector(s).getBoundingClientRect();
    const a=size('.mw-output'),b=size('.pool-finish'),m=document.querySelector('.measure');
    return [innerWidth,Math.max(0,a.right-b.left)*Math.max(0,b.bottom-a.top),
      Math.max(0,m.scrollWidth-m.clientWidth)];
  });
  assert.equal(overlap,0,'Overlapping controls at width '+w);
  assert.equal(overflow,0,'Overfull measurement row at width '+w);
}
async function first(task){
  const raw=(await readFile(new URL('../../docs/lab/mw-golf/'+task+'.py.txt',import.meta.url))).toString();
  assert.equal(await q('.program-size').textContent(),raw.length+' B');
  await click('[data-version="raw"]');
  assert.equal(await q('.compact').evaluate(el=>el.firstChild.data),raw);
  const source=await q('.compact a').first().getAttribute('href');
  assert(source.includes('/tantansir/policy-golf/blob/27be6f38f7f6bae18d95d5cf1020db3eb769c311/tasks/'));
  await click('.step');await op('o');
  await click('.step');
  await p.waitForFunction(()=>document.querySelector('.mw-badge').dataset.operation!=='o');
  const fragment=await active();
  assert(fragment.length>0&&fragment.length<raw.length&&raw.includes(fragment),task+' source highlight');
  if(task==='mw-push'){
    assert.equal(fragment,'o[3]<.5');
    assert.match(await q('.mw-readings').innerText(),/≥ 50 mm/);
    // A suspended expression must remain stable across animation frames.
    await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
    assert.equal(await active(),fragment);assert.equal(await q('.elapsed').textContent(),'0.0 ms');
    for(const [key,sub] of [['offset','4+32*(o[3]<.5)'],['aim','o[4+32*(o[3]<.5):][:2]'],
                          ['hand','o[:2]'],['diff','o[4+32*(o[3]<.5):][:2]-o[:2]']]){
      await click('.step');await op(key);
      assert.equal(await active(),sub);
    }
    assert(await q('.mw-bars').isHidden());
    await click('.step');await op('move');
    await click('.step');await op('grip');
    await click('.step');await op('action');
    assert(await q('.mw-bars').isVisible());
    assert.equal(await q('.mw-output-title').innerText(),'Raw command');
    for(const [key,title] of [['clip','Clipped command'],['target','Mocap target · mm'],
        ['fingers','Two finger controls'],['physics','Clipped command'],['sense','New hand xyz + opening']]){
      await click('.step');await op(key);
      assert.equal(await q('.mw-output-title').innerText(),title);
      assert.equal(await q('.elapsed').textContent(),['physics','sense'].includes(key)?'12.5 ms':'0.0 ms');
    }
    await click('.step');await op('success');
    assert.equal(await q('.mw-badge').getAttribute('data-step'),'1');
  }
  await click('[data-version="guide"]');
  assert((await q('.guide-text').innerText()).includes('12.5'));
  await click('[data-version="trace"]');
  await click('.reset');await op('reset');
}
async function finish(){
  await click('.pool-finish');await isEnd();
  const n=Number(await q('.mw-badge').getAttribute('data-step'));
  assert(n>0&&n<=500);assert.equal(await q('.elapsed').textContent(),(n*12.5).toFixed(1)+' ms');
  assert(await q('.pool-finish').isHidden());
  if(expected.size){
    const trial=await q('.table-task').inputValue()+'/'+await q('.table-layout').inputValue();
    assert.deepEqual({steps:n,hit:await q('.mw-badge.passed').isVisible()},expected.get(trial),trial);
  }
  await click('.exec-button');
  const calls=await q('.exec-list').innerText();
  for(const name of ['play','clip','set_xyz_action','mj_step ×5','mj_forward','gripper_contact','_get_obs','evaluate_success'])
    assert(calls.includes(name),name+' missing from '+calls);
  await click('.exec-button');
  return n;
}

try{
  local=await useWheel(p);
  for(const task of keys){
    const seed=task==='mw-drawer-close'?300095:300000;
    await open(task,seed);await inspect();
    await shot(task);
    const before=await canvas();
    await first(task);
    if(task==='mw-push'){
      await click('.mw-jump');await op('carry');
      await p.waitForFunction(()=>document.querySelector('.mw-jump').hidden);
      assert.equal(await q('.watch output').innerText(),'true');
      assert.notEqual(await canvas(),before);
      await shot('switch');
      await click('[data-version="raw"]');assert.equal(await active(),'o[3]<.5');
      await shot('original');
      await click('[data-version="trace"]');
      await click('.step');await op('offset');
      assert.equal(await q('.watch output').innerText(),'36');
    }
    if(task==='mw-reach'){
      assert(await q('.mw-jump').isHidden());
      await click('.toggle');
      await p.waitForFunction(()=>Number(document.querySelector('.mw-badge').dataset.step)>2);
      await click('.toggle');
      await p.waitForFunction(()=>document.querySelector('.runstate').textContent==='Paused');
      await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
      const count=await q('.mw-badge').getAttribute('data-step');
      assert(Number(count)>0&&Number(count)<235);
      await click('.step');await op('o');
      assert.equal(await q('.mw-badge').getAttribute('data-step'),count);
      await click('.reset');await op('reset');
      assert.equal(await q('.elapsed').textContent(),'0.0 ms');
    }
    if(task==='mw-window-close'){
      await click('.step');await op('o');
      await click('.step');await op('left');await shot('window-input');
      await click('.reset');await op('reset');
    }
    if(['mw-door-open','mw-window-close','mw-drawer-open'].includes(task)){
      await click('.mw-jump');await op('physics');
      assert(await q('.mw-jump').isHidden());
      const ids=await q('.mw-badge').getAttribute('data-geoms');
      const bodies=await q('.mw-badge').getAttribute('data-touch');
      const line=await q('.watch output').innerText();
      if(task==='mw-drawer-open'){
        assert(ids.split(' ').includes('32'));assert(line.includes('leftclaw #32'));
        assert.match(await q('.mw-readings').innerText(),/#32 0\.9\d+ mm/);
      }else{
        assert(ids.split(' ').includes('27'));assert(line.includes('right_hand #27'));
        assert.equal(await q('.mw-badge strong').innerText(),'Base contact');
      }
      assert(line.includes(bodies.split(' ')[0]));
      await shot(task+'-contact');
    }
    const n=await finish();
    assert.notEqual(await canvas(),before);
    if(task==='mw-drawer-close'){
      assert.equal(n,500);assert(await q('.mw-badge.missed').isVisible());
    }else assert(await q('.mw-badge.passed').isVisible());
    await shot(task+'-end');
    console.log(task,seed,n,await q('.mw-badge strong').innerText());
  }
  // A brief contact can pass between two samples. Do not invent a pause.
  await open('mw-window-open',300001);
  await click('.mw-jump');await isEnd();
  assert.equal(await q('.mw-badge span').innerText(),'No sampled contact');
  assert(await q('.pool-finish').isHidden());
  await shot('brief-event');
  await p.setViewportSize({width:390,height:844});
  await open('mw-push',300000,true);await inspect();
  await click('.mw-jump');await op('carry');
  assert.equal(await q('.mw-badge strong').innerText(),'瞄准目标');
  await shot('mobile-zh');
  const old=await canvas();
  await click('.fetch-angle');assert.notEqual(await canvas(),old);
  await click('.mw-layers');assert.equal(await q('.mw-layers').getAttribute('aria-pressed'),'false');
  await click('.home');await click('.mw-layers');
  await click('.reset');await op('reset');
  await q('.table-task').selectOption('mw-drawer-close');
  await p.waitForURL(/task=mw-drawer-close/);await op('reset');
  await q('.table-layout').selectOption('300095');
  await p.waitForURL(/seed=300095/);await op('reset');await inspect();
  await click('.mw-jump');await op('physics');
  await p.waitForFunction(()=>document.querySelector('.mw-jump').hidden);
  assert(['夹爪接触','夹爪底座接触'].includes(await q('.mw-badge strong').innerText()));
  const touch=await q('.mw-badge').getAttribute('data-touch');
  assert(touch.length>0&&(await q('.watch output').innerText()).includes(touch.split(' ')[0]));
  await shot('mobile-contact');
  assert.equal(await finish(),500);
  await shot('mobile-timeout');
  await q('.table-task').selectOption('mw-pick-place');
  await p.waitForURL(/task=mw-pick-place/);await op('reset');
  assert.equal(await q('.table-layout').inputValue(),'300095');
  assert.equal(new URL(p.url()).searchParams.get('seed'),'300095');
  await p.setViewportSize({width:360,height:790});
  for(const [task,seed] of [['mw-pick-place',300366],['mw-door-open',300157]]){
    await open(task,seed);await inspect();
    await shot('mobile-'+task);
    await finish();await shot('mobile-'+task+'-end');
  }
  await open('mw-peg-insert-side',300499);await inspect();
  await click('.step');await op('o');await shot('mobile-en');
  await p.route('**/lab/mw-golf/mw-reach.py.txt',r=>r.fulfill({body:'play=lambda o:[0,0,0,0]',contentType:'text/plain'}));
  const url=new URL(site);url.search='?task=mw-reach&seed=300000'+(local?'&fetchAssets=local':'');url.hash='golf-robot';
  await p.goto(url.href,{waitUntil:'domcontentloaded'});
  await q('.failure').waitFor();
  assert.equal(await q('canvas.robot-view').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Source spans, controls, calls, all 10 tasks, mobile views, 14 finishes and source integrity verified.');
}catch(e){
  if(out)await p.screenshot({path:join(out,'ui-error.png'),fullPage:true});
  throw e;
}finally{await browser.close()}
