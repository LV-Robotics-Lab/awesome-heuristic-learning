import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

export async function context(site,root,graphics=false,corrupt=false){
  const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'playwright');
  const {origin,hostname}=new URL(site);
  assert(['localhost','127.0.0.1'].includes(hostname));
  const browser=await chromium.launch({channel:'chrome',headless:true,args:[
    '--disable-background-networking','--disable-sync','--disable-extensions','--disable-gpu',
    '--no-first-run','--num-raster-threads=1','--renderer-process-limit=1','--disk-cache-size=1',
    ...(graphics?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--disable-software-rasterizer'])
  ]});
  const ctx=await browser.newContext({viewport:{width:1440,height:940},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(corrupt&&u.pathname.endsWith('/robot.xml'))return route.fulfill({body:'wrong',headers:{'Access-Control-Allow-Origin':'*'}});
    if(u.origin!==origin)return route.abort();
    if(u.pathname==='/mmpga-test')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>MMPGA test</title>'});
    const m=u.pathname.match(/^\/media\/sources\/mmpga\/((?:moves|robot_tools|tries|hand|robot|fast)\.py|home\/(?:robot\.xml|mujoco\/[a-zA-Z0-9_-]+\.[0-9]+\.msh|scene\.json))$/);
    if(m)return route.fulfill({contentType:'text/plain',body:readFileSync(join(root,m[1]))});
    return route.continue();
  });
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack.slice(0,400))});
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,340))});
  page.setDefaultTimeout(55000);
  return {browser,page,errors,origin};
}
