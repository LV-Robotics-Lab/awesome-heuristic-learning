import {browserRun} from './serve.mjs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
const project=process.argv[2];
if(!project)throw Error('Pass the local heuristic-duck checkout');
const specs=process.argv.length>3?process.argv.slice(3):['normal.200004','hard.200017','blind.200000'];
const cases=specs.map(p=>JSON.parse(execFileSync(process.env.PYTHON||'python',
   ['-B',join(import.meta.dirname,'reference.py'),project,...p.split('.')],{encoding:'utf8',maxBuffer:8*1024*1024})));
await browserRun(async(page,base,version)=>{
  const data=await page.evaluate(async ({base,cases})=>{
    const src=`
      onmessage=async ({data:chs})=>{
        try{
          const {engine}=await import('${base}/lab/microduck-boogie/engine.js');
          const {files}=await import('${base}/lab/microduck-repair/assets.js');
          const m=new Map();
          for(const name of files)m.set(name,await (await fetch('${base}/assets/'+name)).arrayBuffer());
          const test=await engine(m);
          const results=[];
          for(const {seed,mode,rows,fell} of chs){
            test.reset(seed,mode);
            let frame;
            const records=[];
            do{
              frame=test.advance(1,true);
              const {tick,visits:v,qpos,ctrl,action}=frame;
              let ref=rows[tick-1];
              if(!ref)continue;
              const actual=[v[0][3],action,qpos,ctrl];
              if(mode==='blind')actual[0].fill(0,0,6);
              const diff=actual.map((obs,j)=>Math.max(...obs.map((x,k)=>Math.abs(x-ref[j][k]))));
              records.push(diff);
            }while(!frame.done);
            const first=eps=>Array.from({length:4},(_,i)=>records.findIndex(x=>x[i]>eps)+1);
            results.push({seed,mode,native:[rows.length,fell],browser:[frame.tick,frame.fell],first:[0,1e-12,1e-8,1e-6,1e-3,.01,.1,1].map(x=>[x,...first(x)])});
          }
          postMessage(results);
        }catch(e){postMessage({error:e.stack||e.message})}
      }
    `;
    const w=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})),{type:'module'});
    return new Promise((resolve,reject)=>{
      w.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data);
      w.onerror=e=>reject(Error(e.message));
      w.postMessage(cases);
    });
  },{base,cases});
  console.log('Chrome',version);
  console.log('Terminal tick and fall flag per runtime. Each row gives the first 1-based tick where a maximum absolute error exceeds the tolerance. 0 means never within the common prefix.');
  for(const {seed,mode,native,browser,first} of data){
    console.log({seed,mode,native,browser});
    console.table(first.map(([tolerance,observations,offsets,qpos,torques])=>({tolerance,observations,offsets,qpos,torques})));
  }
});
