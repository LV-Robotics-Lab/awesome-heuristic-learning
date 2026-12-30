// Exercise the real JSPI suspension, comparison trace and review controls.
// Requires Chromium with JSPI and network access to the pinned classifier.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const base=process.argv[2]||'http://127.0.0.1:4214/';
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',
  args:['--renderer-process-limit=1','--num-raster-threads=1']});
try{
  const page=await browser.newPage({viewport:{width:1440,height:980},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  // Listen on the real channel without playing back messages or altering code.
  await page.addInitScript(()=>{
    window.results=[];window.stops=[];
    window.Worker=class extends Worker{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data:d})=>{
          if(d.type==='answer')results.push(d.history);
          if(d.type==='result')results.push(d.trace);
          if((d.type==='line'||d.type==='event')&&d.paused)stops.push(d.event);
        });
      }
    };
  });
  const q=s=>page.locator(s);
  const step=q('.bench .step'),toggle=q('.bench .toggle'),bar=q('.exec-bar');
  const inspect=async()=>page.evaluate(()=>{
    const btn=document.querySelector('.exec-button');
    if(btn.getAttribute('aria-expanded')==='false')btn.click();
    const list=[...document.querySelectorAll('.exec-list li button')].map(b=>
      [Number(b.children[0].textContent.slice(1)),b.children[1].textContent]);
    btn.click();
    return list;
  });
  const checkLine=async (line,i)=>{
    assert.equal(+await q('.listing .on .statement b').innerText(),line);
    assert.equal(await q('.listing .on').getAttribute('data-trace-state'),'now');
    assert.equal(+await bar.getAttribute('data-operations'),i+1);
  };
  for(const py of [true,false]){
    const name=py?'pybot':'hlimage',slider=py?'.py-rewind':'.hi-review';
    const scrub=async i=>q(slider+' input').evaluate((el,i)=>{
      el.value=i;el.dispatchEvent(new Event('input'));
    },i);
    await page.goto('about:blank');
    await page.goto(new URL('#'+name,base).href,{waitUntil:'domcontentloaded'});
    for(let i=0;i<4;i++){
      await step.click({timeout:90000});
      await page.waitForFunction(n=>stops.length>=n&&
        document.querySelector('.bench .step:enabled'),i+1,{timeout:250000});
      const stop=await page.evaluate(()=>stops.at(-1));
      await checkLine(stop[0],i);
      const path=(await inspect()).at(-1)[1];
      assert.equal(path,py?'turn':stop[3]&&stop[3]!=='predict'?'predict › '+stop[3]:'predict');
      if(i===1||i===3){
        const peek=py?100:185,viewer=py?'.py-readout':'.hi-readout';
        const live=()=>page.evaluate(viewer=>[
          ...[viewer+' b',viewer+' output','.exec-path'].map(s=>document.querySelector(s).textContent)
        ],viewer);
        const before=await live();
        await q('.listing .statement b').filter({hasText:new RegExp('^'+peek+'$')}).click();
        assert.deepEqual(await live(),before);
        assert.ok((await q(viewer+' p').textContent()).startsWith('L'+peek+' · '));
        await checkLine(stop[0],i);
        if(py)assert.equal(await q('.py-pinned').count(),1);
      }else if(py)assert.equal(await q('.py-pinned').count(),0);
      await page.waitForTimeout(125);
      assert.equal(await page.evaluate(()=>stops.length),i+1);
      assert.equal(await bar.getAttribute('data-complete'),'false');
    }
    await toggle.click();
    if(py)assert.equal(await q('.py-pinned').count(),0);
    await q(slider+':not([hidden])').waitFor({timeout:300000});
    const results=await page.evaluate(()=>window.results);
    assert.equal(results.length,py?1:2);
    for(const [photo,list] of results.entries()){
      if(!py)await q('.hi-pictures button').nth(photo).click();
      const rows=await inspect();
      assert.deepEqual(rows.map(x=>x[0]),list.map(e=>e[0]));
      const at=list.findIndex(e=>py?e[0]===93:e[4].some(p=>p.includes('_score_all_classes_flat')));
      assert.ok(at>=0);
      assert.equal(await bar.getAttribute('data-complete'),'true');
      assert.ok(rows[at][1].includes(list[at].at(-1)[0]));
      await q('.exec-button').click();
      await q('.exec-list li button').nth(at).click();
      await checkLine(list[at][0],at);
      assert.equal(await bar.getAttribute('data-complete'),'false');
      assert.equal((await inspect()).at(-1)[1],py?'turn':'predict');
      await step.click();
      await checkLine(list[at+1][0],at+1);
      assert.deepEqual((await inspect()).at(-2),rows[at]);
      if(py){
        let called=0;
        for(const [n,,count,,seen,calls] of list){
          assert.equal(seen,called);
          if(n===93){assert.equal(calls.filter(p=>p.split(' › ').length===2).length,1);called++}
        }
        assert.equal(called,97);
        assert.ok(!await q('.py-bot').isVisible());
        const end=list.findIndex(e=>e[0]===100);
        for(const i of [at,at+1,end,end+1]){
          await scrub(i);
          assert.equal(+await q('.version b').innerText(),list[i][2]);
          assert.equal((await inspect()).at(-1)[1],'turn');
        }
        assert.equal(list[end][1],'_choose');
        await scrub(list.length-1);
        assert.ok(await q('.py-bot').isVisible());
      }else{
        const paths=rows.map(e=>e[1]).join('\n');
        assert.match(paths,/predict › \w+\.build/);
        assert.match(paths,/_score_all_classes_flat › _collect_leaves/);
        const stages=['_local_verify','_rank3_verify','_rank4_verify','_rank5_verify',
          '_final_verify','_final_verify_wave2','_final_verify_wave3','_final_verify_wave4'];
        for(const [index,name] of stages.entries())assert.ok(list.find(e=>e[0]===186+index)[4].includes('predict › '+name));
        for(const [i,e] of list.entries())if(e[2]){
          await scrub(i-1);
          const branch=q('.hi-branch').filter({has:q('b').filter({hasText:String(e[0])})});
          assert.equal(await branch.count(),1);
          assert.ok(!await branch.isVisible());
          await q('[data-view="rule"]').click();
          assert.equal(await q('.hi-rule .hi-proof').count(),0);
          await scrub(i);await checkLine(e[0],i);
          assert.ok(await branch.isVisible());
          assert.match(await q('.hi-pictures [aria-pressed="true"] .hi-verdict').innerText(),/Before line/);
          await q('[data-view="rule"]').click();
          assert.match(await q('.hi-rule h3').last().innerText(),/→ …/);
          await scrub(i+1);
          await q('[data-view="rule"]').click();
          assert.doesNotMatch(await q('.hi-rule h3').last().innerText(),/→ …/);
          await scrub(list.length-1);
        }
      }
      console.log(name,photo,list.length,'line events,',py?97+' dispatches':list.filter(e=>e[2]).length+' swaps');
    }
    await q('.bench .reset').click();
    await q(slider+'[hidden]').waitFor({state:'attached'});
    assert.equal(+await bar.getAttribute('data-operations'),0);
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
