// Real, uncached fetches from the pinned GitHub revision, with no route overrides.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const site=new URL(process.argv[2]||'https://lv-robotics-lab.github.io/awesome-heuristic-learning/');
assert(site.hostname==='lv-robotics-lab.github.io'&&site.protocol==='https:'||['localhost','127.0.0.1','walk977.localhost'].includes(site.hostname));
assert(!site.username&&!site.password);
site.search='?walker=go2&shove=0.5&seconds=4';
site.hash='walk977';
const file=new URL('../../docs/lab/walk977/pin.js',import.meta.url);
const pinned=JSON.parse(readFileSync(file,'utf8').split('export const pinned=')[1].split(';')[0]);
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--disable-sync','--disable-extensions','--disable-gpu',
  '--no-first-run','--num-raster-threads=1','--renderer-process-limit=1','--disk-cache-size=1',
  '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'
]});
try{
  const ctx=await browser.newContext({reducedMotion:'reduce',serviceWorkers:'block'});
  const page=await ctx.newPage(),seen=new Map(),pending=[],errors=[];
  const source=s=>{
    const url=new URL(s);
    const key=Object.keys(pinned.files).find(k=>url.pathname.endsWith('/'+k));
    return key&&s.includes(pinned.sha)&&s.includes(pinned.repo)?key:null;
  };
  ctx.on('requestfailed',r=>{
    if(source(r.url()))console.log(new URL(r.url()).hostname,source(r.url()),r.failure()?.errorText);
  });
  ctx.on('response',r=>{
    const key=source(r.url());
    if(!key)return;
    pending.push((async()=>{
      const domain=new URL(r.url()).hostname;
      if(!r.ok())return console.log(domain,key,r.status());
      const sha=createHash('sha256').update(await r.body()).digest('hex');
      console.log(domain,key,r.status(),sha===pinned.files[key]?'verified':'wrong body');
      if(sha===pinned.files[key])seen.set(key,domain);
    })().catch(e=>errors.push(e.message)));
  });
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(site.href,{waitUntil:'domcontentloaded'});
  const bench=page.locator('.bench.walk977');
  await page.locator('.walk977[data-ready=true], .walk977 .rv-wait small').first().waitFor({timeout:90000});
  await Promise.all(pending);
  if(await bench.getAttribute('data-ready')!=='true')throw Error(await bench.locator('.rv-wait').textContent());
  assert.deepEqual(errors,[]);
  assert.equal(seen.size,Object.keys(pinned.files).length,'The page must fetch all inputs from the public source. Check local archive overlays.');
  console.log('Verified public files',seen.size,await bench.locator('.w-model').getAttribute('data-engine'));
  await bench.locator('.rv-end').click();
  await page.locator('.walk977[data-done=true]').waitFor({timeout:75000});
  assert.equal(await bench.locator('.w-result').getAttribute('data-verdict'),'upright');
  assert.equal(await bench.locator('.w-clock').textContent(),'4.002 s');
  console.log('Go2',await bench.locator('.w-result').textContent());
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
