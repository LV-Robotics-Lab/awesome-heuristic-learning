// Verify both working routes, exact handoffs and a deliberately damaged file.
// Use a clean local site, with docs/ as the web root.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {join} from 'node:path'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright')
const [, ,site,mode='main']=process.argv,origin=new URL(site).origin
assert(['127.0.0.1','localhost'].includes(new URL(site).hostname))
const folder=process.env.SCREENSHOTS
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking','--disable-sync','--disable-extensions','--renderer-process-limit=1','--num-raster-threads=1','--disk-cache-size=1','--no-first-run']})
 const errors=[],log=[]
 let p
 try{
 const context=await browser.newContext({viewport:{width:1430,height:940},serviceWorkers:'block',reducedMotion:'reduce'})
 await context.route('**/*',async r=>{
   const url=new URL(r.request().url())
   if(url.origin!==origin)return r.abort()
   if(mode==='bad'&&url.pathname.endsWith('release.py.txt'))return r.fulfill({body:'raise Exception("corrupt")',status:200})
   return r.continue()
 })
 p=await context.newPage()
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('digest'))log.push(m.text())})
 p.on('response',r=>{if(r.status()>=400)console.error('HTTP',r.status(),r.url().slice(-160))})
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message,e.stack.slice(0,300))})
 p.setDefaultTimeout(30000)
 const $=sel=>p.locator('.bench.copula '+sel)
 const ready=async (classic=false)=>{
   await p.waitForSelector(classic?'.copula .table-status':'.copula .rich-policy',{state:'attached'})
   await p.waitForSelector('.copula .step:not(:disabled)')
 }
 const shot=async(name,scope='.bench.copula')=>{
   if(!folder)return
   await p.waitForTimeout(150)
   await p.locator(scope).first().screenshot({path:join(folder,mode+'-'+name+'.png')})
 }
 const widths=async w=>{
   await p.setViewportSize({width:w,height:930});await p.waitForTimeout(150)
   assert.equal(await p.evaluate(()=>document.body.scrollWidth<=innerWidth+1),true)
   const overflow=await p.evaluate(()=>Array.from(document.querySelectorAll('.copula :is(.stage-head,.table-actions,.table-sheet,.table-status,.stage,.rich-policy)')).filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.className))
   assert.deepEqual(overflow,[])
 }
 const nav=async q=>{await p.goto(origin+'/?'+q+'#jepa-copula',{waitUntil:'domcontentloaded'});if(mode!=='bad')await ready(!q.includes('richard'))}
 const waitFor=async (key,part)=>await p.waitForFunction(([key,part])=>document.querySelector('.copula '+key)?.textContent.includes(part),[key,part])
 const compare=async ()=>{
   await $('.table-compare').click();await $('.table-sheet table').waitFor()
   const s=await $('.table-sheet').innerText();console.log('results',s);return s
 }
 const start='lang=zh&task=disturb&revision=richard&push=2&layout=20007'
 await nav(mode==='classic'?'lang=en&task=disturb&push=2&layout=20000':start)
 if(mode==='bad'){
   await $('.failure').waitFor();const text=await $('.failure').innerText();console.log(text);assert(text.includes('载入'));assert(log.some(s=>s.includes('Source digest mismatch')));return
 }
 if(mode==='classic'){
   await $('.table-task').selectOption('richard');await ready();
   assert.equal(await $('.table-layout').inputValue(),'20007')
   await $('.table-task').selectOption('cube');await ready();
   assert.equal(await $('.table-layout option').count(),1000)
   await $('.table-force').selectOption('shift5');await ready()
   await $('.piper-finish').click();await waitFor('.table-status','4.850');
   await $('.rich-policy').selectOption('classic');await ready(true);
   assert.equal(await $('.table-revision').inputValue(),'center')
   return
 }

 assert.equal(await $('.table-layout option').count(),1100)
 assert.equal(await $('.table-layout').inputValue(),'20007')
 await $('.step').click();await p.waitForTimeout(100);
 await shot('first')
 await $('[data-version="raw"]').click();await $('.step').click();await p.waitForTimeout(100);
 assert.equal(await $('.rich-lines').evaluate(e=>e.textContent.length),4897)
 await shot('raw')
 await $('.piper-impulse').click();await waitFor('.table-status','J');await $('.step:not(:disabled)').waitFor()
 assert.equal(await $('.elapsed').innerText(),'4.810 s');await shot('push')
 await $('.piper-impulse').click();await waitFor('.watch output','L93')
 assert.equal(await $('.elapsed').innerText(),'9.260 s');await shot('recovery')
 await $('[data-version="guide"]').click();await shot('guide')
 await $('[data-version="raw"]').click();assert.equal(await $('.rich-current').getAttribute('data-line'),'93');await shot('line')
 await $('[data-version="trace"]').click()
 const s=await compare()
 assert(s.includes('26.760')&&s.includes('38.800'))
 await shot('compare','.copula .stage')
 await $('.sheet-close').click();await $('.piper-finish').click();await waitFor('.table-status','26.760');await shot('finished')
 await widths(390);await shot('mobile','.copula .stage')
 await $('.rich-policy').selectOption('richard-base');await ready()
 await $('.piper-finish').click();await waitFor('.table-status','38.800');await shot('base','.copula .stage')
 await $('.table-force').selectOption('2r');await ready()
 await $('.table-layout').selectOption('207118928615574724');await ready()
 assert.equal(await $('.table-layout').inputValue(),'207118928615574724')
 await widths(320);await shot('tiny','.copula .stage')
 const counter=await compare();assert(counter.includes('24.442')&&counter.includes('38.800'))
 await shot('counter','.copula .stage');await $('.sheet-close').click()
 await $('.rich-policy').selectOption('richard');await ready()
 assert.equal(await $('.table-layout').inputValue(),'207118928615574724')

 await widths(821);await shot('tablet','.copula .stage')
 await widths(1240);await shot('wide','.copula .stage')
 await p.locator('.check-toggle').first().click();await p.waitForTimeout(160);assert((await p.locator('body').innerText()).includes('24.442'))
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
 console.log('Verified',mode)
})()
