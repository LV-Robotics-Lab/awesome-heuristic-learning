import assert from 'node:assert/strict';
import {createRequire} from 'node:module';

export const site=new URL(process.env.SITE||'http://127.0.0.1:4335/');
assert(['127.0.0.1','localhost','[::1]'].includes(site.hostname)&&!site.username&&!site.password);
export async function launch(){
  const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
  const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',headless:true,
    args:['--disable-background-networking','--disable-sync','--disable-extensions','--disable-gpu',
          '--disable-software-rasterizer','--no-first-run','--num-raster-threads=1',
          '--renderer-process-limit=1','--disk-cache-size=1']});
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:1440,height:920},reducedMotion:'reduce'});
  // Automated checks use a new local browser context and the site under test.
  await ctx.route('**/favicon.ico',r=>r.fulfill({status:204,body:''}));
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack.slice(0,650))});
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,700))});
  page.setDefaultTimeout(55000);
  return {browser,page,errors,ctx};
}
