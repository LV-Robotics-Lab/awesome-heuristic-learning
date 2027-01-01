import {browserRun} from './serve.mjs';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';

const capture=process.argv[2];
if(capture)mkdirSync(capture,{recursive:true});
await browserRun(async(page,base,chrome)=>{
  const errors=[];
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>errors.push(e.message));
  const $=s=>page.locator(s);
  const click=s=>$(s).click();
  const bench=$('.rc-rocket');
  async function open(zh=false){
    await page.goto(base+'/?control=chairs&seed=74'+(zh?'&lang=zh&pause=1':'')+'#envpool');
    try{await $('.rc-rocket[data-ready=true]').waitFor()}catch(e){
      console.error((await $('.lab').allInnerTexts()).join().slice(0,500));
      console.error((await $('.rv-wait').allInnerTexts()).join().slice(0,500));throw e
    }
  }
  async function shot(name,selector='.bench'){
    if(capture)await $(selector).screenshot({path:join(capture,name+'.png')});
  }
  async function fit(width){
    await page.setViewportSize({width,height:980});
    await page.waitForTimeout(120);
    const problems=await page.evaluate(()=>{
      const errors=[];
      for(const [block,children] of [['.stage-head','label,button'],['.chair-readout','label'],
          ['.chair-arena','.chair-next,.chair-result,.chair-top,.chair-home,.chair-time'],
          ['.measure','button,input,output'],['.editor-head','strong,button,.program-size']]){
        const el=document.querySelector(block),inside=el.getBoundingClientRect();
        const boxes=Array.from(el.querySelectorAll(children),e=>[e.className||e.innerText,e.getBoundingClientRect()]).filter(([,v])=>v.width&&v.height);
        for(const [i,[name,v]] of boxes.entries()){
          if(v.left<inside.left-1||v.right>inside.right+1||v.top<inside.top-1||v.bottom>inside.bottom+1)
            errors.push(block+' '+name+' out of bounds');
          for(const [other,w] of boxes.slice(0,i)){
            if(Math.min(v.right,w.right)>Math.max(v.left,w.left)+1&&Math.min(v.bottom,w.bottom)>Math.max(v.top,w.top)+1)
              errors.push(block+' '+name+' overlaps '+other);
          }
        }
      }
      if(document.documentElement.scrollWidth>innerWidth+1)errors.push('Page scroll');
      return errors;
    });
    if(problems.length)errors.push(width+' '+problems.join(' | '));
  }
  const scrub=t=>$('.rv-seek').evaluate((s,t)=>{s.value=t;s.dispatchEvent(new Event('input'))},t);
  const tick=async()=>+(await bench.getAttribute('data-tick'));
  const op=async()=>bench.getAttribute('data-op');
  const url=()=>new URL(page.url()).searchParams;
  await open();
  await page.waitForFunction(()=>+document.querySelector('.rc-rocket').dataset.tick>=13);
  await click('.toggle');
  assert.equal(await $('.pool-scene select').inputValue(),'chairs');
  assert.equal(await $('.chair-pick option').count(),12);
  await scrub(43);assert.equal(await tick(),43);
  await shot('rocket-43');
  await click('.reset');
  assert.equal(await op(),'sense');
  assert.equal(await tick(),0);
  const trace=[];
  for(let i=0;i<30;i++){
    trace.push([await op(),await tick()]);
    await click('.step');
  }
  console.log('steps',JSON.stringify(trace));
  for(const name of ['sense','rank','approach','avoid','throttle','torque','write','advance','settle','judge'])
    assert(trace.some(([op])=>op===name),name);
  await click('.exec-button');
  const calls=$('.exec-list ol button');
  assert(await calls.count()>=2);
  await calls.nth(0).click();
  assert.equal(await op(),'sense');
  await click('[data-version="guide"]');
  assert((await $('.rv-guide').innerText()).includes('thrust'));
  await click('[data-version="raw"]');
  assert.equal(await $('.rv-raw pre code').count(),10);
  await $('.rv-rawbar select').selectOption('py');
  assert((await $('.rv-raw pre').textContent()).includes('def step'));
  await click('[data-version="trace"]');
  await click('.chair-next');
  assert(await tick()>0);
  await shot('rocket-land');
  console.log('first landing',await tick(),await $('.chair-result').innerText(),await op());
  await $('.chair-pick').selectOption('8');
  assert.equal(await bench.getAttribute('data-index'),'8');
  await click('.chair-top');await shot('rocket-top');await click('.chair-home');
  for(const w of [1460,1110,990,861,821,820,526,420,390,375,360,320]){
    await fit(w);
    if([861,390,320].includes(w))await shot('rocket-'+w);
  }
  await fit(1460);
  await click('.rv-end');
  const endTick=await tick();
  const endText=await $('.chair-result').innerText();
  assert.equal(await bench.getAttribute('data-done'),'true');
  console.log('finish',endTick,endText);
  await shot('rocket-end');
  await scrub(61);
  assert.equal(await tick(),61);
  await click('.rv-end');
  assert.equal(await tick(),endTick);
  assert.equal(await $('.chair-result').innerText(),endText);
  await click('.chair-edit');
  await $('.chair-n').selectOption('4');await $('.chair-m').selectOption('16');
  await $('.chair-pattern').selectOption('split');
  await click('.chair-apply');
  assert.equal(await $('.chair-pick option').count(),4);
  assert.equal(url().get('chairCfg'),'4-16-split');
  await click('.chair-new');
  assert.equal(url().get('seed'),'75');
  await click('.rv-end');
  await $('.pool-scene select').selectOption('double');
  await $('.pool-scene select').waitFor();
  assert.equal(url().get('control'),null);
  assert.equal(url().get('chairCfg'),null);
  await $('.pool-scene select').selectOption('chairs');
  await $('.rc-rocket[data-ready=true]').waitFor();
  assert.equal(await $('.chair-pick option').count(),12);
  await click('.enlarge');await $('.bench.expanded').waitFor();
  await click('.enlarge');
  await open(true);
  for(const w of [1460,861,390,320])await fit(w);
  await shot('rocket-zh320');
  await fit(1460);
  await click('.rv-end');
  assert.equal(await tick(),endTick);
  for(const [seed,stop] of [[330,85],[504,72]]){
    await page.goto(base+'/?control=chairs&seed='+seed+'&chairCfg=16-15-#envpool');
    await $('.rc-rocket[data-ready=true]').waitFor();
    await click('.rv-end');
    assert.equal(await bench.getAttribute('data-phase'),'failed');
    assert.equal(await tick(),stop);
    if(seed===330)await shot('rocket-failure');
  }
  console.log(chrome,'paired UI checks',JSON.stringify(errors));
  assert.deepEqual(errors,[]);
});
