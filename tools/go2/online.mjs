// Real, uncached fetches from the pinned GitHub revision, with no route overrides.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const site=new URL(process.argv[2]||'https://lv-robotics-lab.github.io/awesome-heuristic-learning/');
assert(site.hostname==='lv-robotics-lab.github.io'&&site.protocol==='https:'||['localhost','127.0.0.1','go2.localhost'].includes(site.hostname));
assert(!site.username&&!site.password);
site.search='?test=offset&sensor=plus15&version=4&seed=3930861555';
site.hash='go2';
const file=new URL('../../docs/lab/go2/pin.js',import.meta.url);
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
  const bench=page.locator('.bench.go2');
  await page.locator('.go2[data-ready=true], .go2 .rv-wait small').first().waitFor({timeout:90000});
  await Promise.all(pending);
  if(await bench.getAttribute('data-ready')!=='true')throw Error(await bench.locator('.rv-wait').textContent());
  assert.deepEqual(errors,[]);
  assert.equal(seen.size,Object.keys(pinned.files).length,'The page must fetch all inputs from the public source. Check local archive overlays.');
  console.log('Verified public files',seen.size,await bench.locator('.g2-world').getAttribute('data-engine'));
  const end=async(ok)=>{
    await bench.locator('.rv-end').click();
    await page.locator('.go2[data-done=true]').waitFor({timeout:120000});
    assert.equal(await bench.locator('.g2-to').getAttribute('data-ok'),String(ok));
    assert.equal(await bench.locator('.g2-clock').textContent(),'10.000 s');
    console.log(await bench.getAttribute('data-policy'),await bench.locator('.g2-to').textContent());
  };
  await end(true);
  await bench.locator('.g2-pol [data-v="3"]').click();
  await end(false);
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
