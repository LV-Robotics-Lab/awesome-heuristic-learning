import {createRequire} from 'node:module';
import {writeFileSync,appendFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
const base=process.argv[2]||'http://127.0.0.1:8000/';
const out=process.argv[3],quick=process.argv.includes('--quick');
if(out)writeFileSync(out,'',{flag:'wx'});
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--disable-component-update','--no-first-run','--disable-sync',
  '--renderer-process-limit=1','--num-raster-threads=1'
]});
try{
  console.log('Chrome '+browser.version());
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e.message));
  page.on('response',r=>{if(r.status()>=400)console.error(r.status(),r.url())});
  await page.route('**/tools/adroit/blank.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto(new URL('tools/adroit/blank.html',base).href);
  let n=0;
  await page.exposeFunction('record',r=>{
    if(out)appendFileSync(out,JSON.stringify(r)+'\n');
    if(quick||(++n)%16===0)console.log(r.task,r.mode,r.seed,r.first,r.success_steps,r.last,r.return,r.fingers);
  });
  const pulse=process.argv.includes('--pulse');
  for(const task of pulse?['hammer']:['relocate','hammer']){
    await page.evaluate(async ({task,quick,pulse})=>{
      await new Promise((resolve,reject)=>{
        const w=new Worker('./probe.mjs',{type:'module'});
        let pending=Promise.resolve();
        w.onerror=e=>reject(Error(e.message));
        w.onmessage=({data})=>{
          if(data.error){w.terminate();reject(Error(data.error+'\n'+data.stack))}
          else if(data.done){w.terminate();resolve(pending)}
          else pending=pending.then(()=>window.record(data));
        };
        w.postMessage({task,quick,pulse});
      });
    },{task,quick,pulse});
  }
}finally{await browser.close()}
