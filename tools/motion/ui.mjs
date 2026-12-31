// Exercise the same public controls a visitor uses. Observe worker responses,
// including calls and decoded parameters. Never replace a model or sensor.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=new URL(process.argv[2]||'http://127.0.0.1:4292/');
const out=process.argv[3];
const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
const p=await browser.newPage({viewport:{width:1390,height:920},reducedMotion:'reduce'});
const issues=[];
p.on('pageerror',e=>issues.push(e.message));
p.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,200))});
p.setDefaultTimeout(70000);
const bench=p.locator('.bench.motion'),q=s=>bench.locator(s),click=s=>q(s).click();
const shot=async name=>{if(out)await bench.screenshot({path:join(out,name+'.png')})};
async function state(){
  const value=await p.evaluate(()=>{
    const {motion:m,time,line,values,trace,done}=window.recent;
    const active=[...document.querySelectorAll('.motion .listing .statement')].findIndex(e=>e.parentElement.classList.contains('on'));
    const result={m:{...m,images:null},time,line,active,done,op:trace.ops.at(-1),v:values[line],
      label:document.querySelector('.motion .watch output').textContent,
      span:[...(CSS.highlights?.get('piper-current')||[])].map(r=>r.toString()).join(''),
      clock:document.querySelector('.motion .elapsed').textContent};
    return result;
  });
  assert.equal(value.time,value.clock);
  if(value.line>=0){
    assert.equal(value.line,value.op.line);
    assert.equal(value.v,value.op.value);
    assert.ok(value.op.owner);
    if(await q('.listing').isVisible())assert.equal(value.line,value.active);
  }
  return value;
}
async function next(action){
  const prior=await p.evaluate(()=>window.framesSeen);
  await click(action);
  await p.waitForFunction(n=>window.framesSeen>n,prior);
  return state();
}
async function ready(){
  await q('.step:enabled').waitFor();
  await p.waitForFunction(()=>window.recent?.motion);
  assert.equal(await q('.table-source').inputValue(),'motion');
  const s=await state();
  assert.equal(s.line,-1);assert.equal(s.m.seen,0);
  assert.deepEqual(s.m.slots,[]);
}
async function reload(action){
  const gen=await p.evaluate(()=>window.gen);
  await action();
  await p.waitForFunction(n=>window.gen>n,gen);
  await ready();
}
async function layout(width,name){
  await p.setViewportSize({width,height:935});
  await p.waitForTimeout(64);
  const errors=await bench.evaluate(b=>{
    const query=s=>[...b.querySelectorAll(s)].filter(v=>v.offsetWidth);
    const issues=[];
    function check(els,within){
      const r=within.getBoundingClientRect();
      for(const [idx,a] of els.entries()){
        const x=a.getBoundingClientRect();
        if(x.left<r.left-1||x.right>r.right+1||x.top<r.top-1||x.bottom>r.bottom+1)issues.push('outside '+a.className);
        for(const other of els.slice(idx+1)){
          const y=other.getBoundingClientRect();
          if(Math.min(x.right,y.right)>Math.max(x.left,y.left)+1&&Math.min(x.bottom,y.bottom)>Math.max(x.top,y.top)+1)
            issues.push('overlap '+a.className+' / '+other.className);
        }
      }
    }
    check(query('.stage-head select,.elapsed'),b.querySelector('.stage-head'));
    check(query('.rail-pair,.rail-params>.rail-button,.rail-goal,.rail-deck>.rail-top>.rail-button,.rail-readings,.rail-film,.rail-rubric,.rail-range,.piper-camera,.home,.pool-finish')
      .filter(e=>getComputedStyle(e).visibility!=='hidden'),b.querySelector('.stage'));
    if(document.documentElement.scrollWidth>innerWidth+1)issues.push('page scroll');
    return issues;
  });
  assert.deepEqual(errors,[],name+' at '+width+'px '+JSON.stringify(errors));
  if([390,1390].includes(width))await shot(name+'-'+width);
}
async function until(phase){
  await click('.toggle');
  await p.waitForFunction(phase=>window.recent?.motion?.stage===phase,phase);
  await click('.toggle');
  await p.waitForTimeout(80);
  const s=await state();assert.equal(s.m.stage,phase);
  return s;
}
async function finish(){
  await click('.pool-finish');
  await p.waitForFunction(()=>window.recent?.finished);
  const s=await state();
  assert.equal(s.m.stage,'score');assert.ok(s.done);
  console.log(new URL(p.url()).search,s.m.verdict.success,s.m.verdict.mm,s.time);
  return s;
}
try{
  await p.addInitScript(()=>{
    window.gen=window.framesSeen=0;
    const W=window.Worker;
    window.Worker=class extends W{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data})=>{
          if(data.error)console.error(data.error);
          if(!data.motion)return;
          if(data.start){window.gen++;window.first=data}
          window.recent=data;window.framesSeen++;
        });
      }
    };
  });
  await p.goto(new URL('?layout=2#motion',base).href,{waitUntil:'domcontentloaded'});
  await ready();
  const advance=await next('.step');
  assert.equal(advance.m.stage,'photo');assert.equal(advance.m.x,19.11709963876546);
  assert.equal((await next('.step')).m.seen,1);
  const estimate=await until('predict');
  assert.equal(estimate.m.truth,null);
  assert.ok(Math.abs(estimate.m.estimate-20.1542193)<1e-6);
  await click('[data-version=raw]');
  const original=await state();
  assert.ok(original.span.startsWith('N=(tanh('),original.span);
  await click('[data-version=trace]');
  assert.equal(await p.evaluate(()=>Object.values(window.first.params).flat(4).length),57);
  await click('.rail-params>.rail-button');
  await q('.rail-sheet[open]').waitFor();assert.equal(await q('.rail-sheet details').count(),6);
  await p.keyboard.press('Escape');
  for(const w of [1390,1024,822,768,430,390,320,1390])await layout(w,'guide');
  const first=await finish();
  assert.equal(first.m.verdict.success,true);
  assert.equal(first.m.slots.length,4);
  await click('.rail-deck>.rail-top>.rail-button');
  assert.ok((await q('.rail-actual b').innerText()).includes('19.79'));
  await click('.rail-deck>.rail-top>.rail-button');
  await reload(()=>click('.rail-pair button:last-child'));
  const second=await finish();
  assert.ok(second.m.truth<0&&first.m.truth-second.m.truth>39&&second.m.verdict.success);
  await reload(()=>q('.table-revision').selectOption('rgb'));
  assert.ok(!(await finish()).m.verdict.success);
  await reload(()=>q('.table-kind').selectOption('goal'));
  assert.equal(await q('.table-layout option').count(),192);
  assert.equal((await finish()).m.verdict.success,true);
  await reload(()=>q('.table-kind').selectOption('check'));
  assert.equal(await q('.table-layout option').count(),96);
  assert.equal((await finish()).m.checks.length,4);
  await reload(()=>q('.table-revision').selectOption('softmax'));
  assert.ok((await finish()).m.verdict.success);
  await p.goto(new URL('?layout=10&lang=zh&pair=1#motion',base).href);
  await ready();const slot=await until('slot');assert.equal(slot.m.slots.length,1);
  assert.ok(slot.op.calls.some(c=>c.path.includes('policy')));
  for(const w of [1390,821,440,390,320])await layout(w,'place');
  const r=await finish();assert.ok(r.m.verdict.success&&r.m.verdict.shifts===2);
  await next('.reset');await ready();
  await reload(()=>q('.table-kind').selectOption('photo'));
  assert.equal(await q('.table-layout option').count(),48);
  assert.ok((await finish()).m.verdict.success);
  assert.deepEqual(issues,[]);
  console.log('Motion JEPA UI verified');
}finally{if(issues.length)console.error(issues);await browser.close()}
