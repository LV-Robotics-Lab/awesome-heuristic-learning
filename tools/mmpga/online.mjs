
// Exercise the actual upstream path with no fixture, request override or persistent profile.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const site=new URL(process.argv[2]||'http://mmpga.localhost:4331');
assert(['mmpga.localhost','lv-robotics-lab.github.io'].includes(site.hostname));
assert(!site.username&&!site.password);
site.hash='mmpga';
const sha='5ab57a37461845c04f8f3c87f26457f51fcfa64a',repo='york1to/mmpga';
const manifest=new URL('../../docs/lab/mmpga/assets.js',import.meta.url);
const hashes=JSON.parse(readFileSync(manifest,'utf8').split('export const assets=')[1].split(';')[0]);
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--disable-extensions','--disable-sync','--disable-gpu',
  '--use-angle=swiftshader','--use-gl=angle','--enable-unsafe-swiftshader',
  '--no-first-run','--num-raster-threads=1','--renderer-process-limit=1','--disk-cache-size=1'
]});
try{
  const ctx=await browser.newContext({reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await ctx.newPage(),seen=new Map(),pending=[],errors=[];
  function source(url){
    const u=new URL(url);
    if(!u.pathname.includes(sha)||!u.pathname.includes(repo))return null;
    return Object.keys(hashes).find(k=>u.pathname.endsWith('/'+k));
  }
  ctx.on('requestfailed',r=>{
    if(source(r.url()))console.log(new URL(r.url()).hostname,source(r.url()),r.failure()?.errorText);
  });
  ctx.on('response',r=>{
    const key=source(r.url());
    if(!key)return;
    pending.push((async()=>{
      const domain=new URL(r.url()).hostname;
      if(!r.ok())return console.log(domain,key,r.status());
      const hash=createHash('sha256').update(await r.body()).digest('hex');
      console.log(domain,key,r.status(),hash===hashes[key]?'verified':'wrong body');
      if(hash===hashes[key])seen.set(key,domain);
    })().catch(e=>errors.push(e.message)));
  });
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(site.href,{waitUntil:'domcontentloaded'});
  const bench=page.locator('.bench.mmpga');
  await page.locator('.mmpga[data-ready=true],.mmpga .rv-wait small').first().waitFor({timeout:80000});
  if(await bench.getAttribute('data-ready')!=='true')throw Error(await bench.locator('.rv-wait').textContent());
  await bench.locator('[data-version=raw]').click();
  await bench.locator('.rv-srcrow.rv-hot').first().waitFor({timeout:48000});
  await bench.locator('.rv-rawbar select').selectOption('robot_tools.py');
  await page.waitForFunction(()=>document.querySelectorAll('.mmpga .rv-srcrow').length>2075,null,{timeout:48000});
  await bench.locator('[data-version=trace]').click();
  const keys=Object.keys(hashes).filter(k=>k.startsWith('home/')||['tries.py','robot_tools.py'].includes(k));
  const until=Date.now()+95000;
  while(keys.some(k=>!seen.has(k))&&Date.now()<until)await page.waitForTimeout(200);
  await Promise.all(pending);
  console.log('source files',keys.length,'verified',seen.size);
  assert.deepEqual(errors,[]);
  assert.deepEqual(keys.filter(k=>!seen.has(k)),[]);
  console.log(browser.version(),await bench.locator('.mp-model').getAttribute('data-engine'));
}finally{await browser.close()}
