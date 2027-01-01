import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {browserRun} from './serve.mjs';

const ref=JSON.parse(readFileSync(process.argv[2],'utf8'));
const digest=values=>createHash('sha256').update(Uint8Array.from(values,n=>n+1)).digest('hex');
const maxError=(ns,other)=>Math.max(...ns.map((v,i)=>Math.abs(v-other[i])));
await browserRun(async(page,base,version)=>{
  const result=await page.evaluate(async()=>{
    const worker=new Worker('/lab/ethanol-window/worker.js',{type:'module'});
    return await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Timed out waiting for spectra')),30000);
      worker.onerror=e=>reject(Error(e.message));
      worker.onmessage=({data:d})=>{
        if(d.type==='error')return reject(Error(d.why));
        if(d.type==='ready')return worker.postMessage({type:'start',seq:1,count:64,payload:{i:0}});
        const batch=d.batch,last=batch.at(-1);
        const data=k=>batch.find(e=>e.pos===k).data;
        const chunks=batch.filter(e=>e.pos===8);
        const w=data(6).w,mean=data(3).mean,raw=data(1).raw;
        const terms=chunks.flatMap(r=>[...r.data.terms]);
        const actual=terms.map((v,i)=>(raw[i+1200]-mean[i])*w[i]);
        const checksumOK=terms.every((v,i)=>v===actual[i]);
        if(!last.last||!last.data.hashMatch||!checksumOK)return reject(Error('Trace mismatch'));
        const v=last.data;
        clearTimeout(timer);worker.terminate();
        resolve({estimated:Array.from(v.predicted),pred:[...v.pred],truth:[...v.truths],
          alpha:data(4).alpha,bias:data(7).bias,weights:[...w],hits:v.correct,
          operations:batch.length,counts:chunks.length,effects:terms.length,
          cumulative:chunks.at(-1).data.sum,paths:batch.map(x=>x.calls).flat()});
      };
      worker.postMessage({type:'boot'});
    });
  });
  assert.deepEqual(result.pred,ref.labels);
  assert.deepEqual(result.truth,ref.truth);
  assert.equal(result.hits,479);
  assert.equal(result.counts,47);
  assert.equal(result.operations,57);
  assert.equal(result.effects,470);
  assert.equal(digest(result.pred),'2393d041ddae4dd85059a75a1909f307c4e831306a34e9bdd8f1e24586df5b6b');
  assert.equal(result.paths.filter(a=>a.path.endsWith(' › crop')).reduce((n,r)=>n+r.n,0),1004);
  assert.equal(result.paths.filter(a=>a.path.endsWith(' › classify')).at(-1).n,500);
  const absoluteDifferences={
    penalty:Math.abs(result.alpha-ref.penalty),
    intercept:Math.abs(result.bias-ref.intercept),
    maxCoefficient:maxError(result.weights,ref.weights),
    maxEstimateInPercentagePoints:maxError(result.estimated,ref.estimates),
    centeredSumVsDirectFirstScan:Math.abs(result.cumulative-result.estimated[0])
  };
  assert(Object.values(absoluteDifferences).every(x=>x<1e-7));
  console.log(JSON.stringify({
    version,method:'R05_02',source:'439c94b1b1b794add5d1607d347da0983bfa5d5f',
    train:504,test:500,fitLabels:'training split only',
    channels:[1200,1669],weights:result.weights.length,penalty:result.alpha,intercept:result.bias,
    matches:result.pred.length,correct:result.hits,predictionsOneBasedSha256:digest(result.pred),
    firstScan:{truth:ref.truth[0],predicted:result.pred[0],estimated:result.estimated[0],
      operations:result.operations,termsMatched:result.effects,groups:result.counts},
    absoluteDifferences,
    wrongTestRowsOneBased:result.pred.flatMap((p,i)=>p===result.truth[i]?[]:[i+1])
  },null,2));
});
