// Compare the public worker with CPython on each decoded waveform. Reference
// checkpoints are fetched by this test alone, after the last worker stop.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {launch} from './server.mjs';

const work=resolve(process.argv[2]);
const read=f=>JSON.parse(readFileSync(resolve(work,f),'utf8'));
const cases=read('validation/expected.json'),additional=read('validation/custom.json');
assert.equal(cases.length,530);
assert.equal(additional.length,4);
const native=read('results/native.json');
await launch(work,async(page,url,browser)=>{
  await page.goto(url+'/empty');
  const info=await page.evaluate(async(hashes)=>{
    window.worker=new Worker('/lab/program-view/worker.js?v=dig1',{type:'module'});
    window.ask=msg=>new Promise((resolve,reject)=>{
      worker.onerror=e=>reject(Error(e.message));
      worker.onmessage=({data:d})=>d.type==='error'?reject(Error(d.why)):resolve(d);
      worker.postMessage(msg);
    });
    const {info}=await ask({type:'boot',id:'algodig'});
    window.decode=(await import('/lab/algodig/audio.js')).decode;
    window.verified=(await import('/lab/upstream.js')).verified;
    for(const [key,digest] of Object.entries(hashes))await verified(info.weights[key],digest);
    window.params=info.weights;
    window.seq=0;
    window.lines=info.files;
    return {python:info.python,numpy:info.numpy,scipy:info.scipy,
      weights:Object.values(info.weights).reduce((s,v)=>s+v.length,0)};
  },native.rowMajorHashes);
  assert.equal(info.weights,50224);
  const metrics={browser,...info,sha256:native.galleryWeightHash,holdout:0,correct:[0,0],
    fixed:0,broken:0,diagnostics:0,custom:0,stops:0,scores:0,rankMatches:0,winnerMatches:0,
    maxAbsScore:0,maxAbsReorderedWholeScore:0,maxInspectorDifference:0,rowMajorVerified:true,checkpoints:{},mismatches:[]};
  const records=[];
  for(const row of [...cases,...additional]){
    const observed=await page.evaluate(async({id,sha,sizes,reverse})=>{
      const bytes=await (await fetch('/test/'+id+'.wav')).arrayBuffer();
      const {mono,rate}=decode(new Uint8Array(await verified(bytes,sha)));
      const output=[];
      const maxError=(a,b)=>{
        if(a.length!==b.length)throw Error('Different lengths');
        let delta=0;
        for(let j=0;j<a.length;j++)delta=Math.max(delta,Math.abs(a[j]-b[j]));
        if(!Number.isFinite(delta))throw Error('Non-finite value');
        return delta;
      };
      for(const flip of reverse?[false,true]:[false]){
        const {batch:r}=await ask({type:'start',seq:++window.seq,payload:{mono,rate,reverse:flip},count:48});
        const last=r.at(-1),get=k=>r.find(e=>e.kind===k);
        if(r.length!==(flip?29:28)||!last.last||last.kind!=='pick')throw Error('Incomplete computation');
        for(const e of r){
          if(!lines[e.file]?.text.split('\n')[e.pos-1]?.trim()||!e.owner?.startsWith('infer'))
            throw Error('Broken trace at '+e.file+':'+e.pos);
        }
        const blocks=r.filter(e=>e.kind==='block');
        if(blocks.map(e=>e.start).join(',')!=='-1,0,8,16'||
           !blocks.every(e=>e.owner==='infer › pool › block'&&e.calls.some(c=>c.path===e.owner)))
          throw Error('Missing live pool call');
        if(!get('resample').calls.some(c=>c.path==='infer › resample_poly')||
           !get('power').calls.some(c=>c.path==='infer › describe › rfft')||
           !get('center').calls.some(c=>c.path==='infer › patches › reduced')||
           get('posterior').owner!=='infer › contributions')throw Error('Wrong call path');
        const probe={n:r.length,pick:[...last.data],a:[...get('a').data],b:[...get('b').data],errors:{}};
        probe.delta=0;
        for(const [matrix,features,k] of [['global_w','whole','a'],['time_w','regional','b']]){
          const vector=get(features).data;
          for(let c=0;c<10;c++){
            let sum=0;
            for(let j=0;j<vector.length;j++)sum+=params[matrix][j*10+c]*vector[j];
            if(!Number.isFinite(sum))throw Error('Weight inspector misaligned');
            probe.delta=Math.max(probe.delta,Math.abs(sum-probe[k][c]));
          }
        }
        if(!flip){
          const ref=new Float64Array(await (await fetch('/test/'+id+'.bin')).arrayBuffer());
          let offset=0;
          for(const [k,size] of Object.entries(sizes)){
            probe.errors[k]=maxError(get(k).data,ref.subarray(offset,offset+size));
            offset+=size;
          }
          if(offset!==ref.length||get('reverse'))throw Error('Incorrect reference or branch');
        }else{
          const x=get('contributions').data,z=get('reverse').data;
          for(let i=0;i<28;i++)
            if(maxError(x.subarray(i*984,(i+1)*984),z.subarray((27-i)*984,(28-i)*984))!==0)
              throw Error('Incorrect contribution reversal');
        }
        output.push(probe);
      }
      return output;
    },{id:row.id,sha:row.sha,sizes:row.sizes,reverse:!!row.reverse});
    const clip=row.id<=530;
    const [first,second]=observed;
    if(clip){
      metrics.holdout++;
      const [a,b]=first.pick.map(x=>x===row.label);
      metrics.correct[0]+=+a;metrics.correct[1]+=+b;
      metrics.fixed+=+(!a&&b);metrics.broken+=+(a&&!b);
      records.push([row.id,row.label,...first.pick].join(','));
    }else metrics.custom++;
    if(second){
      metrics.diagnostics++;
      metrics.maxAbsReorderedWholeScore=Math.max(metrics.maxAbsReorderedWholeScore,
        ...first.a.map((v,i)=>Math.abs(v-second.a[i])));
    }
    observed.forEach((test,j)=>{
      const ref=j?row.reverse:row;
      const rank=a=>a.map((_,i)=>i).sort((x,y)=>a[y]-a[x]).join(',');
      metrics.stops+=test.n;
      metrics.maxInspectorDifference=Math.max(metrics.maxInspectorDifference,test.delta);
      for(const [key,err] of Object.entries(test.errors)){
        const q=metrics.checkpoints[key]??={scalars:0,maxAbs:0};
        q.scalars+=row.sizes[key];q.maxAbs=Math.max(q.maxAbs,err);
      }
      for(const [i,name] of ['a','b'].entries()){
        metrics.scores+=10;
        const ok=ref.pick[i]===test.pick[i],ordered=rank(ref[name])===rank(test[name]);
        metrics.winnerMatches+=+ok;metrics.rankMatches+=+ordered;
        if(!ok||!ordered)metrics.mismatches.push({id:row.id,reverse:!!j,model:name,ok,ordered});
        metrics.maxAbsScore=Math.max(metrics.maxAbsScore,...ref[name].map((v,k)=>Math.abs(v-test[name][k])));
      }
    });
    if(metrics.holdout%100===0&&clip)console.log(metrics.holdout,'recordings',metrics.maxAbsScore,'max error');
  }
  await page.evaluate(()=>worker.terminate());
  console.log(JSON.stringify(metrics,null,2));
  writeFileSync(resolve(work,'results/results.json'),JSON.stringify(metrics,null,2)+'\n');
  writeFileSync(resolve(work,'results/predictions.csv'),['test_index,label,whole,regional',...records,''].join('\n'));
  assert.deepEqual(metrics.correct,[477,496]);
  assert.equal(metrics.fixed,23);assert.equal(metrics.broken,4);
  assert.equal(metrics.diagnostics,13);
  assert.equal(metrics.winnerMatches,2*(530+13+4));
  assert.equal(metrics.rankMatches,metrics.winnerMatches);
  assert.ok(metrics.maxAbsScore<1e-8);
  assert.ok(metrics.maxInspectorDifference<1e-10);
  for(const v of Object.values(metrics.checkpoints))assert.ok(v.maxAbs<1e-6);
  assert.ok(metrics.maxAbsReorderedWholeScore<1e-12);
});
