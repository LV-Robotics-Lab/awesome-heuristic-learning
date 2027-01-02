// Start tools/preview.mjs, then run node tools/showcase-smoke.cjs /tmp/check.jsonl [demo ...]
// Provide BASE for another deployment. New output file = full run. RESUME=1 retries
// missing or failed routes for the same build, viewport, base and asset policy.
// MIRRORS=off bypasses bundled source mirrors. ARCHIVE can point at an offline
// copy of docs/media/sources. The application still checks upstream digests.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
global.window={};require(__dirname+'/../docs/lab/cases.js');require(__dirname+'/../docs/catalog.js');
const base=(process.env.BASE||'http://127.0.0.1:4176/').replace(/\/?$/,'/');
const routes=Object.fromEntries(Object.keys(window.labCases).map(k=>[k,'#'+k]));
for(const [k,v] of Object.entries(window.catalog.variants)){
  if(Object.hasOwn(routes,k))routes[k+'@default']=routes[k];
  routes[k]='?'+v.query+'#'+v.demo;
}
const focus=process.argv.slice(3);
assert(process.argv[2]?.endsWith('.jsonl'),'Supply a .jsonl report path outside the website');
const file=path.resolve(process.argv[2]);
for(const key of focus)assert(Object.hasOwn(routes,key),'Unknown demo '+key);
const width=+(process.env.SMOKE_WIDTH||1340);
const reduce=process.env.SMOKE_MOTION!=='on';
const gates={'elf3':'.elf-get','microduck-boogie':'.db-load','microduck-repair':'.dr-load','g1-cem-walk':'.cem-load','hl-lab-handwriting':'.ip-go','patch-antenna':'.ant-load'};
const timeout=+(process.env.SMOKE_TIMEOUT||110000);
const mirror=process.env.MIRRORS==='off'?'off':process.env.ARCHIVE?path.resolve(process.env.ARCHIVE):'auto';
const version=require('node:crypto').createHash('sha256');
for(const name of ['index.html','lab/main.js','lab/cases.js','catalog.js'])version.update(fs.readFileSync(path.join(__dirname,'..','docs',name)));
const profile=JSON.stringify([base,version.digest('hex').slice(0,16),width,reduce,mirror,process.env.CRUZR_ARCHIVE?'archive':'online',process.env.HP_BROWSER||'chrome']);
const done=new Set();
if(fs.existsSync(file)){
  assert(process.env.RESUME==='1','Use RESUME=1 to resume a run or provide a new output filename');
  for(const json of fs.readFileSync(file,'utf8').split('\n')){
    if(!json)continue;
    const row=JSON.parse(json);
    if(row.profile===profile&&row.href===routes[row.key])row.ok?done.add(row.key):done.delete(row.key);
  }
}

// Most views share the same trace panel. Some expose a Python stack directly,
// or render one button for each call instead of a collapsible list.
const callPanels={
  g1bike:['.gb-inspect + button','.gb-calls button'],
  g1world:['.gw-list','.gw-tree button'],
  'g1-dishes':['.dish-calls summary','.dish-calls > div'],
  pushjepa:[null,'.pj-calls button'],
  'microduck-repair':['.dr-calls','.listing .dr-row'],
  'microduck-kaiwen':[null,'.kd-stack span'],
  'g1-cem-walk':['.cem-calls','.listing .cem-row'],
  battery53:['.bc-form button','.bc-calls button'],
  'patch-antenna':['.ant-live button','.ant-stack button'],
  'hl-playground':['.exec-button','.lp-calls button'],
  'luoject-lander':['.exec-button','.listing .statement code'],
  'rgb-gauges':['.exec-button','.rg-calls button']
};
async function inspectCalls(p,r){
 const [button,items]=callPanels[r.key]||['.exec-button','#exec-calls li button'];
 const panel=p.locator('.bench').first();
 if(button){
   const b=panel.locator(button).first();
   await b.click({timeout:5500});
   if(await b.getAttribute('aria-expanded')!==null)assert.equal(await b.getAttribute('aria-expanded'),'true','Call panel did not open');
 }
 const cells=panel.locator(items+':visible');
 await cells.first().waitFor({timeout:4500});
 r.callRows=await cells.count();
 r.callText=(await cells.evaluateAll(ls=>ls.slice(0,3).map(x=>x.innerText.trim()).join(' / '))).slice(0,240);
 assert(r.callText.trim(),'Empty call trace');
}
const state=()=>{const bench=document.querySelector('.bench,.go-match,.mc'),q=s=>bench?.querySelector(s),txt=(s,n=200)=>q(s)?.innerText?.slice(0,n);
return {id:location.hash,tab:document.querySelector('.lab-tabs [aria-current]')?.innerText,bench:bench?.className,step:!!q('.step:enabled'),tog:txt('.toggle'),state:txt('.runstate,[data-mc="turn"],[data-match="ply"]'),calls:txt('.exec-button,[data-mc="calls"],[data-match="path"]'),cycle:q('[data-cycle]')?.getAttribute('data-cycle'),
mode:txt('.watch,[data-mc="trail"],[data-match="summary"]'),code:txt('.listing .on,[data-mc="site"],[data-match="process"]'),rows:q('.listing,[data-mc="traceBody"],[data-match="calls"]')?.children.length, first:txt('.listing',64),head:txt('.editor-head',69),wait:txt('.rv-wait:not([hidden])'),benchInfo:bench?{...bench.dataset}:{},canvas:!!q('canvas'),width:document.documentElement.scrollWidth,stage:txt('.stage,.mc-side,.g-report',125)}};
async function board(p,r){
 if(r.key==='go63'){
   const q=k=>p.locator('[data-match="'+k+'"]');
   await p.waitForSelector('[data-match=pass]:enabled',{timeout});
   r.before=await p.evaluate(state);
   await q('manual').check();await q('side2').click();r.clicked='search';
   await p.waitForSelector('[data-match="summary"][data-phase="proposed"]',{timeout});
   r.proposal=await q('summary').innerText();
   await q('probe').click();
   await p.waitForFunction(()=>/Move [1-9]/.test(document.querySelector('[data-match=ply]').innerText),null,{timeout});
   r.after=await p.evaluate(state);
   r.callText=(await q('calls').textContent()).slice(0,190);assert(r.callText);
 }else{
   const q=k=>p.locator('[data-mc="'+k+'"]');
   const hl=r.key==='rust-hl-chess';
   const ready=hl?'.mc[aria-busy=false][data-kind-step]':'.mc[aria-busy=false][data-stage]';
   await p.waitForSelector(ready,{timeout});
   if(hl){await q('reset').click();await p.waitForSelector(ready,{timeout})}
   assert.equal(await p.locator('.mc-cell').count(),64);
   if(await p.locator('.mc[data-play=running]').count())await q('run').click();
   if(await q('line').isDisabled())await q('back').click();
   r.before=await p.evaluate(state);
   await q('line').click();r.clicked='step';
   r.after=await p.evaluate(state);
   await q('calls').click();
   r.callText=(await q('callsBody').innerText()).slice(0,190);assert(r.callText);
   await q('trace').click();
   if(await q('finish').isEnabled())await q('finish').click();
   if(hl)await p.waitForSelector('.rh [data-mc=finish]:disabled');
   else await p.waitForSelector('.mc[data-play="end"]');
   r.decision=await q('move').innerText();assert(r.decision&&r.decision!=='—');
 }
 r.moved=JSON.stringify(r.before)!==JSON.stringify(r.after);
}
async function bench(p,r){
 if(r.key==='cruzr-assembly'&&process.env.CRUZR_ARCHIVE){
   await p.locator('.cz-boot input').setInputFiles(process.env.CRUZR_ARCHIVE);
   r.archive='local upstream tar.gz';
   await p.locator('.cruzr-assembly[data-ready="true"]').waitFor({timeout});
 }
 const gate=gates[r.key];
 if(gate){await p.locator(gate).click();r.gate=gate}
 await p.waitForFunction(gated=>{
   const b=document.querySelector('.bench');
   if(/Unavailable|Failed|Error/i.test(b?.querySelector('.runstate')?.innerText)||document.querySelector('.ip-go:enabled'))return true;
   if(b?.querySelector('.nv-local,.l67-missing'))return true;
   if(!b||b.querySelector('.rv-wait:not([hidden])')?.offsetWidth)return false;
   return b.querySelector('.step:enabled')&&(!gated||b.querySelector('.listing')?.children.length)||!gated&&b.querySelector('.toggle:enabled')?.innerText.trim();
 },!!gate,{timeout});
 const q=s=>p.locator('.bench '+s).first();
 await p.locator('.bench').first().scrollIntoViewIfNeeded();
 await p.waitForTimeout(200);
 if(/^Pause/i.test(await q('.toggle').innerText({timeout:900}).catch(()=>'')))await q('.toggle').click({timeout:6000});
 r.before=await p.evaluate(state);
 assert(!/Unavailable|Failed|Error/i.test(r.before.state),r.before.state);
 if(r.key==='rps'){await q('.rp-throws [data-move="0"]').click();r.clicked='rock'}
 else if(r.before.step){await q('.step').click({timeout:6000});r.clicked='step'}
 else if(/^(Play|Run|Start|Resume|Watch|Simulate|Step)/i.test(r.before.tog)){await q('.toggle:enabled').click({timeout:6000});r.clicked='play'}
 else throw Error('No usable control');
 await p.waitForFunction(old=>{
   const b=document.querySelector('.bench');
   if(!b||/loading|fetching|preparing|checking|starting/i.test(b.querySelector('.runstate')?.innerText))return false;
   return b.querySelector('.watch')?.innerText?.slice(0,200)!==old.mode||b.querySelector('.listing .on')?.innerText?.slice(0,200)!==old.code;
 },r.before,{timeout:Math.min(timeout,45000)});
 await p.waitForTimeout(100);
 r.after=await p.evaluate(state);
 r.moved=r.after.mode!==r.before.mode||r.after.code!==r.before.code;
 await inspectCalls(p,r);

}
(async()=>{let browser,context,i=0,failed=[];
try{for(const [key,href] of Object.entries(routes)){
 if(done.has(key)||focus.length&&!focus.includes(key))continue;
 if(!browser||i%15===0){
   if(browser)await browser.close();
   browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:['--enable-unsafe-swiftshader','--num-raster-threads=1','--renderer-process-limit=2','--disk-cache-size=40000000']});
   context=await browser.newContext({viewport:{width,height:width<=420?820:920},reducedMotion:reduce?'reduce':'no-preference'});
   if(mirror!=='auto')await context.route('**/media/sources/**',async route=>{
     if(mirror==='off')return route.fulfill({status:404,body:''});
     const file=path.resolve(mirror,decodeURIComponent(new URL(route.request().url()).pathname.split('/media/sources/')[1]));
     if(file.startsWith(mirror+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
     return route.continue();
   });
 }
 i++;const p=await context.newPage(),t=Date.now(),r={key,href,profile,errors:[],fail:[],mirrorMiss:[],remote:0};
 p.setDefaultTimeout(18000);
 p.on('pageerror',e=>r.errors.push(e.message.slice(0,220)));
 p.on("requestfailed",req=>{if(!req.failure()?.errorText?.includes("ABORTED"))r.fail.push(req.failure()?.errorText+" "+new URL(req.url()).hostname+new URL(req.url()).pathname.slice(-60));});
 p.on('response',res=>{
   const u=new URL(res.url());
   if(res.status()>=400){
     const miss=res.status()===404&&u.pathname.includes('/media/sources/');
     (miss?r.mirrorMiss:r.fail).push(res.status()+' '+u.pathname.slice(-90));
   }else if(u.origin!==new URL(base).origin)r.remote++;
 });
 try{
   await p.goto(base+href,{waitUntil:'domcontentloaded',timeout});
   if(['go63','morue','chess-sense','rust-hl-chess'].includes(key))await board(p,r);else await bench(p,r);
   assert.equal(r.after.id,new URL(href,base).hash,'Wrong route');
   assert.equal(await p.locator('dialog:visible').count(),0,'Unexpected dialog');
   assert(r.after.width<=width+1,'Document overflow '+r.after.width+' > '+width);
   assert(r.moved,'Trace did not advance');
 }catch(e){
   r.error=String(e).slice(0,240);
   r.after=await p.evaluate(state).catch(()=>null);
   r.body=await p.locator('.rv-wait:visible,.ip-status:visible,.bench .stage,.mc-side,.g-side').first().innerText({timeout:650}).then(s=>s.slice(-400)).catch(()=>'');
 }
 await p.close();r.ms=Date.now()-t;
 r.ok=!!r.moved&&!r.error&&!r.errors.length&&!/Unavailable|Failed|Error/i.test(r.after?.state);
 if(!r.ok)failed.push(key);
 fs.appendFileSync(file,JSON.stringify(r)+'\n');
 console.log(i,key,r.ms,r.ok?'ok':'check',r.after?.state,r.errors.slice(0,1).join(''),r.error?.split('\n')[0]||'');
}
}finally{if(browser)await browser.close()}
if(failed.length){console.log('Check:',failed.join(' '));process.exitCode=1}
})().catch(err=>{console.error(err);process.exitCode=1});
