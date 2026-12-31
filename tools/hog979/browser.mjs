import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {open} from './server.mjs';

const path=resolve(process.argv[2]),output=resolve(process.argv[3]||path);
const get=name=>readFile(resolve(path,name));
const stats=JSON.parse(await get('native.json')),labels=await get('labels.u8');
const a=new Float64Array(Uint8Array.from(await get('native.f64')).buffer);
const size=301,n=stats.count;
assert.equal(n,10000);
assert.equal(a.length,n*size);
assert.equal(labels.length,n);
const app=await open();
const {page,site}=app;
const b=new Float64Array(n*size);
let row=0,result;
try{
  await page.goto(site+'/empty.html');
  await page.exposeFunction('accept',text=>{
    const block=new Float64Array(Uint8Array.from(Buffer.from(text,'base64')).buffer);
    assert.equal(block.length%size,0);b.set(block,row*size);row+=block.length/size;
    if(row%1000===0)console.log('Chrome',row);
  });
  result=await page.evaluate(async()=>{
    const {dataset}=await import('/lab/mnist/test-set.js');
    const w=new Worker('/test-worker.js',{type:'module'});
    const ask=msg=>new Promise((ok,no)=>{
      const h=setTimeout(()=>no(Error('Chrome worker timeout')),90000);
      w.onmessage=({data})=>{clearTimeout(h);data.why?no(Error(data.why)):ok(data)};
      w.onerror=e=>{clearTimeout(h);no(Error(e.message||'worker failed'))};
      w.postMessage(msg);
    });
    try{
      const [{images,labels},{loaded}]=await Promise.all([dataset(new AbortController().signal),ask({mode:'boot'})]);
      for(let i=0;i<10000;i+=100){
        const {rows}=await ask({pixels:images.slice(784*i,784*(i+100))});
        await window.accept(rows.toBase64());
      }
      const {done}=await ask({mode:'done'});
      return {loaded,labels:labels.toBase64(),done};
    }finally{w.terminate()}
  });
  assert.deepEqual(app.errors,[]);
}finally{await app.close()}
assert.equal(row,n);
assert.deepEqual(Buffer.from(result.labels,'base64'),labels);
const chrome=result.done;
assert.equal(chrome.count,n);
assert.equal(stats.weights_sha256,chrome.weights_sha256);
assert.equal(stats.ordinals_sha256,chrome.ordinals_sha256);
const pathCalls=x=>Object.values(x).flat().map(s=>s.split('.').at(-1));
assert.deepEqual(pathCalls(chrome.calls),pathCalls(stats.calls));
const cuts=[[2,3],[3,291],[291,301]],maxAbs=[0,0,0],mismatches=[],errors=[],predictions=new Uint8Array(n);
let csv='index,label,native,native_step,chrome,chrome_step,runner_up,chrome_margin,max_abs_score_diff\n';
for(let i=0;i<n;i++){
  const k=i*size,observed=b[k];
  predictions[i]=observed;
  if(a[k]!==a[k+1]||observed!==b[k+1]||observed!==a[k])mismatches.push(i);
  if(observed!==labels[i])errors.push(i);
  const delta=cuts.map(([lo,hi],j)=>{
    let d=0;
    for(let m=lo;m<hi;m++)d=Math.max(d,Math.abs(b[k+m]-a[k+m]));
    assert(Number.isFinite(d));
    maxAbs[j]=Math.max(maxAbs[j],d);
    return d;
  });
  const scores=b.subarray(k+291,k+301);
  const [winner,other]=Array.from(scores.keys()).sort((x,y)=>scores[y]-scores[x]);
  assert.equal(winner,observed);
  csv+=[i,labels[i],a[k],a[k+1],observed,b[k+1],other,(scores[winner]-scores[other]).toFixed(9),delta[2].toExponential(4)].join(',')+'\n';
}
const report={...stats,chrome:{...chrome,runtime:app.version,source:result.loaded,
  correct:n-errors.length,prediction_sha256:createHash('sha256').update(predictions).digest('hex')},
  native_chrome_disagreements:mismatches,max_abs_difference:{shear:maxAbs[0],feature:maxAbs[1],score:maxAbs[2]}};
await mkdir(output,{recursive:true});
await writeFile(resolve(output,'summary.json'),JSON.stringify(report,null,2)+'\n');
await writeFile(resolve(output,'results.csv'),csv);
console.log(report.chrome,report.max_abs_difference,'differences',mismatches.length,'first misses',errors.slice(0,10));
assert.deepEqual(mismatches,[]);assert.deepEqual(stats.author_differences,[]);
assert.equal(report.chrome.prediction_sha256,stats.prediction_sha256);
assert(maxAbs.every(x=>x<1e-10));
