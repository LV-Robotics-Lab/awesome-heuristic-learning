// Exercise the actual gallery in a new browser profile on the local preview.
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright-core');
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {repo,sha,files} from '../../docs/lab/q4flight/pins.js';
const base=new URL(process.argv[2]||'http://127.0.0.1:4306/');
if(!['127.0.0.1','localhost'].includes(base.hostname))throw Error('Local previews only');
const browser=await chromium.launch({channel:process.env.Q4_BROWSER||'chrome',headless:true,
  args:['--renderer-process-limit=1','--num-raster-threads=1','--disable-background-networking','--enable-unsafe-swiftshader']});
const summary={browser:browser.version(),source:process.env.Q4_CHECKOUT?'verified local checkout':'public HTTPS',widths:[],runs:[]};
export async function runBrowser(test){
try{
  const context=await browser.newContext({reducedMotion:'reduce',viewport:{width:1440,height:980},serviceWorkers:'block'});
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(35000);
  const tamper={on:false};
  await context.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin===base.origin||url.protocol==='blob:')return r.continue();
    for(const head of ['https://raw.githubusercontent.com/'+repo+'/'+sha+'/','https://cdn.jsdelivr.net/gh/'+repo+'@'+sha+'/']){
      if(!url.href.startsWith(head))continue;
      const key=url.href.slice(head.length);
      if(!Object.hasOwn(files,key))break;
      if(tamper.on)return r.fulfill({contentType:'text/plain',headers:{'Access-Control-Allow-Origin':'*'},body:'invalid'});
      if(!process.env.Q4_CHECKOUT)return r.continue();
      const path=resolve(process.env.Q4_CHECKOUT,key);
      return r.fulfill({contentType:'text/plain',headers:{'Access-Control-Allow-Origin':'*'},body:readFileSync(path)});
    }
    return r.abort();
  });
  page.on('pageerror',e=>errors.push(e.message));
  const bench=page.locator('.bench.q4');
  const el=selector=>bench.locator(selector);
  const status=async()=>bench.evaluate(n=>({...n.dataset,readout:n.querySelector('.q4-status').innerText,
    gap:n.querySelector('.q4-gap').innerText,call:n.querySelector('.exec-path').innerText}));
  const ready=async()=>{
    await page.waitForFunction(()=>{
      const e=document.querySelector('.bench.q4');
      return (e?.dataset.ready==='true'&&e.dataset.pending==='false')||e?.querySelector('.rv-wait small');
    },null,{timeout:80000});
    const why=await el('.rv-wait small').allTextContents();
    if(why.length)throw Error(why.join(' / '));
  };
  const click=async s=>{await el(s).click();await ready()};
  const pick=async(s,v)=>{await el(s).selectOption(String(v));await ready()};
  const photo=async name=>{
    if(!process.env.Q4_SCREEN)return;
    mkdirSync(process.env.Q4_SCREEN,{recursive:true});
    await page.waitForTimeout(160);
    await bench.screenshot({path:resolve(process.env.Q4_SCREEN,name+'.png')});
  };
  const go=async url=>{
    await page.goto(new URL(url,base).href,{waitUntil:'domcontentloaded'});await ready();
  };
  const snapshot=async(name,outcome,when)=>{
    const s=await status();
    assert.equal(s.outcome,outcome,name+' '+JSON.stringify(s));
    if(when!==undefined)assert.ok(Math.abs(Number(s.time)-when)<1e-5,s.time);
    const row={name,ms:+s.time,gates:+s.passes,outcome:s.outcome,stop:s.line,active:s.activeLine,gap:s.gap};
    summary.runs.push(row);console.log(name,JSON.stringify(row));
  };
  const sizes=async language=>{
    for(const width of [1440,1024,830,768,390,375,320]){
      await page.setViewportSize({width,height:930});
      await page.waitForTimeout(80);
      const result=await bench.evaluate(b=>{
        const widths=['.stage-head','.q4-actions','.q4-gates','.q4-motors','.q4-cam','.measure','.editor-head','.tools','.q4-bottom','.q4-lens'];
        const hud=b.querySelector('.q4-hud'),cam=b.querySelector('.q4-cam').getBoundingClientRect();
        const overlap=[...hud.children].some(n=>{const r=n.getBoundingClientRect();return r.top<cam.bottom&&r.left+n.scrollWidth>cam.left+1});
        const badLabels=[...b.querySelectorAll('.q4-gates button:not([hidden])')].some(n=>n.scrollWidth>n.clientWidth+2);
        const overflow=widths.filter(s=>{const e=b.querySelector(s);return e.scrollWidth>e.clientWidth+2});
        const canvas=b.querySelector('.q4-sky canvas');
        return {width:innerWidth,overflow,overlap,badLabels,screen:document.documentElement.scrollWidth,
          frame:[canvas.clientWidth,canvas.clientHeight],buffer:[canvas.width,canvas.height]};
      });
      console.log(language,width,result.frame,result.overflow);
      assert.equal(result.width,result.screen);
      assert.ok(result.frame.every(d=>d>200));
      summary.widths.push({language,...result});
      if([1440,830,375,320].includes(width))await photo(language+'-'+width);
    }
    await page.setViewportSize({width:1440,height:980});
  };

  await test({base,summary,page,bench,el,ready,go,click,pick,status,snapshot,photo,sizes,tamper,errors});
  assert.deepEqual(errors,[]);
  if(process.argv[3])writeFileSync(process.argv[3],JSON.stringify(summary,null,2)+'\n');
}finally{await browser.close()}
}
