// Use one headless browser and a single serial worker. No other site assets
// or examples are executed. Send results to stdout as JSON Lines.
import {start} from './chrome.mjs';
const root=new URL(process.argv[2]||'http://127.0.0.1:8000/');
if(!['localhost','127.0.0.1','[::1]'].includes(root.hostname))throw Error('Loopback only');
const seeds=process.argv.slice(3).map(Number);
if(!seeds.length)for(let i=0;i<200;i++)seeds.push(70000+i);
if(!seeds.every(k=>Number.isInteger(k)&&k>=70000&&k<70200)||new Set(seeds).size!==seeds.length)
  throw Error('Supply distinct held-out seeds');
const browser=await start();
try{
  const page=await browser.newPage();
  await page.route('**/*',route=>{
    const url=route.request().url();
    return url.startsWith(root.origin+'/')?route.continue():route.abort();
  });
  const log=value=>console.log(JSON.stringify(value));
  page.on('pageerror',e=>console.error(e));
  await page.exposeFunction('emit',log);
  await page.goto(new URL('tools/jepa3d/blank.html',root).href);
  log({browser:browser.version(),seeds:seeds.length});
  for(let i=0;i<seeds.length;i+=16){
    await page.evaluate(list=>new Promise((resolve,reject)=>{
      const w=new Worker('./probe.mjs',{type:'module'});
      let guard;
      function stop(error){
        clearTimeout(guard);w.terminate();
        if(error)reject(Error(error));else resolve();
      }
      function arm(){clearTimeout(guard);guard=setTimeout(()=>stop('A trial exceeded three minutes'),180000)}
      w.onmessage=async({data})=>{
        if(data.error||data.done){stop(data.error);return}
        await globalThis.emit(data);
        arm();
      };
      w.onerror=e=>stop(e.message);
      arm();w.postMessage({seeds:list});
    }),seeds.slice(i,i+16));
  }
}finally{await browser.close()}
