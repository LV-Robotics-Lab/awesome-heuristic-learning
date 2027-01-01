// Exercise controls and compare the rendered program with browser.mjs.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const [base,actual,out]=process.argv.slice(2);
if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/.test(base)||!actual||!out)
  throw Error('screen.mjs http://127.0.0.1:4294/ BROWSER_RUNS SCREEN_DIR');
fs.mkdirSync(out,{recursive:true});
const output=out+'/';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2']});
try {
 const p=await browser.newPage({viewport:{width:1440,height:970},reducedMotion:'reduce'});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(45000);
 const q=s=>p.locator(s),click=s=>q(s).click(),wait=s=>p.waitForSelector(s);
 const data=name=>JSON.parse(fs.readFileSync(actual+'/'+name+'.json'));
 const ctl=s=>q('.s10piper '+s),run=()=>p.waitForFunction(()=>document.querySelector('.s10-jump:enabled')||document.querySelector('.rv-wait small'));
 p.on('console',m=>{if(m.type()==='error')console.log('ERROR',m.text().slice(0,125))});
 await p.goto(base+'?lesson=ascent&version=selected&s10At=check#s10piper',{waitUntil:'domcontentloaded'});
 await run();
 await wait('[data-tick="2201"][data-s10="2154"]');await q('.s10piper').screenshot({path:output+'gate.png'});
 await click('.exec-button');assert.match(await q('.exec-list').innerText(),/Ascent/);await click('.exec-button');
 await click('.step');await wait('[data-s10="2157"]');
 await click('[data-version=raw]');assert.equal(await ctl('.rv-raw select').inputValue(),'s10/motion.py');
 assert.match(await ctl('.rv-raw .rv-hot code').innerText(),/self\.hold/);
 await ctl('.rv-raw select').selectOption('configs/policy.json');assert.match(await ctl('.rv-raw pre').innerText(),/ascent/);await click('[data-version=trace]');
 const seen=[];
 for(const lesson of ['ascent','short','descent','ramp_down','ramp_up','carry','reach','ccw','cw','left','right','forward','backward']){
  if(lesson!=='ascent'){await ctl('.s10-lesson').selectOption(lesson);await run()}
  for(const version of ['selected','initial']){
   if(await ctl('.s10-version').inputValue()!==version){await ctl('.s10-version').selectOption(version);await run()}
   if(await ctl('.rv-wait small').count())throw Error(await ctl('.rv-wait').textContent());
   const goal=data(lesson+'-'+version);
   if(lesson!=='ascent'||version==='initial'){await click('.s10-jump');await p.waitForFunction(()=>document.querySelector('.bench[data-cursor]:not([data-cursor="-1"]):not([data-cursor="0"])')&&!document.querySelector('.bench.playing')||document.querySelector('.rv-wait small'))}
   const x=await q('.bench').getAttribute('data-s10');
   if(lesson==='ascent'&&version==='initial'){assert.equal(x,'2154');await click('.step');await wait('[data-s10="2164"]')}
   if(lesson==='short'&&version==='selected'){
     assert.equal(await ctl('.s10-state').textContent(),'Brake');await ctl('.s10-angle').selectOption('side');
     for(const width of [1440,1120,980,825,390,320]){
       await p.setViewportSize({width,height:930});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
       const issues=await q('.bench').evaluate(b=>[b,...b.querySelectorAll('.stage-head,.s10-stats,.s10-metric, .s10-strip,.s10-hud,.measure,.editor-head,.tools')].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.clientWidth,e.scrollWidth]));
       assert.deepEqual(issues,[],String(width));
       if([1440,320].includes(width))await q('.s10piper').screenshot({path:output+'side'+width+'.png'});
     }
     await p.setViewportSize({width:1440,height:930});await ctl('.s10-angle').selectOption('track')
   }
   await click('.rv-end');await wait('[data-done="true"], .rv-wait small');
   if(await ctl('.rv-wait small').count())throw Error(await ctl('.rv-wait').textContent());
   const s=await q('.bench').getAttribute('data-tick');
   assert.equal(Number(s),goal.ticks,lesson);
   assert.equal(await ctl('.s10-metric.two output').textContent(),goal.loss.toFixed(4));
   assert.equal(await q('.bench').getAttribute('data-s10'),'88');
   const n=await ctl('.rv-count').textContent();assert.equal(n,goal.events+' / '+goal.events);
   assert.equal(await ctl('.walking-picker').inputValue(),'s10piper');
   seen.push([lesson,version,x,s,goal.events]);
   if(version==='selected')console.log(lesson,goal.loss.toFixed(4));
   if(lesson==='reach'&&version==='selected')await q('.s10piper').screenshot({path:output+'reach.png'});
   await click('.rv-prev');await wait('[data-s10="87"]');
   await click('.s10-jump');await click('.reset');await wait('[data-s10="18"]');
  }
 }
 await ctl('.speed select').selectOption('0.125');
 await click('.toggle');await p.waitForFunction(()=>Number(document.querySelector('.bench').dataset.cursor)>1);
 await click('.toggle');await click('.step:enabled');
 await ctl('.walking-picker').selectOption('o1');await wait('.bench.o1');assert.equal(new URL(p.url()).searchParams.get('lesson'),null);console.log('All '+seen.length);fs.writeFileSync(output+'ui-all.json',JSON.stringify(seen));

 assert.deepEqual(errors,[]);
} finally {
 await browser.close();
}
