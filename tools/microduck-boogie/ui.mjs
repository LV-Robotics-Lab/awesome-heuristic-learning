import {browserRun} from './serve.mjs';
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {join,basename} from 'node:path';

const out=process.argv[2];
if(out)mkdirSync(out,{recursive:true});
await browserRun(async(page,base,version)=>{
  const errors=[],widths=[1460,1110,861,821,820,520,375,320];
  const $=s=>page.locator(s),click=s=>$(s).click();
  const root='.bench.microduck-boogie',attr=k=>$(root).getAttribute('data-'+k);
  const ready=(s='')=>$(root+'[data-ready=true]'+s).waitFor();
  const idle=async(tick,op)=>ready('[data-tick="'+tick+'"]'+(op?'[data-op="'+op+'"]':''));
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push('Runtime '+e.message));
  await page.emulateMedia({reducedMotion:'reduce'});
  const loaded=new Set();
  await page.route('https://raw.githubusercontent.com/pollen-robotics/microduck_rl/**',async r=>{
    const file=basename(decodeURIComponent(new URL(r.request().url()).pathname));
    loaded.add(file);
    await r.fulfill({path:join(process.env.DUCK_SRC,file),headers:{'access-control-allow-origin':'*'}});
  });
  const shot=async name=>{
    if(out)await $(root).screenshot({path:join(out,name+'.png')});
  };
  async function fit(width,splash=false){
    await page.setViewportSize({width,height:985});
    await page.waitForTimeout(145);
    const problems=await page.evaluate(splash=>{
      const e=[];
      const elements=splash?[
        ['.db-entry','strong,p,table,.db-load,output,small']
      ]:[
        ['.stage-head','select,.dz-title'],['.editor-head','strong,.program-size,button'],
        ['.db-room','.db-modes,.db-camera,.db-results,.db-time,.db-status'],
        ['.db-read','label'],['.db-track','button'],['.measure','button,output,input'],
        ['.tools','button,.speed,.runstate']
      ];
      for(const [parent,sel] of elements){
        const el=document.querySelector(parent),bounds=el.getBoundingClientRect();
        const boxes=Array.from(el.querySelectorAll(sel),x=>[x.className||x.innerText,x.getBoundingClientRect()]).filter(([,r])=>r.width&&r.height);
        for(const [i,[name,r]] of boxes.entries()){
          if(r.left<bounds.left-1||r.right>bounds.right+1||r.top<bounds.top-1||r.bottom>bounds.bottom+1)
            e.push(parent+' '+name+' outside');
          for(const [m,s] of boxes.slice(0,i)){
            if(Math.min(s.right,r.right)>Math.max(s.left,r.left)+1&&Math.min(s.bottom,r.bottom)>Math.max(s.top,r.top)+1)
              e.push(parent+' '+name+' × '+m);
          }
        }
      }
      if(document.documentElement.scrollWidth>innerWidth+1)e.push('Document overflow');
      return e;
    },splash);
    if(problems.length)errors.push(width+' '+problems.join(' / '));
  }
  async function open(query){
    await page.goto(base+'/?'+query+'#microduck-boogie');
    await $('.db-load:enabled').waitFor();
    assert.equal(await $('.walking-picker').inputValue(),'microduck-boogie');
    assert.equal(await $('.db-seed option').count(),400);
    assert.equal(await $('.db-track button').count(),32);
  }
  async function launch(){
    await click('.db-load');
    try{await ready()}catch(e){
      console.error((await $('.db-entry output').allInnerTexts()).join());throw e;
    }
    assert.equal(loaded.size,39);
    assert.equal(await $('.db-room canvas').count(),1);
  }
  async function jump(tick){
    await $('.rv-seek').evaluate((e,t)=>{e.value=t;e.dispatchEvent(new Event('input',{bubbles:true}))},tick);
    await idle(tick,'fall');
  }
  await open('pause=1');
  for(const width of [1460,821,375,320])await fit(width,true);
  await fit(1460,true);
  await shot('intro');
  await launch();
  await idle(0,'ready');
  assert.equal(await attr('scene'),'scene.xml');
  await click('.step');await idle(1,'sense');
  assert.equal(await $('.db-time').innerText(),'0.000 s');
  await click('.step');await idle(1,'symbol');
  assert.equal(await $('.db-hip').innerText(),'—');
  await click('.rv-prev');await idle(1,'sense');
  await click('.rv-prev');await idle(0,'ready');
  await jump(1);
  await click('.exec-button');
  const visits=$('.exec-list ol button');
  assert.equal(await visits.count(),27);
  await visits.nth(16).click();await idle(1,'step');
  assert.equal(await attr('substep'),'1');
  assert.equal(await $('.db-time').innerText(),'0.005 s');
  await click('.step');await idle(1,'delay');
  assert.equal(await attr('substep'),'1');
  await click('.step');await idle(1,'torque');
  await click('.step');await idle(1,'step');
  assert.equal(await $('.db-time').innerText(),'0.010 s');
  await $('.db-track button').nth(8).click();
  await idle(97,'fall');
  assert.equal(await $('.db-beat').innerText(),'9 / 32');
  const pos=await $('.db-track button[aria-pressed=true]').innerText();
  assert.equal(await $('.db-pose').innerText(),String(pos.charCodeAt(0)%5));
  const ankle=await $('.db-ankle').innerText();
  await shot('dance');
  await fit(375);
  await shot('dance-375');
  await fit(320);
  await shot('dance-320');
  await fit(1460);
  await click('[data-version=raw]');
  assert.equal(await $('.rv-raw pre .pose').count(),10);
  assert.equal(await $('.rv-raw pre .order').count(),1);
  assert.equal((await $('.rv-raw pre code').allTextContents()).join('\n').length,244);
  await shot('raw');
  await $('.rv-rawbar select').selectOption('sim.py');
  assert((await $('.rv-raw pre').innerText()).includes('class Duck'));
  await click('[data-version=trace]');
  await click('[data-event=ankle] .statement');
  assert.equal(await attr('mode'),'guide');
  await click('.rv-guide .rv-hot button:first-of-type');
  assert.equal(await attr('mode'),'raw');
  assert.equal(await $('.rv-rawbar select').inputValue(),'boogie.py');
  await click('[data-version=trace]');
  await click('.db-results');await $('.db-entry').waitFor();
  await click('.db-load');await idle(97,'fall');
  await click('.rv-end');await ready('[data-done=true]');
  const n=await attr('tick');
  const summary=readFileSync(new URL('./browser.csv',import.meta.url),'utf8').trim().split('\n').slice(1).map(x=>x.split(','));
  function expected(seed,mode){
    const row=summary.find(r=>r[0]===seed&&r[1]===mode);
    return row[3]==='1'?1152:Number(row[5])+1;
  }
  assert.equal(+n,expected('200000','normal'));
  await shot('normal');
  await click('.rv-prev');await idle(+n,'step');
  assert.equal(await attr('substep'),'4');
  assert.equal(await attr('done'),'false');
  await click('.toggle');await ready('[data-done=true]');
  assert.equal(await attr('tick'),n);
  assert.equal(await attr('op'),'fall');
  await click('[data-db-mode=hard]');await idle(0,'ready');
  assert.equal(new URL(page.url()).searchParams.get('beatMode'),'hard');
  await click('.rv-end');await ready('[data-done=true]');
  assert.equal(+(await attr('tick')),expected('200000','hard'));
  await click('[data-db-mode=blind]');await idle(0,'ready');
  await jump(97);
  assert.notEqual(ankle,'0.000');
  assert.equal(await $('.db-ankle').innerText(),'0.000');
  assert.equal(await $('.db-hip').innerText(),'0.000');
  await click('.exec-button');assert.equal(await visits.count(),28);
  await click('.exec-button');
  await click('.rv-end');await ready('[data-done=true]');
  assert.equal(+(await attr('tick')),expected('200000','blind'));
  assert.equal(await attr('fell'),'true');
  await shot('blind');
  await click('.db-results');
  assert((await $('.db-entry output').innerText()).includes('Browser test fell at 2.50 s'));
  await shot('paired');
  await click('.db-load');
  await ready('[data-done=true]');
  for(const width of widths){await fit(width);if([821,375].includes(width))await shot('mobile-'+width)}
  await fit(1460);
  await $('.db-seed').selectOption('200001');
  await ready('[data-seed="200001"]');
  assert.equal(await attr('scene'),'scene_backlash.xml');
  await click('.toggle');
  await page.waitForFunction(()=>+document.querySelector('.bench').dataset.tick>=2);
  await click('.toggle');
  const stopped=await attr('tick');
  await page.waitForTimeout(95);
  assert.equal(await attr('tick'),stopped);
  await click('.reset');await idle(0,'ready');
  await $('.speed select').selectOption('0.01');
  await page.evaluate(()=>{
    const b=document.querySelector('.bench');
    const seen=window.slowTrace=[];
    const sample=new MutationObserver(()=>{
      if(+b.dataset.tick===1)seen.push([b.dataset.op,+b.dataset.substep]);
      else if(+b.dataset.tick>1)sample.disconnect();
    });
    sample.observe(b,{attributes:true,attributeFilter:['data-op']});
  });
  await click('.toggle');
  await page.waitForFunction(()=>+document.querySelector('.bench').dataset.tick>=2);
  await click('.toggle');
  const slow=await page.evaluate(()=>window.slowTrace);
  assert.equal(slow.length,28);
  assert.deepEqual(slow.slice(0,5).map(r=>r[0]),['sense','blind','symbol','column','bytes']);
  assert.deepEqual(slow.filter(r=>r[0]==='step').map(r=>r[1]),[1,2,3,4]);
  assert.deepEqual(slow.at(-1),['fall',4]);
  await $('.walking-picker').selectOption('microduck-repair');
  await $('.bench.microduck-repair').waitFor();
  assert(!new URL(page.url()).searchParams.has('beatMode'));
  await open('beatMode=normal&beatSeed=200001&beatAt=14.16&lang=zh');
  await launch();await idle(14,'step');
  assert.equal(await $('.db-time').innerText(),'0.265 s');
  assert.equal(await attr('seed'),'200001');
  await shot('zh');
  for(const width of widths){await fit(width);if(width===375)await shot('zh-375')}
  await page.emulateMedia({reducedMotion:'no-preference'});
  await fit(1460);
  await open('beatSeed=200000');
  // Exercise the user's local-file alternative without a mesh request.
  const inputs=Array.from(loaded,f=>join(process.env.DUCK_SRC,f));
  loaded.clear();
  await $('.db-entry input').setInputFiles(inputs);
  await ready('[data-seed="200000"]');
  await page.waitForFunction(()=>+document.querySelector('.bench').dataset.tick>=4);
  await click('.toggle');
  assert.equal(loaded.size,0);
  assert.equal(await $('.toggle').getAttribute('aria-label'),'Run');
  await click('.db-results');
  await fit(1460,true);
  await page.keyboard.press('Escape');
  assert(await $('.db-entry').isHidden());
  await click('.enlarge');
  await $('.bench.expanded').waitFor();
  await page.keyboard.press('Escape');
  assert(!await $('.bench.expanded').count());
  console.log({version,pausedAt:stopped,slowVisits:slow.length,meshCount:inputs.length,widths,normal:n,errors});
  assert.deepEqual(errors,[]);
});
