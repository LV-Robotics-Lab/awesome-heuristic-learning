// Regression for the regular dedicated worker with no QA hooks enabled.
// Feed it mode and seed only. Compare completed packets outside the worker.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const folder=process.argv[2];
if(!folder)throw Error('worker.mjs path-to-browser-output');
const data=fs.readFileSync(path.join(folder,'browser.jsonl'),'utf8').trim().split('\n').map(s=>JSON.parse(s));
const base=new URL(process.env.SITE||'http://127.0.0.1:4348/');
const launch={headless:true,args:['--renderer-process-limit=1','--num-raster-threads=1']};
if(process.env.HP_BROWSER)launch.channel=process.env.HP_BROWSER;
const browser=await chromium.launch(launch);
try{
  const page=await browser.newPage();
  await page.goto(new URL('lab/korimove/policy.py.txt',base).href);
  let count=0;
  for(const mode of [...new Set(data.map(x=>x.mode))]){
    const group=data.filter(x=>x.mode===mode);
    const records=await page.evaluate(async ({base,scene,mode,seeds})=>{
      const worker=new Worker(new URL('lab/worker.js',base),{type:'module'});
      const send=data=>new Promise((resolve,reject)=>{
        worker.onerror=e=>reject(Error(e.message));
        worker.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data);
        worker.postMessage(data);
      });
      const samples=[];
      try{
        for(const [i,seed] of seeds.entries()){
          const first=i===0?await send({action:'start',id:'kori-locomotion',zh:false,seed,options:{scene,rule:mode}}):
            await send({action:'reset',seed});
          if(first.line!==-1||first.time!=='0.000 s'||first.motion.step!==0||first.motion.seed!==seed)
            throw Error('Incorrect startup packet');
          const last=await send({action:'finish'});
          if(!last.finished||!last.done||last.motion.step!==1000||last.trace.seq!==1000||
              last.trace.ops.at(-1).line!==last.line||![...last.pos,...last.rot].every(Number.isFinite))
            throw Error('Incomplete finish packet');
          samples.push(last.motion.stats);
        }
      }finally{worker.terminate()}
      return samples;
    },{base:base.href,scene:'kori-'+group[0].kind,mode,seeds:group.map(x=>x.seed)});
    for(const [i,row] of group.entries()){
      const {start,...expected}=row.stats;
      assert.deepEqual(records[i],expected,'Worker mismatch for '+mode+' '+row.seed);
      count++;
    }
    console.log(mode,group.length,'worker runs agree');
  }
  assert.equal(count,data.length);
  console.log(browser.version(),count,'normal runs agree with the per-line test');
}finally{await browser.close()}
