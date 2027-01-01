#!/usr/bin/env node
// Run against the gallery served on loopback, optionally with the checked upstream assets from fetch.py.
const {chromium}=require('playwright-core');
const path=require('node:path');
const baseURL=new URL(process.argv[2]||'http://127.0.0.1:8000/');
if(!['localhost','127.0.0.1','[::1]'].includes(baseURL.hostname))throw Error('Expected loopback URL');
const local=process.argv[3];
async function launch() {
 const b=await chromium.launch({
   executablePath:process.env.CHROME||undefined,headless:true,
   args:['--disable-extensions','--enable-unsafe-swiftshader','--disable-background-timer-throttling']
 });
 const context=await b.newContext({viewport:{width:1390,height:930}});
 if(local){
   const pins=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../docs/lab/pace/pins.json')));
   await context.route('https://**/*',r=>{
     const url=new URL(r.request().url()),n=url.pathname;
     const f=n.includes('/watch-your-step/')?'assets/'+path.basename(n):
       n.endsWith('/engine.zip')?'engine.zip':n.endsWith('/browsercc-0.1.1.tgz')?'bcc.tgz':
       n.includes('sri299792458/perceptive-humanoid-locomotion')?n.split(pins.rev+'/')[1]:null;
     if(f&&Object.hasOwn(pins.files,f))return r.fulfill({path:path.join(local,f),headers:{'Access-Control-Allow-Origin':'*'}});
     return r.abort();
   });
 }
 const page=await context.newPage();
 return {b,page,base:baseURL.origin+baseURL.pathname.replace(/\/$/,'')};
}
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const {page:p,b,base}=await launch(),errors=[],bad=[],compiler=[];
 p.on('pageerror',e=>errors.push(e.message+' '+e.stack?.slice(0,300)));
 p.on('response',r=>{if(r.status()>=400&&!r.url().includes('favicon'))bad.push(r.status()+' '+r.url());if(r.url().includes('browsercc-'))compiler.push(r.url())});
 const selector='.bench.pace17',q=p.locator(selector);
 const e=selector=>q.locator(selector).first();
 const run=async w=>p.setViewportSize({width:w,height:982});
 const pause=async()=>{if((await q.getAttribute('class')).includes('playing'))await e('.toggle').click()};
 const done=()=>p.waitForSelector(selector+'[data-done=true]',{timeout:25000});
 const line=async n=>assert.equal(await q.getAttribute('data-line'),String(n));
 const text=s=>e(s).textContent();
 const see=async key=>{
   if(!process.env.PACE_CAPTURE)return;
   await q.screenshot({path:path.join(process.env.PACE_CAPTURE,key+'.png'),timeout:15000});
 };
 const ready=()=>p.waitForSelector(selector+'[data-ready=true]',{timeout:local?35000:180000});
 const switcher=async (sel,v)=>{await e(sel).selectOption(v+'');await ready()};
 const width=async ()=>p.evaluate(()=>{
   const q=document.querySelector('.pace17');
   const checks=['.pc-data','.stage-head','.pc-force','.pc-time','.pc-pairbar','.pc-data button','.tools','.editor-head','.pc-base','.measure','.pc-cams','.pc-world','.pc-force>div','.pc-board header','.version'];
   const issues=[];
   for(const sel of checks){
     const e=q.querySelector(sel);
     if(e.offsetWidth&&e.scrollWidth>e.clientWidth+1)issues.push([sel,e.scrollWidth,e.clientWidth]);
   }
   for(const sel of ['.stage-head select','.pc-hud select']){
    for(const e of q.querySelectorAll(sel)){
      const r=e.getBoundingClientRect(),h=e.closest('.stage').getBoundingClientRect();
      if(r.x<h.x-1||r.right>h.right+1||r.width<48)issues.push([sel,r.x,r.width,h.x,h.right]);
    }
   }
   return issues;
 });
 try{
   p.setDefaultTimeout(18000);
   await p.goto(base+'/?paceTick=200&paceOp=140#pace17',{waitUntil:'domcontentloaded'});
   await ready();
   await p.waitForSelector(selector+'[data-line="140"]');
   await line(140);
   assert.equal(await text('.pc-time output'),'4.000 s');
   assert.equal(await e('.pc-kick').isVisible(),true);
   console.log('push',await text('.watch'),await text('.pc-force output'));
   await see('push');
   await e('.step').click();await line(141);
   await e('.step').click();await line(142);assert.equal(await text('.pc-time output'),'4.002 s');
   await e('.rv-prev').click();await line(141);
   await e('.pc-motors').click();
   assert.equal(await q.locator('.pc-values tbody tr').count(),29);
   await q.locator('.pc-values tbody tr button').nth(9).click();
   assert.match(await text('.watch output'),/^τ\[9\]/);
   await e('.exec-button').click();
   await e('.pc-dyn summary').click();
   await e('.pc-dyn div button').waitFor();
   const calls=await q.locator('.pc-dyn div button').count();
   assert(calls>120);console.log('calls',calls,await text('.pc-dyn div button'));
   await e('.pc-dyn div button').click();
   await e('.rv-raw .rv-hot').waitFor();
   assert.match(await text('.rv-raw .rv-hot'),/mj/);
   await e('[data-version=trace]').click();
   await e('[data-key=look] button').click();
   await line(130);
   await e('.rv-location').click();
   await e('.rv-raw .rv-hot').waitFor();
   assert.match(await text('.rv-raw .rv-hot'),/walker\.look/);
   await e('[data-version=guide]').click();
   await e('.pc-intro button').click();
   await e('.rv-raw .rv-hot').waitFor();
   assert.match(await text('.rv-raw pre'),/easyDown/);
   console.log('Pace24 sources verified');
   await e('[data-version=trace]').click();
   await e('.pc-jump').click();
   await line(140);
   await e('.pc-jump').click();
   assert.equal(await text('.pc-time output'),'8.000 s');
   await e('.rv-end').click();await done();await line(123);
   assert.equal(await text('.pc-time output'),'9.838 s');
   console.log('crossed',await text('.pc-result'));
   await e('.reset').click();await ready();await line(129);
   await e('.step').click();await line(130);
   await e('.step').click();await line(67);
   await e('.step').click();await line(81);
   assert.equal(await text('.pc-time output'),'0.000 s');
   await e('.pc-by').click();
   await p.waitForFunction(()=>document.querySelector('.bench.pace17').dataset.line==='132',null,{timeout:30000,polling:25});await pause();
   await e('.pc-by').click();await pause();
   await e('.pc-dots').click();
   assert.equal(await e('.pc-dots').getAttribute('aria-pressed'),'false');
   await e('.pc-dots').click();
   await switcher('.pc-controller','pace17');await pause();
   assert.equal(compiler.length,1);
   await e('.pc-pair').selectOption('1');await ready();await pause();
   assert.equal(await e('.pc-pairbar').isVisible(),true);
   await e('.pc-jump').click();
   await p.waitForSelector(selector+'[data-line="140"]');
   console.log('pair',await text('.pc-pairbar'),await text('.pc-time output'));
   const issues=[];
   for(const w of [1620,1440,1240,1110,1030,991,965,921,875,850,821,820,730,594,550,501,481,451,411,393,367,340,320]){
     await run(w);const warning=await width();if(warning.length)issues.push([w,warning]);
     if([1030,850,393,320].includes(w))await see('size'+w)
   }
   console.log('layout issues',JSON.stringify(issues));assert.deepEqual(issues,[]);
   await run(1310);
   for(const cam of ['feet','side','course','front','follow']){
     await e('.pc-camera').selectOption(cam);await see('cam'+cam);
   }
   await e('.pc-camera').selectOption('feet');
   await e('[data-key=patches] button').click();await line(131);
   await see('pickedStart');
   const cloud=await e('canvas').screenshot();
   const samples=await p.evaluate(async raw=>{
     const pic=new Image();pic.src='data:image/png;base64,'+raw;await pic.decode();
     const [w,h]=[pic.width,pic.height],can=document.createElement('canvas');
     can.width=w;can.height=h;const ctx=can.getContext('2d');ctx.drawImage(pic,0,0);
     const pixels=ctx.getImageData(0,0,w,h).data,items=[];
     for(let j=Math.floor(.23*h);j<.8*h;j+=2)for(let i=Math.floor(.25*w);i<.87*w;i+=2){
       const k=4*(j*w+i),r=pixels[k],g=pixels[k+1],b=pixels[k+2];
       if(r>216&&g>60&&g<145&&b<78)items.push([i,j]);
     }
     return items;
   },cloud.toString('base64'));
   assert(samples.length>4);
   const rect=await e('canvas').boundingBox();
   for(let k=0;k<10;k++){
     const [dx,dy]=samples[Math.floor(samples.length*(k+.5)/10)];
     await p.mouse.click(rect.x+dx,rect.y+dy);
     if(await e('.pc-reading').isVisible())break;
   }
   assert.equal(await e('.pc-reading').isVisible(),true);
   assert.match(await text('.watch output'),/h\[0,/);
   assert.match(p.url(),/paceCell=\d+/);
   console.log('sample',await text('.pc-reading'),await text('.watch output'));
   await see('picked');
   await e('.pc-camera').selectOption('follow');
   await e('.pc-motors').click();await e('.pc-settings').click();
   await e('.rv-raw .rv-hot').waitFor();
   assert.match(await text('.rv-raw pre'),/armSpace/);
   await e('[data-version=trace]').click();
   await e('.rv-end').click();await done();
   assert.match(await text('.pc-result'),/Crossed/);
   console.log('paired finish',await text('.pc-pairbar'),await text('.pc-time'));
   await e('.pc-pair').selectOption('calm');await ready();await pause();
   await e('.pc-jump').click();
   await p.waitForSelector(selector+'[data-line="140"]');
   assert.match(await text('.pc-pairbar'),/Pace17 · Calm/);
   assert.match(p.url(),/pacePair=calm/);
   console.log('same agent quiet',await text('.pc-pairbar'));
   await e('.pc-swap').click();
   await p.waitForSelector(selector+'[data-line="141"][data-tick="200"]');
   assert.equal(await e('.pc-mode').inputValue(),'calm');
   assert.equal(await text('.pc-time output'),'4.000 s');
   assert.equal(await e('.pc-kick').isVisible(),false);
   assert.match(await text('.pc-pairbar'),/Pace17 · Push/);
   await e('.pc-swap').click();
   await p.waitForSelector(selector+'[data-line="141"][data-tick="200"]');
   assert.equal(await e('.pc-mode').inputValue(),'push');
   assert.equal(await e('.pc-kick').isVisible(),true);
   await see('swapped');
   await e('.pc-pair').selectOption('');await ready();await pause();
   await switcher('.pc-lane','stones');
   await e('.rv-end').click();await done();await line(117);
   console.log('stones fail',await text('.pc-result'),await text('.pc-time'));
   await switcher('.pc-controller','pace24');await e('.rv-end').click();await done();await line(123);
   console.log('stones pass',await text('.pc-result'),await text('.pc-time'));
   await switcher('.pc-lane','waves');
   await e('.rv-end').click();await done();
   await see('waves');
   await e('.g1-skill').selectOption('13');
   await p.waitForSelector('.bench.g1nav');
   await p.locator('.bench.g1nav .g1-skill').selectOption('21');
   await ready();await pause();
   console.log('reroute',p.url());
   assert.equal(compiler.length,1);
   await p.goto(base+'/?lang=zh&paceTick=765&paceOp=142&paceLane=obstacles&paceMode=noise&paceSeed=17&pacePolicy=17#pace17',{waitUntil:'domcontentloaded'});
   await ready();await p.waitForSelector(selector+'[data-tick="765"]');
   await e('.rv-end').click();await done();await line(117);
   assert.equal(await text('.pc-time output'),'15.518 s');
   assert.equal(compiler.length,1);
   console.log('obstacles',await text('.pc-result'),await text('.pc-time output'));
   await e('[data-version=guide]').click();
   assert.match(await text('.pc-intro'),/17.778/);
   await p.goto(base+'/?pacePolicy=17&paceCam=feet&paceTick=200&paceOp=131&paceCell=20#pace17',{waitUntil:'domcontentloaded'});
   await ready();await p.waitForSelector(selector+'[data-line="131"][data-tick="200"]');
   assert.match(await text('.pc-reading'),/z = 0.750 m/);
   assert.equal(await text('.watch output'),'h[0, 2, 6] = -0.0157 m');
   console.log('deep link',p.url());await see('selected');
   console.log('errors',JSON.stringify(errors));assert.deepEqual(errors,[]);console.log('network',JSON.stringify(bad.slice(0,5)));
 }catch(err){console.log('ALERT',err.message.slice(0,620),err.stack?.split('\n').slice(1,3),JSON.stringify(errors));await see('alarm').catch(()=>{});throw err}
 finally{await b.close()}
})().catch(e=>{console.log('FINAL',String(e).slice(0,260));process.exitCode=1});
