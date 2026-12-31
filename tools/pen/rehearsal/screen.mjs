// Exercise the real gallery worker. Requires the integrated catalogue and routes.
import {createRequire} from 'node:module';
import {strict as assert} from 'node:assert';
import {readFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,upstream,shots,which='both',widthOverride='']=process.argv.slice(2);
if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(base)||!upstream)
  throw Error('node screen.mjs http://127.0.0.1:8000/ /path/to/365b.py [screenshots] [en|zh|both]');
const file=readFileSync(upstream);
if(shots&&shots!=='-')mkdirSync(shots,{recursive:true});
const browser=await chromium.launch({headless:true,
  executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args:['--no-first-run','--disable-background-networking','--enable-unsafe-swiftshader']});
try{
  for(const [lang,width,height,s] of [['en',1440,998,845241],['zh',390,875,845231]]){
    if(which!=='both'&&which!==lang)continue;
    const page=await browser.newPage({viewport:{width:Number(widthOverride)||width,height},reducedMotion:'reduce'});
    page.setDefaultTimeout(90000);
    await page.route('**/*',r=>{
      const url=r.request().url();
      if(url===base+'media/sources/365b.py.txt')return r.fulfill({contentType:'text/plain',body:file});
      return url.startsWith(base)?r.continue():r.abort();
    });
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    page.on('console',m=>{if(m.type()==='warning')console.warn(m.text().slice(0,600))});
    const stage=page.locator('.stage:has(.pr-method)');
    const bench=page.locator('.bench:has(.pr-method)');
    const click=sel=>bench.locator(sel).first().click();
    const attr=name=>stage.getAttribute('data-pr-'+name);
    const wait=async selector=>{
      const res=await page.waitForSelector(selector+',.viewport .failure');
      if((await res.getAttribute('class'))?.includes('failure'))throw Error(await res.textContent());
    };
    const paused=async()=>{
      if(await bench.evaluate(el=>el.classList.contains('playing')))await click('.toggle');
      await page.waitForTimeout(130);
    };
    const ready=async()=>{
      await wait('.stage[data-pr-seed="'+s+'"]');
      await paused();
    };
    const shot=async name=>{
      if(shots&&shots!=='-')await bench.screenshot({path:join(shots,lang+'-'+name+'.png')});
    };
    const layout=async()=>{
      const result=await bench.evaluate(el=>{
        const boxes=[
          ['.stage-head strong','.seed','.pr-method','.elapsed'],
          ['.pen-grip','.pr-jump','.home','.pr-current','.pool-finish'],
          ['.measure span'],['.toggle','.step','.reset','.speed','.enlarge'],
          ['.program-size','.version']
        ];
        const overlap=[];
        for(const group of boxes){
          const nodes=[...el.querySelectorAll(group.join(','))].map(x=>[x,x.getBoundingClientRect()]).filter(([,r])=>r.width&&r.height);
          for(let i=0;i<nodes.length;i++)for(let j=0;j<i;j++){
            const [a,r]=nodes[i],[b,s]=nodes[j];
            if(Math.min(r.right,s.right)-Math.max(r.left,s.left)>1&&
               Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top)>1)overlap.push([a.className,b.className]);
          }
        }
        const clip=el.getBoundingClientRect();
        for(const node of el.querySelectorAll('.version,.version button,.exec-button,.watch,.editor-head,.exec-view')){
          const r=node.getBoundingClientRect();
          if(r.width&&(r.left<clip.left-1||r.right>clip.right+1))overlap.push(['clipped',node.className]);
        }
        return {overlap,overflow:document.documentElement.scrollWidth-innerWidth};
      });
      assert.deepEqual(result.overlap,[]);assert.ok(result.overflow<2);
    };
    await page.goto(base+'?lang='+lang+'&grip=rehearse&seed='+s+'#pen');
    await ready();
    assert.equal(await attr('op'),'ready');assert.equal(await bench.locator('.pr-seed option').count(),384);
    await click('.step');await wait('.stage[data-pr-op="release"]');
    await click('[data-version="raw"]');await click('.step');
    await wait('.stage[data-pr-op="loop"]');
    assert.equal(await bench.locator('.pr-hot').getAttribute('data-ln'),'61');
    assert.match(await bench.locator('.pr-hot').textContent(),/run_path/);
    await click('[data-version="trace"]');
    await bench.locator('.speed select').selectOption('0.25');
    await click('.toggle');await wait('.stage[data-pr-state="forecast"]');
    await paused();assert.equal(await attr('steps'),'0');
    const op=await attr('op');await page.waitForTimeout(150);assert.equal(await attr('op'),op);
    await shot('trial');await layout();
    assert.match(await bench.locator('.exec-path').textContent(),/play › choose › test/);
    await click('.exec-button');
    for(let i=0;i<3&&!/mj_step ×4/.test(await bench.locator('.exec-list').innerText());i++){
      await click('.exec-button');await click('.step');await click('.exec-button');
    }
    assert.match(await bench.locator('.exec-list').innerText(),/play › choose › test › mj_step ×4/);
    await shot('calls');await click('.exec-button');
    await click('.reset');await wait('.stage[data-pr-op="ready"]');await paused();
    assert.equal(await attr('count'),'0');
    await click('.pr-jump');await wait('.stage[data-pr-op="return"]');
    assert.equal(await attr('steps'),'0');
    assert.equal(await attr('choice'),s===845241?'2':'1');
    assert.equal(await attr('count'),s===845241?'21':'14');
    await shot('output');await layout();
    await click('[data-version="raw"]');
    assert.equal(await bench.locator('.pr-hot').getAttribute('data-ln'),'105');
    assert.match(await bench.locator('.pr-hot').textContent(),/return a/);
    await shot('source');
    await click('[data-version="guide"]');
    await wait('.pr-matrix button.pass');
    assert.equal(await page.locator('.pr-matrix button:not(:disabled)').count(),Number(await attr('count')));
    await click('.pr-matrix button.pass');
    assert.ok((await page.locator('.pr-case').textContent()).includes('mm'));
    assert.equal(await bench.locator('.pr-weights td').count(),176);
    await bench.locator('.pr-guide select').selectOption('21');
    await shot('inspect');await layout();
    const initial=bench.locator('.pr-truth summary');
    await initial.click();
    const truth=await bench.locator('.pr-truth samp').textContent();
    assert.match(truth,/mm/);assert.ok(!truth.includes('—'));
    assert.match(truth,/−/);
    await initial.click();
    const weights=bench.locator('.pr-guide details:has(.pr-weights) summary');
    await weights.click();
    await bench.locator('.pr-weights').scrollIntoViewIfNeeded();
    await shot('weights');
    assert.ok(await bench.locator('.pr-weights').evaluate(el=>el.scrollWidth<=el.parentElement.clientWidth+2));
    await weights.click();
    await click('[data-version="trace"]');
    await click('.step');await wait('.stage[data-pr-op="slot"]');
    await click('.step');await wait('.stage[data-pr-op="write"]');
    await click('.step');await wait('.stage[data-pr-op="advance"]');
    assert.equal(await attr('steps'),'1');
    await click('.toggle');await page.waitForFunction(()=>Number(document.querySelector('.stage')?.dataset.prSteps)>100);
    await paused();await shot('catch');
    await click('.pool-finish');await wait('.stage[data-pr-steps="12000"][data-pr-state="done"]');
    await shot('finish');await layout();
    await click('[data-pr="base"]');await ready();
    assert.equal(await bench.locator('[data-pr="base"]').getAttribute('aria-pressed'),'true');
    assert.equal(new URL(page.url()).searchParams.get('seed'),String(s));
    assert.equal(new URL(page.url()).searchParams.get('grip'),'rehearse-base');
    await click('.pr-jump');await wait('.stage[data-pr-op="measure"]');
    await click('.pool-finish');await wait('.stage[data-pr-steps="12000"][data-pr-state="done"]');
    const pair=await page.locator('.pr-pair').textContent();
    console.log(lang,pair);assert.match(pair,/✓/);assert.match(pair,/×/);
    await shot('paired');await layout();
    await bench.locator('.pr-seed select').selectOption('179207');
    await wait('.stage[data-pr-seed="179207"]');
    assert.equal(new URL(page.url()).searchParams.get('seed'),'179207');
    assert.deepEqual(errors,[]);
    await page.close();
  }
}finally{await browser.close()}
