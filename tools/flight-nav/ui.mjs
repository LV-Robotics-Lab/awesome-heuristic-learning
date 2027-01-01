// Exercise the public module, with its real worker, C++ dynamics and WebGL.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {modes} from '../../docs/lab/flight-nav/setup.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
const base=process.argv[2]||'http://127.0.0.1:4198/';
try{
  const p=await browser.newPage({viewport:{width:1400,height:925},reducedMotion:'reduce'});
  const q=s=>p.locator(s),click=s=>q(s).click(),select=(s,v)=>q(s).selectOption(v);
  const panel=q('.bench.air-nav'),read=()=>panel.evaluate(e=>({...e.dataset})),errors=[];
  const at=fields=>p.waitForFunction(fields=>{
    const root=document.querySelector('.bench.air-nav');
    return root?.dataset.ready==='true'&&Object.entries(fields).every(([k,v])=>root.dataset[k]===String(v));
  },fields);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400&&r.url().includes('/lab/flight-nav/'))errors.push(r.url())});
  p.setDefaultTimeout(35000);
  async function open(query,zh=false){
    await p.goto(new URL('?'+(zh?'lang=zh&':'')+query+'#flight-lab',base).href,{waitUntil:'domcontentloaded'});
    await at({});
    assert.equal(await q('.pool-scene select').inputValue(),'flight-nav');
    assert.ok(await q('.lab-tabs a[href$="#flight-lab"]').count()<=1);
  }
  async function fit(width){
    await p.setViewportSize({width,height:980});
    await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
    const issues=await panel.evaluate(root=>{
      const issues=[],stage=root.querySelector('.stage').getBoundingClientRect();
      const items=['.pool-scene','.na-model','.na-task','.na-sensor','.na-badge','.na-right','.na-screen',
        '.na-result','.na-metric','.na-call','.na-mixer','.na-actions'];
      const rects=items.map(k=>[k,root.querySelector(k).getBoundingClientRect()]).filter(([,r])=>r.width&&r.height);
      if(root.scrollWidth>root.clientWidth+1)issues.push('overflow');
      if(root.querySelector('.na-field').width<220)issues.push('empty canvas');
      for(const [i,[name,r]] of rects.entries()){
        if(r.left<stage.left-1||r.right>stage.right+1||r.bottom>stage.bottom+1||r.top<stage.top-1)issues.push(name+' out');
        for(const [n,s] of rects.slice(i+1)){
          if(Math.min(r.right,s.right)>Math.max(r.left,s.left)+1&&Math.min(r.bottom,s.bottom)>Math.max(r.top,s.top)+1)issues.push(name+' × '+n);
        }
      }
      return issues;
    });
    assert.deepEqual(issues,[],width+' px '+issues.join(', '));
  }
  const sizes=[320,375,820,821,1080,1300,1460];
  let n=0;
  const only=process.argv[3];
  let tested=0;
  for(const task of modes)for(const pilot of ['compact','perf']){
    if(only&&only!==task){n++;continue}
    const zh=n%2===0;
    await open('airTask='+task+'&flight='+pilot+'&navAt=2',zh);
    await at({task,pilot,tick:2,time:'0.040',samples:task==='tracking'?20:10});
    await fit(sizes[n%sizes.length]);n++;
    const s=await read();
    assert.equal(s.done,'false');
    assert.ok(+s.op>=40);
    await click('.exec-button');
    const visits=q('.exec-list li button');
    assert.equal(await visits.count(),+s.op);
    const chains=await visits.locator('code').allTextContents();
    const flight=chains.findIndex(e=>e.includes('Flight::step')&&e.includes('Quadrotor::step'));
    assert.ok(flight>=1);
    assert.ok(chains.some(e=>e.includes('Session::compute')));
    assert.ok(chains.at(flight-1).includes('getControl'));
    await visits.nth(flight).click();
    await at({op:flight+1,time:'0.022',samples:1,actor:task==='tracking'?1:0,step:'plant'});
    assert.match(await q('.exec-path').textContent(),/Quadrotor::step/);
    const frame=await read();
    assert.equal(frame.line,'51');
    await click('.rv-prev');
    await at({op:flight,time:'0.020',samples:0,step:'mix'});
    const command=await q('.na-m small').allTextContents();
    assert.ok(command.every(x=>/^↑ \d+$/.test(x)));
    await click('.step');await at({op:flight+1});
    assert.deepEqual(await read(),frame);
    assert.equal(new URL(p.url()).searchParams.get('navOp'),frame.op);
    await click('.rv-row.on .statement');
    assert.equal((await read()).mode,'guide');
    await click('.rv-guide .rv-hot button');
    assert.equal((await read()).mode,'raw');
    assert.match(await q('.rv-raw .rv-hot').textContent(),/q\.step\(dt\)/);
    assert.match(await q('.rv-raw a').getAttribute('href'),/loop\.hpp#L51$/);
    await click('[data-version="trace"]');await click('[data-version="raw"]');
    assert.match(await q('.rv-raw select').inputValue(),new RegExp('_'+pilot+'\\.hpp$'));
    await click('[data-version="trace"]');
    if(!await q('.na-tick').isVisible())await p.setViewportSize({width:375,height:980});
    await click('.na-tick');await at({tick:3,time:'0.060'});
    await click('.na-screen');await q('.na-detail:visible').waitFor();
    assert.ok((await q('.na-detail output').textContent()).length>5);
    await p.keyboard.press('Escape');await q('.na-detail').waitFor({state:'hidden'});
    await click('.na-hints');assert.equal(new URL(p.url()).searchParams.get('navHint'),'0');
    await select('.na-cam','overhead');
    assert.equal(new URL(p.url()).searchParams.get('navCam'),'overhead');
    await click('.reset');await at({tick:0});
    tested++;console.log(task,pilot,'OK',s.op);
  }
  await p.setViewportSize({width:1335,height:925});
  const dense='airTask=dynamic_depth&airSeed=40&navMap=open&navCount=24&navSpeed=6&navPatrol=4';
  await open(dense+'&navAt=379');
  await at({time:'7.570',done:true,samples:5,verdict:2});
  assert.equal(await q('.na-result').textContent(),'Collision');
  assert.equal(await q('.step').isDisabled(),true);
  await click('.rv-prev');
  await at({done:false});
  assert.equal(await q('.na-result').isVisible(),false);
  await click('.step');await at({done:true});
  await click('.na-compare');
  await q('.na-pairs button:nth-child(4):enabled').waitFor();
  const outcomes=await q('.na-pairs button').evaluateAll(list=>list.map(b=>b.dataset.outcome));
  assert.deepEqual(outcomes,['other','other','pass','pass']);
  await click('.na-pairs button:nth-child(4)');
  await at({task:'dynamic_lidar',time:'8.094',done:true,samples:7,verdict:1});
  const u=new URL(p.url());
  assert.equal(u.searchParams.get('airSeed'),'40');
  assert.equal(u.searchParams.get('navAt'),'405');
  await q('.rv-seek').evaluate(e=>{e.value='1';e.dispatchEvent(new Event('change'))});
  await at({tick:1,time:'0.020'});
  await click('.na-setup');await q('.na-seed').fill('42');
  await click('.na-submit');await at({});
  await p.waitForFunction(()=>document.querySelector('.bench')?.classList.contains('playing'));
  await p.waitForFunction(()=>+document.querySelector('.bench').dataset.tick>1);
  await click('.toggle');
  const before=await read();
  await p.waitForTimeout(250);
  assert.deepEqual(await read(),before);
  await select('.na-cue','mix');await at({step:'mix'});
  const mix=await read();
  await click('.step');await at({step:'plant',samples:1});
  assert.ok(Math.abs(+(await read()).time-mix.time-.002)<1e-6);
  const uri=p.url(),now=await read();
  await p.reload({waitUntil:'domcontentloaded'});await at({});
  assert.deepEqual(await read(),now,uri);
  await select('.na-task','track');await at({task:'tracking'});
  await click('.reset');await at({tick:0});
  await select('.na-cue','missing');await at({tick:17,step:'measurement'});
  assert.match(await q('.na-call').textContent(),/60 ms/);
  await select('.na-cue','blocked');await at({tick:823,step:'sight'});
  assert.match(await q('.na-call').textContent(),/Occluded/);
  await select('.na-cam','other');
  await click('.notes');await q('dialog[open] .flight-compare').waitFor();
  assert.equal(await q('dialog[open] .flight-compare a').count(),5);
  await p.keyboard.press('Escape');
  await select('.pool-scene select','flight-lab');
  await q('.air-race[data-ready="true"]').waitFor();
  assert.ok(!new URL(p.url()).searchParams.has('airTask'));
  await select('.pool-scene select','flight-nav');
  await at({task:'dynamic_lidar'});
  assert.equal(new URL(p.url()).hash,'#flight-lab');
  assert.equal(new URL(p.url()).searchParams.get('airTask'),'dynamic_lidar');
  assert.deepEqual(errors,[]);
  assert.equal(tested,only?2:14);
  console.log('OK',browser.version(),tested,'policies, transitions, calls, pause, deep link, comparison');
}finally{await browser.close()}
