// Run a new test page with real model rendering. No user browser or accounts.
import {strict as assert} from 'node:assert';
import {mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {launch} from './serve.mjs';
const [folder,shots='',only='both']=process.argv.slice(2);
const boundary=JSON.parse(readFileSync(new URL('./frontier.json',import.meta.url),'utf-8')).seed;
if(!folder)throw Error('node screen.mjs unitree [shots] [en|zh|both]');
if(shots)mkdirSync(shots,{recursive:true});
await launch(folder,async(page,origin,chrome)=>{
  const results=[];
  const expected={seven:'seven.py','seven-base':'dynamics.py','seven-early':'seven.py','seven-third':'seven.py',
    'seven-hour':'hour_compare.py','seven-hour-base':'hour_compare.py',
    noesis:'examples/dex_pen_spin.noe','noesis-wide':'examples/dex_pen_spin_thick.noe',
    'noesis-base':'unitree/365b.py','noesis-wide-base':'unitree/365b-thick.py'};
  page.setDefaultTimeout(12000);
  for(const [lang,width,height] of [['en',1440,1000],['zh',390,875]]){
    if(only!=='both'&&only!==lang)continue;
    const bench=page.locator('.bench:has(.pp-method)'),stage=bench.locator('.stage');
    const click=s=>{if(process.env.PW_DEBUG)console.error('click',s);return bench.locator(s).first().click()};
    const attr=n=>stage.getAttribute('data-pp-'+n);
    const wait=async s=>{
      if(process.env.PW_DEBUG)console.error('wait',s);
      const node=await page.waitForSelector(s+',.viewport .failure',{timeout:s.includes('-seed')?30000:12000});
      if((await node.getAttribute('class'))?.includes('failure'))throw Error(await node.textContent());
    };
    const pause=async()=>{
      if(await bench.evaluate(el=>el.classList.contains('playing')))await click('.toggle');
      await page.waitForTimeout(115);
    };
    const shot=async name=>{if(shots)await bench.screenshot({path:join(shots,lang+'-'+name+'.png')})};
    const ready=async (seed,grip)=>{
      await wait('.stage[data-pp-seed="'+seed+'"][data-pp-grip="'+grip+'"]');
      await pause();
      const u=new URL(page.url());
      assert.equal(u.searchParams.get('seed'),String(seed));
      assert.equal(u.searchParams.get('grip'),grip);
      assert.equal(u.hash,'#pen');
      assert.equal(await bench.locator('.pp-seed select').inputValue(),String(seed));
      const url=await page.locator('.original-link').getAttribute('href');
      const pin=grip.startsWith('seven')?'191941b9ecc132bc718a45fd7312597b56931762':
        grip.endsWith('-base')?'e474aa969ba603e232554e2f2ac97b1f5824fb5d':'691b2eed4d5553798826ca21edefc5e112f3462a';
      assert.equal(new URL(url).host,'github.com');
      assert.ok(url.endsWith('/'+pin+'/'+expected[grip]),url);
    };
    const proof=async name=>{
      await page.locator('.check-toggle').click();await wait('#run-checks:not([hidden])');
      assert.equal(await page.locator('#run-checks').getAttribute('data-result'),'pen/paired/'+name+'.csv');
      await page.locator('.check-toggle').click();
    };
    const details=async (id,author)=>{
      await page.locator('.lab-note .notes').click();
      await wait('dialog[open] #dialog-title');
      assert.ok(new URL(page.url()).hash.endsWith(id));
      assert.match(await page.locator('dialog[open] .byline').innerText(),author);
      await page.locator('dialog[open] #close').click();
      await page.waitForFunction(()=>location.hash==='#pen');
    };
    const jump=async tick=>{
      await click('.pp-jump');
      await wait('.stage[data-pp-tick="'+tick+'"][data-pp-op="write"]:has(.pp-jump:enabled)');
      assert.equal(await attr('steps'),String(tick*4));
      assert.equal(await bench.locator('.elapsed').innerText(),(tick/50).toFixed(3)+' s');
    };
    const finish=async()=>{
      await click('.pool-finish');
      await wait('.stage[data-pp-steps="12000"][data-pp-verdict="true"],.stage[data-pp-steps="12000"][data-pp-verdict="false"]');
      await wait('.pp-pair:not([hidden])');
      // Wait for the referenced row of this run, even when a prior comparison
      // is already visible for the same release.
      await page.waitForSelector('.pp-pair tbody tr[data-selected] td:last-child[data-pass]');
      assert.equal(await bench.locator('.elapsed').innerText(),'60.000 s');
    };
    const step=async op=>{
      await click('.step');await wait('.stage[data-pp-op="'+op+'"]');
    };
    const layout=async()=>{
      const test=await bench.evaluate(el=>{
        const collisions=[];
        for(const group of ['.stage-head strong,.pp-seed,.pp-method,.elapsed',
          '.pen-grip,.pp-jump,.home,.pp-pulse,.pool-finish,.elapsed','.measure span,.pp-pulse',
          '.toggle,.step,.reset,.speed,.enlarge','.program-size,.version,.exec-button',
          '.pp-guide .ws-sections button','.pp-reader select,.pp-reader button,.pp-reader a']){
          const nodes=[...el.querySelectorAll(group)].map(x=>[x,x.getBoundingClientRect()]).filter(([,r])=>r.width&&r.height);
          for(let i=0;i<nodes.length;i++)for(let j=0;j<i;j++){
            const [a,r]=nodes[i],[b,s]=nodes[j];
            if(Math.min(r.right,s.right)-Math.max(r.left,s.left)>1&&Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top)>1)
              collisions.push([a.className,b.className]);
          }
        }
        const box=el.getBoundingClientRect();
        for(const node of el.querySelectorAll('.version,.version button,.exec-button,.watch,.editor-head,.exec-view,.stage-head .seed,.pp-method,.elapsed,.measure b,.pp-pulse,.pp-jump,.pen-grip,.pp-scrub,.pp-joint,.ws-sections')){
          const r=node.getBoundingClientRect();
          if(r.width&&(r.left<box.left-1||r.right>box.right+1))collisions.push(['clipped',node.className]);
        }
        return {width:innerWidth,collisions,overflow:document.documentElement.scrollWidth-innerWidth};
      });
      assert.deepEqual(test.collisions,[],JSON.stringify(test));
      assert.ok(test.overflow<=1,JSON.stringify(test));
    };
    const widths=async name=>{
      const all=[320,360,390,430,520,690,785,820,1024,1150,1280,1430];
      for(const w of all){
        await page.setViewportSize({width:w,height});
        await page.waitForTimeout(60);await layout();
        if(w===320||w===1024)await shot(name+w);
      }
      await page.setViewportSize({width,height});
      return all;
    };
    try{
      await page.setViewportSize({width,height});
      await page.goto(origin+'/?lang='+lang+'&grip=seven&seed=1034312#pen');
      await ready(1034312,'seven');await layout();
      await details('pen-phase',/Conan/);await proof('seven');
      const seedList=()=>bench.locator('.pp-seed option').evaluateAll(a=>a.map(x=>Number(x.value)));
      assert.equal(new Set(await seedList()).size,128);
      assert.equal((await seedList()).length,128);
      await shot('release');
      await click('.reset');await wait('.stage[data-pp-op="ready"]');
      await step('eye');await click('[data-version="raw"]');await step('library');
      assert.match(await bench.locator('.pp-file').innerText(),/phase48/);
      await step('play');assert.match(await bench.locator('.pp-file').innerText(),/365b/);
      const sourceBytes=()=>bench.locator('.pp-raw').evaluate(x=>new TextEncoder().encode(x.textContent).byteLength);
      assert.equal(await sourceBytes(),365);
      for(const k of ['offset','key','18','19','20','21','22'])await step(k);
      assert.equal(await bench.locator('.ws-hot').getAttribute('data-ln'),'22');
      await shot('edited');
      await click('[data-version="trace"]');await click('.exec-button');
      assert.match(await bench.locator('.exec-list').innerText(),/np.roll/);
      await shot('calls');await click('.exec-button');
      await jump(505);
      assert.equal(await attr('pose'),'6');
      await click('[data-version="raw"]');assert.equal(await bench.locator('.ws-data').count(),22);
      await shot('hold-seven');
      await step('advance');
      assert.equal(await attr('steps'),'2021');assert.equal(await attr('measured'),'2020');
      await step('measure');assert.equal(await attr('measured'),'2021');
      await click('[data-version="guide"]');await wait('.pp-guide');
      await layout();await shot('seven-inspect');
      const hashes=()=>bench.locator('.pp-hashes').textContent().then(v=>v.match(/[0-9a-f]{64}/g));
      const repl=await hashes();
      assert.equal(repl.length,3);
      assert.equal(await bench.locator('.pp-clock .pp-other').count(),12);
      assert.match(await bench.locator('.pp-pick').innerText(),/P8 → P7/);
      const selected=await widths('seven-');
      await click('.ws-sections button:nth-child(2)');await shot('motion');
      await click('.ws-sections button:nth-child(3)');await click('.ws-joints button:nth-child(22)');
      assert.equal(await bench.locator('.pp-joint select').inputValue(),'21');
      assert.equal(await bench.locator('.pp-values tbody tr').count(),8);
      await shot('joints');
      await finish();
      const late=await attr('verdict');
      const card=page.locator('.pp-pair');
      const capture=async(name)=>{
        const c=card.locator('tbody tr[data-selected]');
        assert.equal(await c.count(),1);
        assert.equal(await c.locator('td:last-child').getAttribute('data-pass'),await attr('verdict'));
        assert.equal(await c.locator('td[data-pass]').count(),await c.locator('td').count());
        assert.equal(await card.locator('tbody tr').count(),4);
        if(shots)await card.screenshot({path:join(shots,lang+'-'+name+'.png')});
      };
      await capture('comparison');
      await click('[data-pp="swap"]');await ready(1034312,'seven-base');
      await jump(505);assert.equal(await attr('pose'),'7');await shot('hold-eight');
      await click('[data-version="guide"]');
      const original=await hashes();
      assert.equal(original[0],repl[0]);assert.equal(original[2],repl[2]);assert.notEqual(original[1],repl[1]);
      await finish();const base=await attr('verdict');
      assert.equal(await page.locator('.pp-pair tbody [data-pass]').count()>=2,true);
      await bench.locator('.pp-method select').selectOption('seven-early');await ready(1034312,'seven-early');
      await jump(25);assert.equal(await attr('pose'),'6');
      await bench.locator('.pp-method select').selectOption('seven-third');await ready(1034312,'seven-third');
      await jump(523);assert.equal(await attr('pose'),'1');
      await bench.locator('.pp-seed select').selectOption('1034320');await ready(1034320,'seven-third');
      await bench.locator('.pp-method select').selectOption('seven-hour');await ready(1034320,'seven-hour');
      await proof('hour');
      await finish();assert.equal(await attr('verdict'),'false');
      await bench.locator('.pen-grip select').selectOption('noesis');await ready(boundary,'noesis');
      assert.equal(new Set(await seedList()).size,1153);assert.equal((await seedList()).length,1153);
      await click('.reset');await wait('.stage[data-pp-op="ready"]');
      await click('[data-version="raw"]');
      for(const op of ['eye','play','offset','parse','pack','patch','bind'])await step(op);
      assert.equal(await bench.locator('.ws-hot').getAttribute('data-ln'),'3');
      assert.equal(await sourceBytes(),324);
      await shot('noesis-bind');await layout();
      await click('[data-version="trace"]');await click('.exec-button');
      assert.match(await bench.locator('.exec-list').innerText(),/ir::patch_cell/);
      await shot('rust-calls');
      await click('.exec-button');await step('emit');
      await jump(3);
      assert.equal(await attr('pose'),'6');
      await click('[data-version="raw"]');
      assert.equal(await bench.locator('.ws-data').count(),6);
      await shot('noesis-bytes');
      await click('[data-version="guide"]');
      assert.match(await bench.locator('.pp-compare').innerText(),/32\.999.*→ 32.*33\.000.*→ 33/s);
      assert.match(await bench.locator('.pp-pick').innerText(),/P6 → P7/);
      assert.equal(await bench.locator('.pp-clock .pp-other').count(),16);
      assert.match(await bench.locator('.pp-start').innerText(),/Noesis.*33 \/ 48/);
      await click('.pp-angles summary');
      assert.match(await bench.locator('.pp-polar').innerText(),/r = 0\.99079415.*θ = -3\.13809742/);
      await click('.pp-angles summary');
      const edge=await hashes();
      assert.equal(edge.length,2);assert.notEqual(edge[0],edge[1]);
      await shot('noesis-evidence');await widths('noesis-');
      await bench.locator('.pp-scrub input').evaluate(e=>{e.value=4;e.dispatchEvent(new Event('input'))});
      assert.match(await bench.locator('.pp-pick').innerText(),/P7 = P7/);
      await click('.pp-scrub button');
      assert.match(await bench.locator('.pp-pick').innerText(),/P6 → P7/);
      await click('.ws-sections button:nth-child(3)');await shot('noesis-table');
      await click('[data-version="trace"]');
      await click('.toggle');
      await page.waitForFunction(()=>Number(document.querySelector('.stage')?.dataset.ppSteps)>90);
      await pause();
      const position=await attr('steps');await page.waitForTimeout(120);assert.equal(await attr('steps'),position);
      await shot('live');await layout();
      await finish();
      const vm=await attr('verdict');
      await capture('vm-outcome');
      await click('[data-pp="base"]');await ready(boundary,'noesis-base');
      await jump(3);assert.equal(await attr('pose'),'5');
      await finish();
      const python=await attr('verdict');
      await capture('vm-pair');
      await bench.locator('.pp-method select').selectOption('noesis-wide-base');await ready(boundary,'noesis-wide-base');
      await click('[data-pp="rust"]');await ready(boundary,'noesis-wide');
      await jump(3);await shot('wide');
      await bench.locator('.pp-seed select').selectOption('1845266');await ready(1845266,'noesis-wide');
      await jump(0);await click('[data-version="guide"]');
      assert.match(await bench.locator('.pp-start').innerText(),/Noesis.*40 \/ 48/);
      assert.equal(await bench.locator('.pp-clock .pp-other').count(),0);
      await finish();await capture('drift');
      const wideCase=card.locator('tbody tr[data-selected]');
      assert.equal(await wideCase.locator('td:first-of-type').getAttribute('data-pass'),'false');
      assert.equal(await wideCase.locator('td:nth-of-type(2)').getAttribute('data-pass'),'true');
      assert.match(await wideCase.locator('td:first-of-type').innerText(),/47\.515/);
      await bench.locator('.pp-seed select').selectOption('845230');await ready(845230,'noesis-wide');
      await jump(0);await finish();
      await card.locator('tbody tr:nth-child(2) button').click();await ready(845230,'noesis');
      await details('noesis-pen',/nightwhite/);await proof('noesis');
      await bench.locator('.pen-grip select').selectOption('whole');
      await wait('.stage[data-ws-seed]');assert.equal(new URL(page.url()).searchParams.get('grip'),'whole');
      await page.locator('.pen-grip select').selectOption('standard');
      await wait('.stage .fixed:enabled');
      assert.equal(new URL(page.url()).searchParams.has('grip'),false);
      results.push({lang,widths:selected,late,base,prefixSHA:original[2],boundary,targets:edge,vm,python,penPicker:true,entryDialog:true,referenceDialog:true,sources:true,checks:['seven','hour','noesis']});
    }catch(e){
      console.error('Failed at',page.url(),await stage.count()?await stage.first().evaluate(e=>({...e.dataset})):'no stage');
      if(shots)await page.screenshot({path:join(shots,lang+'-failure.png'),fullPage:false});
      throw e;
    }
  }
  console.log(JSON.stringify({chrome,results},null,2));
});
