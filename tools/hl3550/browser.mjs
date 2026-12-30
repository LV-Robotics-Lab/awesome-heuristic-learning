// Serial evaluation of the same module, Python and solver as the interactive page.
import {start} from './chrome.mjs';
const root=new URL(process.argv[2]||'http://127.0.0.1:8000/');
if(!['127.0.0.1','[::1]','localhost'].includes(root.hostname))throw Error('Loopback only');
const seeds=process.argv.slice(3).map(Number);
if(!seeds.length)for(let i=10000;i<10200;i++)seeds.push(i);
if(new Set(seeds).size!==seeds.length||
   seeds.some(k=>!(Number.isInteger(k)&&(k>=10000&&k<10200||k>=0&&k<100))))throw Error('Seed range');
const jobs=[];
for(let task=0;task<5;task++)for(let mode=0;mode<=1;mode++)for(const seed of seeds)jobs.push([task,mode,seed]);
const browser=await start();
try{
  const page=await browser.newPage();
  await page.route('**/*',route=>route.request().url().startsWith(root.origin+'/')?route.continue():route.abort());
  const emit=r=>console.log(JSON.stringify(r));
  page.on('pageerror',e=>console.error(e));
  await page.exposeFunction('emit',emit);
  await page.goto(new URL('tools/hl3550/blank.html',root).href);
  emit({browser:browser.version(),total:jobs.length});
  for(let i=0;i<jobs.length;i+=100){
    await page.evaluate(list=>new Promise((resolve,reject)=>{
      const worker=new Worker('./probe.mjs',{type:'module'});
      let timeout;
      function finish(err){
        clearTimeout(timeout);worker.terminate();if(err)reject(Error(err));else resolve();
      }
      function arm(){clearTimeout(timeout);timeout=setTimeout(()=>finish('Worker timeout'),90000)}
      let pending=Promise.resolve();
      worker.onmessage=({data})=>{
        if(data.error||data.done){pending.then(()=>finish(data.error),finish);return}
        pending=pending.then(()=>globalThis.emit(data));
        arm();
      };
      worker.onerror=e=>finish(e.message);
      arm();worker.postMessage(list);
    }),jobs.slice(i,i+100));
  }
}finally{await browser.close()}
