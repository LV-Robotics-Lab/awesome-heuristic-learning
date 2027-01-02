import {start} from '../nero/chrome.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
const browser=await start();
try{
  const p=await browser.newPage();
  p.on('pageerror',e=>console.error('page error',e.message.slice(0,200)));
  p.on('console',m=>m.type()==='error'&&console.warn(m.text().slice(0,300)));
  const home=process.env.BASE||'http://127.0.0.1:4322/';
  const root=new URL('lab/hl-lab-parking/',home).href;
  await p.goto(root+'starts.js',{waitUntil:'domcontentloaded'});
  if(process.env.ZIP)await p.route('**/sessions/chrono_parallel_parking/*.zip*',route=>route.fulfill({
    headers:{'Access-Control-Allow-Origin':'*'},path:process.env.ZIP,contentType:'application/zip'}));
  const native=JSON.parse(readFileSync('native.json'));
  await p.evaluate(async root=>{
    const src=`
      import {build} from '${root}engine.js';
      import {download} from '${root}archive.js';
      import {starts} from '${root}starts.js';
      let sim;
      self.onmessage=async({data})=>{
        try{
          if(!sim){
            sim=await build(await download(new AbortController().signal));
            self.postMessage({ok:1});return;
          }
          const {id,version}=data;
          const begin=performance.now();
          const initial=sim.reset({version,pose:starts[id].pose});
          let end,steps=0,ticks=0,wheel=0;
          do{
            end=sim.next();steps+=end.steps;ticks++;
            wheel=Math.max(wheel,Math.abs(end.snapshot.bodies[14]));
            if(ticks>1800)throw Error('exceeded task horizon');
          }while(end.snapshot.status==='running'&&!end.failure);
          const {state,status,hold,shifts}=end.snapshot;
          self.postMessage({status,steps,ticks,shifts,hold,initial:initial.state,end:state,
            quality:end.quality,wheel,failure:end.failure,wall:(performance.now()-begin)/1000});
        }catch(e){self.postMessage({error:e.stack||String(e)})}
      };
    `;
    const worker=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})),{type:'module'});
    window.go=payload=>new Promise((ok,no)=>{
      worker.onerror=e=>no(Error(e.message||'worker failed'));
      worker.onmessage=({data})=>data.error?no(Error(data.error)):ok(data);
      worker.postMessage(payload);
    });
    await go({});
  },root);
  const subset=process.argv.slice(2),out=[];
  for(const id of (subset.length?subset:Object.keys(native))){
    for(const version of (process.env.PAIR||['70000','80000'].includes(id)?['final','first']:['final'])){
      const r=await p.evaluate(config=>go(config),{version,id});
      console.log(id,version,r.status,r.ticks,r.quality?.score,r.wall,r.initial.slice(0,2));
      out.push({id,version,native:version==='final'?native[id]:undefined,browser:r});
      writeFileSync(process.env.OUT||'results.json',JSON.stringify(out,null,2)+'\n');
    }
  }
}finally{await browser.close()}
