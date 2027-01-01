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
  const bench=$('.rc-inhand');
  async function open(zh=false){
    await page.goto(base+'/?ballPolicy=card'+(zh?'&lang=zh&pause=1':'')+'#ball');
    try{await $('.rc-inhand[data-ready=true]').waitFor()}catch(e){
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
      for(const [block,children] of [['.stage-head','label,button'],['.ci-read','label'],
          ['.ci-world','.ci-pick,.ci-auto,.ci-home,.ci-time,.ci-push'],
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
  await page.waitForFunction(()=>+document.querySelector('.rc-inhand').dataset.tick>=13);
  await click('.toggle');
  assert.equal(await $('.ci-pick option').count(),12);
  assert.equal(await $('[data-hand=card]').getAttribute('aria-pressed'),'true');
  await scrub(706);assert.equal(await tick(),706);
  await shot('inhand-706');
  await click('.reset');
  assert.equal(await op(),'sense');assert.equal(await tick(),0);
  const trace=[];
  while(trace.length<80){
    trace.push([await op(),await tick()]);
    if(trace.at(-1)[0]==='advance')break;
    await click('.step');
  }
  for(const state of ['sense','span','nearest','width','wrist','solve','grip','curl','return','init','forward','issue','advance'])
    assert(trace.some(([op])=>op===state),state);
  assert.equal(await tick(),1);
  await click('.exec-button');
  const calls=$('.exec-list ol button');
  assert(await calls.count()>=20);
  await calls.nth(0).click();
  assert.equal(await op(),'sense');
  await click('[data-version="guide"]');
  assert((await $('.rv-guide').innerText()).includes('spin'));
  await click('[data-version="raw"]');
  assert.equal(await $('.rv-raw pre code').count(),20);
  await $('.rv-rawbar select').selectOption('motion');
  assert((await $('.rv-raw pre').textContent()).includes('_world_step'));
  await click('[data-version="trace"]');
  await scrub(1200);
  await click('.ci-push');
  await scrub(1270);
  assert.equal(await bench.getAttribute('data-pushed'),'70');
  await click('.exec-button');
  await calls.nth(0).click();
  assert.equal(await op(),'pulse');
  await shot('inhand-pulse');
  await scrub(1341);
  assert.equal(await bench.getAttribute('data-pushed'),'0');
  const first=await $('.ci-omega').innerText();
  await scrub(700);await scrub(1341);
  assert.equal(await $('.ci-omega').innerText(),first);
  await click('.ci-next');
  assert.equal(url().get('cardItem'),'halo');
  await scrub(955);
  await shot('inhand-halo');
  for(const w of [1460,1220,1160,1110,1070,990,861,821,820,526,420,390,375,360,320]){
    await fit(w);
    if([1110,861,390,320].includes(w))await shot('inhand-'+w);
  }
  await fit(1460);
  for(let i=2;i<12;i++){
    await $('.ci-pick select').selectOption(String(i));
    await scrub(1200);
    assert.equal(await tick(),1200);
    assert.equal(await bench.getAttribute('data-item'),url().get('cardItem'));
    await shot('inhand-item'+i,'.ci-world');
  }
  await click('.rv-end');
  assert.equal(await tick(),3116);
  assert.equal(await bench.getAttribute('data-done'),'true');
  await click('.ci-next');
  assert.equal(url().get('cardItem'),'prism');
  await scrub(706);
  const canvas=$('.ci-world canvas');
  const poke=(x,y)=>canvas.click({position:{x,y}});
  await poke(317,132); // Upper bar of the Tetra.
  assert.equal(url().get('cardItem'),'halo');
  await scrub(955);
  await poke(307,330); // Center of the palm.
  await $('.rc-inhand:not([data-pushed="0"])').waitFor();
  assert.equal(await $('.ci-auto').getAttribute('aria-pressed'),'false');
  await scrub(3105);
  await click('.ci-auto');
  await page.waitForFunction(()=>document.querySelector('.ci-pick select').value==='2');
  assert.equal(url().get('cardItem'),null);
  await click('.ci-auto');
  await scrub(455);
  await click('.enlarge');await $('.bench.expanded').waitFor();
  await click('.enlarge');
  await click('[data-hand=ball]');
  await $('[data-hand=ball][aria-pressed=true]').waitFor();
  assert.equal(url().get('ballPolicy'),null);
  await click('[data-hand=card]');
  await $('.rc-inhand[data-ready=true]').waitFor();
  assert.equal(url().get('ballPolicy'),'card');
  await click('[data-hand=pinky]');
  await $('[data-hand=pinky][aria-pressed=true]').waitFor();
  assert.equal(new URL(page.url()).hash,'#wuji');
  assert.equal(url().get('ballPolicy'),null);
  await click('[data-hand=card]');
  await $('.rc-inhand[data-ready=true]').waitFor();
  await open(true);
  await scrub(590);
  for(const w of [1460,1110,861,390,320])await fit(w);
  await shot('inhand-zh320');
  await fit(1460);
  await click('.rv-end');
  assert.equal(await tick(),3116);
  console.log(chrome,'paired UI checks',JSON.stringify(errors));
  assert.deepEqual(errors,[]);
});
