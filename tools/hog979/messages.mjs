// Exercise the real gallery worker and JS ↔ Python boundary end to end.
// No test code is injected in the worker. The label is used only by this harness.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {open} from './server.mjs';

const base=resolve(process.argv[2]||'.');
const summary=JSON.parse(await readFile(resolve(base,'summary.json')));
const run=await open();
const {page,errors,site}=run;
try{
  await page.goto(site+'/empty.html');
  const results=await page.evaluate(async()=>{
    const {dataset}=await import('/lab/mnist/test-set.js');
    const worker=new Worker('/lab/hog979/worker.js',{type:'module'});
    const ask=msg=>new Promise((ok,no)=>{
      const timer=setTimeout(()=>no(Error('Worker timeout')),60000);
      worker.onerror=e=>{clearTimeout(timer);no(Error(e.message||'worker error'))};
      worker.onmessage=({data})=>{
        if(data.type==='progress')return;
        clearTimeout(timer);data.type==='error'?no(Error(data.detail)):ok(data);
      };
      worker.postMessage(msg);
    });
    try{
      const [loaded,{images,labels}]=await Promise.all([
        ask({type:'boot'}),dataset(new AbortController().signal)]);
      const expected=Object.keys(loaded.info.spans).join('|'),pred=new Uint8Array(labels.length);
      let correct=0,stops=0,paths;
      for(let i=0;i<labels.length;i++){
        const image=images.subarray(i*784,(i+1)*784);
        const {id,rows}=await ask({type:'start',id:i,count:23,image});
        if(i!==id||rows.map(e=>e.key).join('|')!==expected)throw Error('Incorrect sequence at '+i);
        const data=Object.fromEntries(rows.map(e=>[e.key,e.values]));
        if(!data.input.every((p,k)=>p===image[k])||data.input.length!==784)throw Error('Image mismatch '+i);
        if(data.features.length!==288||data.weights.length!==2880||data.scores.length!==10
          ||data.return[0]!==data.winner[0]||data.winner[0]!==data.scores.indexOf(Math.max(...data.scores)))
          throw Error('Inconsistent final state '+i);
        const key=JSON.stringify(Object.fromEntries(rows.map(e=>[e.key,e.calls])));
        paths??=key;if(paths!==key)throw Error('Call path changed at '+i);
        stops+=rows.length;
        pred[i]=data.return[0];
        if(pred[i]===labels[i])correct++;
        if((i+1)%1000===0)console.log('gallery worker',i+1);
      }
      return {pred:Array.from(pred),stops,correct,paths:JSON.parse(paths)};
    }finally{worker.terminate()}
  });
  const digest=createHash('sha256').update(Uint8Array.from(results.pred)).digest('hex');
  assert.deepEqual(errors,[]);
  assert.equal(results.stops,230000);
  assert.equal(digest,summary.prediction_sha256);
  assert.deepEqual(results.paths,summary.chrome.calls);
  const report={chrome:run.version,inputs:results.pred.length,stops:results.stops,
    correct:results.correct,prediction_sha256:digest};
  console.log(JSON.stringify(report));
  await writeFile(resolve(base,'messages.json'),JSON.stringify(report,null,2)+'\n');
}finally{await run.close()}
