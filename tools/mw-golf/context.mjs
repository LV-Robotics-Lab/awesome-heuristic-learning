import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

export const site=new URL(process.env.SITE||'http://127.0.0.1:4337/');
assert(['127.0.0.1','localhost','[::1]'].includes(site.hostname)&&!site.username&&!site.password);
export async function launch(){
  const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',headless:true,
    args:['--disable-background-networking','--disable-sync','--disable-extensions','--disable-gpu',
          '--enable-unsafe-swiftshader','--no-first-run','--num-raster-threads=1',
          '--renderer-process-limit=1','--disk-cache-size=1']});
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:1440,height:920},reducedMotion:'reduce'});
  // Automated checks use a new local browser context and the site under test.
  await ctx.route('**/favicon.ico',r=>r.fulfill({status:204,body:''}));
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack.slice(0,650))});
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,700))});
  page.setDefaultTimeout(145000);
  return {browser,page,errors,ctx};
}

// Optional local copy of the same upstream wheel. No asset bytes or model
// are committed. Omit WHEEL to exercise public cross-origin requests.
export async function useWheel(page){
  if(!process.env.WHEEL)return false;
  const {readFile}=await import('node:fs/promises');
  const {createHash}=await import('node:crypto');
  const wheel=await readFile(process.env.WHEEL);
  assert.equal(createHash('sha256').update(wheel).digest('hex'),'57bf9ab7e1360777b0f853dafde29d3b39c7e002ee678c125df924be016c3a3a');
  await page.route('**/lab/mw-golf/metaworld.whl',r=>{
    const m=/^bytes=(\d+)-(\d+)$/.exec(r.request().headers().range);
    assert(m);
    const start=+m[1],end=+m[2];
    assert(start<=end&&end<wheel.length);
    return r.fulfill({status:206,body:wheel.subarray(start,end+1),contentType:'application/octet-stream',
      headers:{'Content-Range':'bytes '+start+'-'+end+'/'+wheel.length}});
  });
  return true;
}
