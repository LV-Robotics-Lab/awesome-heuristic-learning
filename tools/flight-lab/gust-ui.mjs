// HP_BROWSER=chrome node tools/flight-lab/gust-ui.mjs http://127.0.0.1:4198/
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
try{
  const host=process.argv[2]||'http://127.0.0.1:4198/';
  const p=await browser.newPage({viewport:{width:1440,height:980},reducedMotion:'reduce'});
  const errors=[],q=s=>p.locator(s),click=s=>q(s).click(),data=()=>q('.air-race').evaluate(el=>({...el.dataset}));
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('response',r=>{if(r.status()>=400&&r.url().includes('/flight-lab/'))errors.push(r.url());});
  p.setDefaultTimeout(16000);
  async function open(params){
    await p.goto('about:blank');
    await p.goto(host+'?'+params+'#flight-lab',{waitUntil:'domcontentloaded'});
    await q('.air-race[data-ready="true"]').waitFor();
  }
  async function expect(values){
    const actual=await data();
    for(const [key,v]of Object.entries(values))assert.equal(actual[key],String(v),key+' on '+p.url());
  }
  const pair='airSeed=43010&airGust=5';
  await open(pair+'&flyAt=100');
  await expect({tick:100,stream:'pilot',peerTick:100,gap:'0.000000',air:'base'});
  const commands=()=>q('.ar-drives output').allTextContents();
  const fixed=()=>q('.ar-drives [data-m] small').allTextContents();
  assert.deepEqual(await commands(),await fixed());
  await click('.step');await expect({tick:101,op:2008,air:'pulse'});
  await click('.ar-tick');await expect({tick:101,op:1051,peerTick:101});
  assert.deepEqual(await commands(),await fixed());
  await click('.ar-plan');await expect({tick:102,op:1037});
  assert.deepEqual(await commands(),['99.55%','83.17%','94.27%','90.49%']);
  assert.deepEqual(await fixed(),['98.91%','83.29%','94.18%','91.18%']);
  await click('[data-side=tape]');await expect({tick:102,stream:'tape'});
  assert(await q('.ar-observe').isHidden());
  await click('.ar-plan');await expect({op:2001,tick:102});
  assert.equal(await q('.rv-row.on .statement code').textContent(),'const racing::Action a={a0,a1,a2,a3};');
  await click('[data-version=raw]');
  assert.match(await q('.rv-rawbar a').getAttribute('href'),/tools\/flight-lab\/gust.hpp#L15$/);
  await click('[data-version=trace]');
  await click('.step');await expect({op:1039});
  await click('.step');await expect({op:1044});
  await click('.rv-end');
  await expect({status:2,error:1,tick:167,op:1051,peer:'flying',stream:'tape',done:true});
  assert(Math.abs(Number((await data()).gap)-.297052)<.00001);
  const link=p.url();await p.reload({waitUntil:'domcontentloaded'});await q('.air-race[data-ready=true]').waitFor();
  assert.equal(p.url(),link);await expect({tick:167,stream:'tape',status:2});
  await click('.ar-compare');await q('.ar-table button').first().waitFor();
  const table=await q('.ar-table').innerText();
  assert(table.includes('22.36 s')&&table.includes('1.67 s')&&table.includes('Gate strike'));
  await click('[data-pilot=pilot]');await expect({tick:2236,gates:33,stream:'pilot',status:1,peer:2,peerTick:167});
  assert.deepEqual(await fixed(),Array(4).fill('—'));
  await q('.ar-wind').selectOption('0');await click('.rv-end');
  await expect({stream:'pilot',tick:2244,peer:1,peerTick:2244,gap:'0.000000'});
  await q('.ar-wind').selectOption('');await expect({stream:'solo'});
  assert.equal(new URL(p.url()).searchParams.has('airGust'),false);
  for(const [seed,verdict] of [[620002,0],[620013,1]]){
    await open('flight=compact&course=dev&airSeed='+seed+'&airGust=2&airSide=tape');
    await click('.rv-end');await expect({status:verdict,done:true});
    if(!verdict)assert.match(await q('.ar-chip').innerText(),/End of tape/);
  }
  for(const lang of ['en','zh']){
    await open('lang='+lang+'&course=slalom_loop&airSeed=910008&airGust=-10&flyAt=113');
    for(const width of [1536,1260,1024,992,975,920,865,821,820,558,490,430,390,360,335,320]){
      await p.setViewportSize({width,height:850});
      const issues=await p.evaluate(()=>{
        const bad=[];
        for(const el of document.querySelectorAll('.air-race,.air-race .rv-main,.air-race .stage-head,.ar-btns,.ar-drives,.ar-chip,.ar-switch button,.ar-drives [data-m],.ar-peer,.air-race .tools')){
          if(!el.clientWidth)continue;
          if(el.scrollWidth>el.clientWidth+1)bad.push([el.className||el.outerHTML.slice(0,36),el.scrollWidth,el.clientWidth]);
        }
        for(const row of document.querySelectorAll('.ar-drives [data-m] div:first-child')){
          const l=row.querySelector('b').getBoundingClientRect(),r=row.querySelector('output').getBoundingClientRect();
          if(l.right>r.x+.3&&l.bottom>r.y+.3)bad.push(['motor overlap',l.right-r.x,l.bottom-r.y]);
        }
        if(document.documentElement.scrollWidth>innerWidth+1)bad.push('body');
        return bad;
      });
      if(issues.length)errors.push([width,lang,issues]);
    }
    await click('.ar-plan');await expect({op:1037,tick:102});
    await click('[data-side=tape]');await click('.rv-end');await expect({error:1,status:2});
  }
  // Keep the evidence panel open while switching pilots and perturbations.
  // Use the independent per-flight CSV to check every displayed fraction.
  const [columns,...flights]=readFileSync(new URL('./gust.csv',import.meta.url),'utf8')
    .trim().split(/\r?\n/).map(line=>line.split(','));
  const col=name=>columns.indexOf(name);
  await open(pair);
  await click('.check-toggle');
  for(const pilot of ['perf','compact']){
    await q('.ar-pilot').selectOption(pilot);
    for(const wind of ['5','-2','0','10','-10','2','-5']){
      await q('.ar-wind').selectOption(wind);
      const starts=flights.filter(f=>f[col('policy')]===pilot&&f[col('extra_mps')]===wind);
      assert.equal(starts.length,120);
      const total=key=>starts.filter(f=>+f[col(key)]===1).length;
      assert.equal(total('replay'),total('native_replay'));
      const evidence=q('#run-checks');
      assert(await evidence.isVisible());
      const title=await evidence.locator('#check-title').innerText();
      assert(title.toLowerCase().startsWith(pilot)&&title.includes(wind+' m/s'),title);
      const text=await evidence.locator('p').first().textContent();
      assert.deepEqual(text.match(/\d+\/120/g),['live','native_live','replay'].map(k=>total(k)+'/120'),text);
    }
  }
  await q('.ar-wind').selectOption('');
  assert.match(await q('#check-title').textContent(),/QuadRace/);
  await click('.ar-observe');
  assert.equal(await q('.ar-data code').count(),7);
  assert.match(await q('.ar-frame-note').textContent(),/aircraft minus target/);
  console.log('Matched both pilots and all seven wind settings to the 1,680 paired starts.');
  assert.deepEqual(errors,[]);
  console.log('Wind, time, command rows, replay code, reload, outcomes, tape exhaustion and 32 layout cases passed.');
}finally{await browser.close()}
