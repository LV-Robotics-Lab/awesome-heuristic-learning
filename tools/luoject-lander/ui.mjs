import {strict as check} from 'node:assert';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {local} from '../dyno/local.mjs';

const [source,shots]=process.argv.slice(2);
if(shots)await mkdir(shots,{recursive:true});
const lab=await local();
const {origin,page,errors}=lab;
const bench=page.locator('.bench.luo');
const get=async()=>bench.evaluate(el=>({...el.dataset}));
const here=s=>bench.locator(s);
const click=s=>here(s).click();
const settled=async condition=>{
  await page.waitForFunction(condition,undefined,{timeout:30000});
};
const ready=()=>settled(()=>document.querySelector('.bench.luo')?.dataset.runtime&&
  document.querySelector('.bench.luo')?.getAttribute('aria-busy')==='false');
const finish=()=>settled(()=>document.querySelector('.bench.luo')?.dataset.done==='true');
const pause=()=>settled(()=>document.querySelector('.bench.luo')?.dataset.mode==='paused');
const saved=async name=>{if(shots)await bench.screenshot({path:join(shots,name+'.png')})};
try{
  if(source&&source!=='-'){
    const allowed=new Set(['hl_env.py','hl_eval.py','heuristic_lunar_lander.py',
      'HS_checkpoints/heuristic_lunar_lander_best.json']);
    await page.context().route('**/media/sources/luoject/**',async route=>{
      const path=new URL(route.request().url()).pathname.split('luoject/')[1];
      if(!allowed.has(path))return route.abort();
      await route.fulfill({path:join(source,path)});
    });
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const lang of ['en','zh']){
    await page.goto(origin+'/?lang='+lang+'&env=lunar&policy=luoject&start=10999#classic');
    try{await ready()}catch(e){console.error((await page.locator('body').innerText()).slice(0,900));throw e}
    await page.evaluate(()=>document.fonts.ready);
    const first=await get();
    check.equal(first.line,'34');check.equal(first.seed,'10999');
    await click('.luo-line');
    await settled(()=>document.querySelector('.luo').dataset.line==='122');
    check.equal((await get()).state,first.state);
    check.match(await here('.exec-path').innerText(),/rollout.*select_action/);
    let op=await get();
    for(let i=0;i<55&&op.step==='0';i++){
      check.equal(op.state,first.state);
      await click('.luo-line');
      await page.waitForFunction(({file,line})=>{
        const s=document.querySelector('.bench.luo').dataset;
        return s.line!==line||s.file!==file;
      },op);
      op=await get();
    }
    check.equal(op.file,'hl_env.py');check.equal(op.line,'117');check.equal(op.step,'1');
    check.notEqual(op.state,first.state);
    await click('.luo-tick');
    await settled(()=>document.querySelector('.luo').dataset.line==='39');
    await click('.exec-button');check.match(await here('.listing').innerText(),/_shaping/);
    await click('.exec-button');
    await click('.cg-line');check.match(await here('.cg-code .cg-here').innerText(),/if done/);
    await click('.program-size');check.equal(await here('.luo-gains tr').count(),18);
    await click('[data-pane=trace]');
    await click('.luo-end');await finish();
    const released=await get();
    console.log(lang,'Released',released.seed,released.step,released.success,released.score);
    await saved(lang+'-end');
    await click('[data-play=initial]');
    await settled(()=>document.querySelector('.luo').dataset.initial==='true');
    check.equal((await get()).state,first.state);
    await click('.luo-end');await finish();
    const baseline=await get();
    console.log(lang,'Initial',baseline.seed,baseline.step,baseline.success,baseline.score);
    check.notEqual(baseline.score,released.score);
    await click('[data-play=best]');
    await settled(()=>document.querySelector('.luo').dataset.initial==='false');
    await here('.cg-seed').selectOption('11492');
    await settled(()=>document.querySelector('.luo').dataset.seed==='11492');
    await click('.toggle');
    await settled(()=>+document.querySelector('.luo').dataset.step>=10);
    await click('.toggle');await pause();await page.waitForTimeout(80);
    await click('.enlarge');check(await bench.evaluate(b=>b.classList.contains('expanded')));
    await page.keyboard.press('Escape');check(!(await bench.evaluate(b=>b.classList.contains('expanded'))));
    for(const width of [1440,880,390,340]){
      await page.setViewportSize({width,height:980});await page.waitForTimeout(100);
      const issues=await bench.evaluate(b=>{
        const failures=[];
        for(const node of b.querySelectorAll('.stage-head,.editor-head,.tools,.measure,.luo-stats>div,.luo-bids>div,.luo-clock,.luo-switch')){
          if(node.scrollWidth>node.clientWidth+2||node.scrollHeight>node.clientHeight+2)failures.push(node.outerHTML.slice(0,72));
        }
        const box=s=>b.querySelector(s).getBoundingClientRect();
        if(box('.luo-clock').left<box('.luo-switch').right)failures.push('clock');
        if(box('.listing .on').bottom>box('.cg-scroll').bottom+1)failures.push('active line');
        if(box('canvas').height<190)failures.push('canvas');
        if(box('canvas').bottom>box('.luo-stats').top+1)failures.push('readings');
        if(box('.luo-bids').bottom>box('.measure').top+1)failures.push('scores');
        if(document.documentElement.scrollWidth>innerWidth+1)failures.push('page');
        return failures;
      });
      console.log(lang,width,issues);
      await saved(lang+width);
      check.deepEqual(issues,[]);
    }
    await page.setViewportSize({width:1440,height:980});
    await here('.cg-seed').selectOption('11135');
    await settled(()=>document.querySelector('.luo').dataset.seed==='11135');
    await click('.luo-end');await finish();
    check.equal((await get()).success,'false');check.equal((await get()).step,'300');
    await saved(lang+'-timeout');
    await here('.cg-policy').selectOption('tuned');
    const selector=page.locator('.classic .cl-controls select').nth(1);
    await selector.waitFor();
    check.equal(await selector.inputValue(),'tuned');
    await selector.selectOption('luoject');await ready();
    check.equal((await get()).seed,'10999');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await here('.speed select').selectOption('2');
    await click('[data-play=initial]');await finish();
    check.equal((await get()).score,baseline.score);
    await page.emulateMedia({reducedMotion:'reduce'});
  }
  check.deepEqual(errors,[]);
}finally{await lab.close()}
