// Run the integrated page at a desktop and a narrow viewport, then inspect
// responsive controls down to 320 CSS pixels. No connection to a user browser.
import {strict as assert} from 'node:assert';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {launch} from './serve.mjs';
const [file,shots='',only='both']=process.argv.slice(2);
if(!file)throw Error('node screen.mjs /path/to/365b.py [screenshots] [en|zh|both]');
if(shots)mkdirSync(shots,{recursive:true});
await launch(file,async(page,origin,chrome)=>{
  const results=[];
  for(const [lang,width,height] of [['en',1440,1000],['zh',390,875]]){
    if(only!=='both'&&only!==lang)continue;
    const bench=page.locator('.bench:has(.ws-method)'),stage=bench.locator('.stage');
    const click=s=>bench.locator(s).first().click();
    const attr=n=>stage.getAttribute('data-ws-'+n);
    const wait=async s=>{
      const node=await page.waitForSelector(s+',.viewport .failure',{timeout:60000});
      if((await node.getAttribute('class'))?.includes('failure'))throw Error(await node.textContent());
    };
    const pause=async()=>{
      if(await bench.evaluate(el=>el.classList.contains('playing')))await click('.toggle');
      await page.waitForTimeout(110);
    };
    const shot=async name=>{if(shots)await bench.screenshot({path:join(shots,lang+'-'+name+'.png')})};
    const ready=async (seed,which='ws')=>{
      await wait('.stage[data-ws-seed="'+seed+'"]:has([data-ws="'+which+'"][aria-pressed=true])');
      await pause();
      const u=new URL(page.url());
      assert.equal(u.searchParams.get('seed'),String(seed));
      assert.equal(u.searchParams.get('grip'),which==='ws'?'whole':'whole-base');
      assert.equal(u.hash,'#pen');
    };
    const jump=async()=>{
      await click('.ws-jump');
      await wait('.stage[data-ws-steps="11000"][data-ws-op="measure"]');
      assert.equal(await bench.locator('.elapsed').innerText(),'55.000 s');
    };
    const finish=async()=>{
      await click('.pool-finish');
      await wait('.stage[data-ws-steps="12000"][data-ws-mode="done"]');
      assert.equal(await bench.locator('.elapsed').innerText(),'60.000 s');
    };
    const layout=async()=>{
      const report=await bench.evaluate(el=>{
        const collisions=[];
        for(const group of ['.stage-head strong,.seed,.ws-method,.elapsed',
            '.pen-grip,.ws-jump,.home,.ws-pulse,.pool-finish,.elapsed',
            '.measure span,.ws-pulse','.toggle,.step,.reset,.speed,.enlarge','.program-size,.version,.exec-button']){
          const nodes=[...el.querySelectorAll(group)].map(x=>[x,x.getBoundingClientRect()]).filter(([,r])=>r.width&&r.height);
          for(let i=0;i<nodes.length;i++)for(let j=0;j<i;j++){
            const [a,r]=nodes[i],[b,s]=nodes[j];
            if(Math.min(r.right,s.right)-Math.max(r.left,s.left)>1&&Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top)>1)
              collisions.push([a.className,b.className]);
          }
        }
        const box=el.getBoundingClientRect();
        for(const node of el.querySelectorAll('.version,.version button,.exec-button,.watch,.editor-head,.exec-view,.stage-head .seed,.ws-method,.elapsed,.measure b,.ws-pulse,.ws-jump,.pen-grip')){
          const r=node.getBoundingClientRect();
          if(r.width&&(r.left<box.left-1||r.right>box.right+1))collisions.push(['clipped',node.className]);
        }
        return {width:innerWidth,collisions,overflow:document.documentElement.scrollWidth-innerWidth};
      });
      assert.deepEqual(report.collisions,[],JSON.stringify(report));
      assert.ok(report.overflow<2,JSON.stringify(report));
    };
    try{
      await page.setViewportSize({width,height});
      await page.goto(origin+'/?lang='+lang+'&grip=whole&seed=11937687497#pen');
      await ready(11937687497);await layout();
      assert.equal(await attr('op'),'ready');
      const seeds=await bench.locator('.ws-seed option').evaluateAll(a=>a.map(x=>Number(x.value)));
      assert.deepEqual([...seeds].sort((a,b)=>a-b),Array.from({length:1024},(_,i)=>11937686784+i));
      await shot('ready');
      await click('.step');await wait('.stage[data-ws-op="eye"]');
      await click('[data-version="raw"]');
      for(const line of [0,365,366,367]){
        await click('.step');await wait('.stage[data-ws-op="'+line+'"]');
        if(line)assert.equal(await bench.locator('.ws-hot').getAttribute('data-ln'),String(line));
      }
      assert.match(await bench.locator('.ws-hot').textContent(),/np.arctan2/);
      assert.equal(await bench.locator('.ws-raw').evaluate(x=>new TextEncoder().encode(x.textContent).byteLength),30019);
      await shot('source');
      await click('[data-version="trace"]');
      await click('.exec-button');
      assert.match(await bench.locator('.exec-list').innerText(),/np.arctan2/);
      await shot('calls');await layout();await click('.exec-button');
      await click('.reset');await wait('.stage[data-ws-op="ready"]');
      await bench.locator('.speed select').selectOption('1');
      await click('.toggle');
      await page.waitForFunction(()=>Number(document.querySelector('.stage')?.dataset.wsSteps)>90);
      await pause();
      const step=await attr('steps');await page.waitForTimeout(120);assert.equal(await attr('steps'),step);
      assert.equal(await attr('group'),'30');
      await shot('spin');await layout();
      await click('[data-version="raw"]');
      assert.equal(await bench.locator('.ws-hot').count(),0);
      assert.equal(await bench.locator('.ws-data').count(),1);
      await shot('row');
      await jump();await shot('55s');
      await click('.step');await wait('.stage[data-ws-op="index"]');
      await click('.step');await wait('.stage[data-ws-op="write"]');
      await click('.step');await wait('.stage[data-ws-op="advance"]');
      assert.equal(await attr('steps'),'11001');
      await click('.step');await wait('.stage[data-ws-op="measure"]');
      assert.equal(await attr('steps'),'11001');
      await finish();await shot('end');await layout();
      const final=[await attr('verdict'),await attr('audit')];
      assert.deepEqual(final,['true','true']);
      await wait('.ws-pair.ws-diff [data-cpu="ws"]');
      assert.match(await page.locator('.ws-pair [data-cpu="ws"]').textContent(),/11\.525.*11.*0\.601.*×/s);
      assert.match(await page.locator('.ws-pair [data-live="ws"]').textContent(),/12\.031.*12.*1\.117.*✓/s);
      await click('[data-version="guide"]');await wait('.ws-crossing');
      await layout();await shot('gate');
      const caps=bench.locator('.ws-caps');
      assert.equal(await caps.locator('svg').count(),5);
      const tipBox=await caps.locator('svg').first().boundingBox();
      assert.ok(tipBox.width>42&&tipBox.height>42,JSON.stringify(tipBox));
      assert.equal(await bench.locator('path[d="undefined"]').count(),0);
      const last=await bench.locator('.ws-crossing option').count()-1;
      assert.ok(last>=9);
      await bench.locator('.ws-crossing select').selectOption(String(last));
      await caps.evaluate(el=>el.scrollIntoView({block:'center'}));
      await shot('caps');
      await click('.ws-buckets button:nth-child(1)');
      assert.match(await bench.locator('.ws-window').textContent(),/0–5 s/);
      await click('.ws-buckets button:nth-child(12)');
      assert.match(await bench.locator('.ws-window').textContent(),/55–60 s/);
      assert.equal(await bench.locator('.ws-coeff td').count(),180);
      assert.match(await bench.locator('.ws-choice').textContent(),/LONG_EDGE/);
      await click('.ws-sections button:nth-child(2)');
      await bench.locator('.ws-dot').scrollIntoViewIfNeeded();await shot('features');
      await click('.ws-sections button:nth-child(3)');
      await click('.ws-joints button:nth-child(22)');await shot('joints');
      assert.match(await bench.locator('.ws-joint').textContent(),/q\[21\]/);
      await click('details:has(.ws-grid) summary');
      const table=bench.locator('.ws-table');
      await table.selectOption('HALF_TURN');
      assert.equal(await bench.locator('.ws-grid tbody tr').count(),38);
      assert.equal(await bench.locator('.ws-grid tbody tr.selected').count(),1);
      await shot('table');await table.selectOption('TRANSFER');
      assert.equal(await bench.locator('.ws-grid tbody tr').count(),4);
      await click('.ws-sections button:nth-child(4)');
      assert.match(await bench.locator('.ws-refs').textContent(),/b1965ecdcb91fd65/);
      await click('[data-version="trace"]');
      const checked=lang==='en'?[1280,1024,840,768,430,390,360,320]:[430,360,320];
      for(const w of checked){
        await page.setViewportSize({width:w,height});await page.waitForTimeout(130);
        await layout();
      }
      await page.setViewportSize({width,height});
      await click('[data-ws="base"]');await ready(11937687497,'base');
      await click('.reset');await wait('.stage[data-ws-op="ready"]');
      await click('.step');await wait('.stage[data-ws-op="eye"]');
      await click('.step');await wait('.stage[data-ws-op="1"]');
      await click('.exec-button');
      assert.match(await bench.locator('.exec-list').textContent(),/play › int.*play › ord ×22/);
      await click('.exec-button');
      await click('[data-version="raw"]');
      await click('.step');await wait('.stage[data-ws-op="index"]');
      await click('.step');await wait('.stage[data-ws-op="write"]');
      const packed=await bench.locator('.ws-raw .ws-data').evaluateAll(a=>a.map(x=>x.dataset.slot));
      assert.equal(packed.length,22);assert.equal(new Set(packed).size,1);
      await shot('packed');
      await click('[data-version="trace"]');
      await finish();await shot('reference');
      await wait('.ws-pair [data-cpu="base"]');
      assert.equal(await page.locator('.ws-pair [data-live]').count(),2);
      assert.equal(await page.locator('.ws-pair [data-cpu]').count(),2);
      if(shots)await page.locator('.lab-note').first().screenshot({path:join(shots,lang+'-compare.png')});
      const reference=[await attr('verdict'),await attr('audit')];
      assert.deepEqual(reference,['true','true']);
      await click('[data-version="guide"]');await wait('.ws-joints button');
      assert.equal(await bench.locator('.ws-grid tbody tr').count(),8);
      await click('[data-version="raw"]');
      assert.equal(await bench.locator('.ws-raw').evaluate(x=>new TextEncoder().encode(x.textContent).byteLength),365);
      await click('[data-version="trace"]');
      await click('[data-ws="ws"]');await ready(11937687497);
      const seed=lang==='en'?11937686802:11937686791;
      await bench.locator('.ws-seed select').selectOption(String(seed));await ready(seed);
      await finish();await layout();await shot('switch');
      if(lang==='en')assert.deepEqual([await attr('verdict'),await attr('audit')],['false','']);
      else assert.equal(await attr('adjust'),'RECENTER');
      await bench.locator('.pen-grip select').selectOption('standard');
      await wait('.stage-head .measured:not(:disabled)');
      assert.equal(await page.locator('.pen-grip select').inputValue(),'standard');
      await page.locator('.pen-grip select').selectOption('whole');
      await ready(11937687497);
      results.push({lang,width,checked,final,reference,seed});
    }catch(err){
      if(shots)await page.screenshot({path:join(shots,lang+'-failure.png')});
      throw err;
    }
  }
  console.log(JSON.stringify({chrome,results},null,2));
});
