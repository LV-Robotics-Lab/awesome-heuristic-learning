// Run 'node tools/trace.mjs' for the scheduler. Add the local or published
// site root for the browser checks (Playwright, Chrome). Use --python to
// include the two Pyodide programs. ImageNet's gallery test needs weights.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {Runner} from '../docs/lab/runner.js';
import {invoke,nested} from '../docs/lab/calls.js';

function scheduler(){
  let n=0,sideEffects=0;
  function* child(){
    for(let i=0;i<2;i++){
      invoke('apply',()=>invoke('commit',()=>sideEffects++));
      yield {line:2,value:sideEffects};
    }
  }
  const runner=new Runner({
    dt:.002,lines:['once','unused','update','done'],
    reset(){n=0},time:()=>n,readout:()=>[],
    *tick(){
      if(!n)yield {line:0,value:'first'};
      yield* nested('repeat',child());
      yield {line:3,value:++n};
      return n===50;
    }
  });
  runner.step();
  assert.equal(sideEffects,0);
  runner.step();
  const one=runner.state();
  assert.equal(one.trace.complete,false);
  assert.equal(one.trace.ops[1].calls.at(-1).path,'tick › repeat › apply › commit');
  runner.advance(.008,1);
  const four=runner.state();
  assert.deepEqual(four.trace.ops.map(e=>[e.line,e.value]),[[2,'7'],[2,'8'],[3,'4']]);
  assert.equal(four.trace.complete,true);
  assert.equal(four.trace.visited[0],1);
  assert.equal(four.trace.visited[1],undefined);
  assert.equal(one.trace.ops.length,2);
  assert.equal(one.trace.visited[2],1);
  assert.equal(sideEffects,8);
  runner.step();
  assert.equal(runner.state().trace.seq,5);
  assert.equal(sideEffects,9);
  runner.reset();
  assert.deepEqual(runner.state().trace,{seq:0,complete:false,visited:[],ops:[]});
  runner.advance(.1,1);
  assert.equal(sideEffects,109);
  assert.equal(runner.done,true);
  runner.step();
  assert.equal(sideEffects,109);
  console.log('Scheduler, resume, branch, calls, repeated line, reset, end OK');
}
scheduler();
const base=process.argv.find(s=>s.startsWith('http'));
if(!base)process.exit(0);
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1400,height:950},reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
const q=s=>page.locator(s);
const go=async(route,calls=true)=>{
  const url=new URL(route,base);
  if(calls)url.searchParams.set('calls','1');
  await page.goto('about:blank');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  if(calls)await q('.exec-bar[data-cycle]').waitFor();
};
const rows=()=>q('.exec-list li').evaluateAll(nodes=>nodes.map(li=>
  [...li.firstChild.children].map(x=>x.textContent)));
const paths=async()=>(await rows()).map(r=>r[1]).join('\n');
const step=async(n=1)=>{
  for(let i=0;i<n;i++)await page.evaluate(async()=>{
    const bar=document.querySelector('.exec-bar'),button=document.querySelector('.bench .step');
    if(!button||button.disabled)throw Error('Cannot step at '+location.href);
    const token=()=>[bar.dataset.cycle,bar.dataset.operations,bar.dataset.complete].join(':');
    const initial=token();
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{observer.disconnect();reject(Error('No new operation '+initial+' '+location.href))},15000);
      const observer=new MutationObserver(()=>{
        if(token()===initial)return;
        observer.disconnect();clearTimeout(timer);resolve();
      });
      observer.observe(bar,{attributes:true});
      button.click();
    });
  });
};
async function check(route,n,...wants){
  await go(route);
  assert.equal(await q('.exec-bar').getAttribute('data-cycle'),'0',route);
  await step(n);
  const p=await paths();
  for(const want of wants)assert.match(p,want,route+' '+p.slice(0,250));
  console.log(route,n,'steps OK');
}
function count(text,rx,n){assert.equal((text.match(rx)||[]).length,n,String(rx))}
async function fit(){
  for(const width of [1440,820,375,320]){
    await page.setViewportSize({width,height:820});
    const ok=await page.evaluate(()=>['.exec-bar','.exec-list'].every(s=>{
      const el=document.querySelector(s);
      return el.clientWidth>100&&el.scrollWidth<=el.clientWidth+2&&el.clientHeight>14;
    }));
    assert.ok(ok,page.url()+' '+width);
  }
  await page.setViewportSize({width:1400,height:950});
}
try{
  if(!process.argv.includes('--only-python')){
    await check('#g1walk',21,/tick › schedule/,/mul_add ×6/,/Z › clip/,/ctrl.set ×4/,/mj_step/);
    assert.equal((await rows()).length,21);
    await fit();
    await q('[data-drive]').click();
    await page.waitForFunction(()=>document.querySelector('.exec-list li code')?.textContent.includes('keysToVW'));
    await q('.toggle').click();
    await q('.exec-button').click();
    assert.match(await q('.listing .statement code').first().textContent(),/keysToVW/);
    await q('.reset').click();
    await q('.exec-bar[data-cycle="0"]').waitFor();
    await step();
    assert.match(await q('.exec-path').textContent(),/schedule/);
    await check('#pen',10,/observe/,/advance › mj_step/);
    count(await paths(),/advance › mj_step/g,1);
    assert.match(await paths(),/mj_step\) ×4/);
    await step();
    assert.doesNotMatch(await paths(),/observe/);
    assert.equal((await rows())[0][0],'L5');
    assert.equal(await q('.listing .ran').count(),1);
    await check('?phase=3#pen',8,/advance › mj_step/);
    assert.doesNotMatch(await paths(),/observe|atan2/);
    await check('#ball',7,/math.dot ×21/,/mj_step/);
    await check('#go',12,/step › candidate ×361/,/distances ×2/,/tactics ×361/);
    await check('#fivedemos',1,/episode › play .*see › this.step › mj.mj_step ×2/);
    await step();
    assert.equal(await q('.exec-bar').getAttribute('data-cycle'),'2');
    await check('#mnist',10,/infer › secondOrder › derivative ×4/,/inversePatch/,/powers/);
    await check('?model=96#mnist',8,/sineInference › edges/,/transpose ×2/);
    if(await page.evaluate(()=>!!window.labCases?.cifar100))await check('#cifar100',6,/begin/,/e.lay/,/look › e.sample/,/look › e.accumulate/);
    await check('#langid',7,/classify › input.toLowerCase/,/classify › s.text.matchAll/);
    await check('#commands',11,/classify › spectrum/,/pow ×2196/);
    await check('#classic',5,/mountain › env.step/);
    await check('?env=acro&policy=tree#classic',7,/acroTree › observe/);
    await check('?env=lunar#classic',7,/tickBox › lunar › advance › env.step/);
    await check('#envpool',6,/tick › double/);
    await check('?control=cheetah&policy=staged#envpool',6,/simulateOne ×468/,/bestEight/);
    await check('?control=hopper#envpool',6,/tick › hopper/);
    await check('?control=gait#ant',8,/early.run › wave/);
    await check('#ant',9,/controller.evaluate › rollout/);
    await q('.exec-button').click();await q('.toggle').click();
    await q('.exec-bar[data-complete="true"]').waitFor();
    await q('.toggle').click();await q('.exec-button').click();
    assert.equal((await rows()).length,386);
    const proposals=(await rows()).filter(([line])=>line==='L6');
    assert.equal(proposals.length,95);
    for(const [,path] of proposals)assert.match(path,/controller.evaluate › rollout › mj.mj_step ×50/);
    await check('?lang=zh#tanks',23,/step › atob/,/initial › pair/);
    const visits=(await rows()).filter(a=>a[0]==='L6');
    assert.deepEqual(visits.map(x=>x[2][0]),['a','b','c','d']);
    await q('.exec-list li button').nth(7).click();
    assert.equal(await q('.listing .picked .current').textContent(),visits[0][2]);
    assert.match(await q('.exec-path').textContent(),/rate\(a\)/);
    assert.match(await q('.watch span').textContent(),/^画面停在第 \d+ 行$/);
    await step();
    assert.equal(await q('.exec-bar').getAttribute('data-cycle'),'2');
    await check('#flow',8,/basin.solve › this.env.run/,/basin.score/);
    assert.equal((await rows()).filter(r=>r[0]==='L7').length,25);
    await check('?fluid=vortex#flow',7,/env.integrate/,/env.finish/);
    await check('?fluid=sloshing#flow',11,/env.integrate/,/env.finish/);
    await check('?fluid=film#flow',10,/Jets.lines/,/env.observe/);
    await go('?player=62-start&calls=1#go63',false);
    await q('[data-match=pass]:enabled').click();
    await q('[data-match=calls] code').nth(4).waitFor();
    assert.equal(await q('[data-match=path]').textContent(),'play → state → search → play → state');
    console.log('Go engine boundary OK');
  }
  if(process.argv.includes('--python')||process.argv.includes('--only-python')){
    for(const py of [true,false]){
      await go(py?'#pybot':'#hlimage',false);
      await q('.bench .toggle:enabled').click({timeout:90000});
      const slider=py?'.py-rewind':'.hi-review';
      await q(slider+':not([hidden])').waitFor({timeout:300000});
      await q('.exec-button').click();
      const data=await paths();
      if(py){
        // L93 dispatches one handler. A handler may call other handlers.
        const events=await rows();
        const dispatched=n=>events.filter(([line,path])=>line==='L'+n&&path.startsWith('turn › '));
        assert.equal(dispatched(93).length,97);
        assert.equal(dispatched(86).length,16);
        assert.equal(dispatched(109).length,2);
        assert.match(data,/thing_i_did_with.respond › memory_store.respond/);
        assert.match(data,/turn › _choose/);
      }else{
        assert.match(data,/predict › _score_all_classes_flat/);
        const stages=(await rows()).filter(([line,path])=>+line.slice(1)<=200&&path.includes('_verify'));
        assert.equal(new Set(stages.map(x=>x[1])).size,8);
      }
      await fit();
      await q('.exec-list li button').nth(5).click();
      assert.equal(await q(slider+' input').inputValue(),'5');
      assert.equal(await q('.exec-bar').getAttribute('data-operations'),'6');
      console.log(py?'PyBot':'HL-ImageNet','entry and line events OK');
    }
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
