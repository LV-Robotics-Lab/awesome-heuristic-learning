// Node + Chrome. Example from the repo root with tools/preview.mjs running
// node tools/g1-tennis/bench.mjs http://127.0.0.1:4295/ /tmp/tennis.jsonl
import {createRequire} from 'node:module';
import {readFileSync,existsSync,appendFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const [, ,host,output,run='simd']=process.argv;
if(!host||!output) throw Error('Specify the site URL and an output .jsonl');
const key=d=>[d.variant,d.mode,d.seed].join('/');
const done=new Set();
if(existsSync(output))for(const row of readFileSync(output,'utf8').trim().split('\n')){
  if(!row)continue;
  const r=JSON.parse(row);
  if(r.core!==run)throw Error('Different solver in '+output);
  done.add(key(r));
}
const browser=await chromium.launch({channel:process.env.HP_BROWSER||'chrome',headless:true,
  args:['--enable-unsafe-swiftshader','--renderer-process-limit=2','--num-raster-threads=1']});
try{
  const page=await browser.newPage();
  await page.goto(new URL('lab/g1-tennis/dual.json',host).href);
  await page.evaluate(scalar=>{
    const blob=new Blob([`import {prepare} from '${new URL('core.js',location.href)}';
      let api;
      self.onmessage=async({data:o})=>{
        try{
          api??=await prepare(${scalar});
          const b=await api.reset(o);
          const f=api.py.globals.get('examine');
          try{
            const {st,t,result}=JSON.parse(f(b.max));
            if(!result)throw Error('Missing grade');
            self.postMessage({...o,core:api.core,st,t,result});
          }finally{f.destroy()}
        }catch(e){self.postMessage({error:String(e.stack||e)})}
      };`],{type:'text/javascript'});
    const w=new Worker(URL.createObjectURL(blob),{type:'module'});
    window.run=o=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('No response')),240000);
      w.onmessage=({data})=>{clearTimeout(timer); if(data.error)reject(Error(data.error));else resolve(data)};
      w.onerror=e=>reject(Error(e.message));
      w.postMessage(o);
    });
  },run==='solver');
  for(const [mode,start,n] of [['dual',5000,50],['single',4000,100],['backhand',4200,24],['fast',4300,24]]){
    for(const variant of ['compact','precision','readable']){
      for(let seed=start;seed<start+n;seed++){
        const o={mode,variant,seed};
        if(done.has(key(o)))continue;
        while(existsSync(join(dirname(output),'batch.pause')))await new Promise(r=>setTimeout(r,750));
        const r=await page.evaluate(o=>window.run(o),o);
        if(r.core!==run)throw Error('Unavailable '+run+'; selected '+r.core);
        appendFileSync(output,JSON.stringify(r)+'\n');
        console.log(key(o),r.st,r.result.rally_hits??r.result.metrics.SR,r.result.end_reason??r.result.passed);
      }
    }
  }
}finally{await browser.close()}
