import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';

// Use only a disposable, headless context and the local preview. No personal profile.
export async function local(site,run){
  const url=new URL(site);
  assert(['127.0.0.1','localhost','[::1]'].includes(url.hostname),'Use the loopback preview');
  const chrome=await chromium.launch({channel:'chrome',args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
  try{
    const context=await chrome.newContext({serviceWorkers:'block',deviceScaleFactor:1});
    await context.route('**/*',route=>new URL(route.request().url()).origin===url.origin?route.continue():route.abort());
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    const result=await run({page,url,version:chrome.version()});
    assert.deepEqual(errors,[]);
    return result;
  }finally{await chrome.close()}
}
