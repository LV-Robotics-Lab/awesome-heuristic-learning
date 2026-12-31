import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {launch} from './server.mjs';

const work=resolve(process.argv[2]||'validation');
const count=Number(process.argv[3]||1534);
assert(Number.isInteger(count)&&count>0&&count<=1534);

async function compare(base,limit){
  // This is a fresh Web Worker in Chrome. It imports the live engine. There
  // is no special scoring function in production for these cross-checks.
  const {init}=await import(base+'/lab/exoplanet/engine.js');
  const {catalogue}=await import(base+'/lab/exoplanet/assets.js');
  const signal=new AbortController().signal;
  const stars=await catalogue(signal);
  const driver=await init(signal);
  const ref=await (await fetch(base+'/test/trace.json')).json();
  const {python,numpy}=driver.info;
  const out={test:ref.test,native:ref.runtime,web:{python,numpy},models:[]};
  const fail=(ok,why)=>{if(!ok)throw Error(why)};
  const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
    x=>x.toString(16).padStart(2,'0')).join('');
  for(const refModel of ref.models){
    const size=refModel.size;
    const gold=new Float64Array(await (await fetch(base+'/test/'+size+'.bin')).arrayBuffer());
    const lines=refModel.steps.map(step=>({
      pos:step.pos,n:step.n,dtype:step.dtype,calls:step.calls.length,
      paths:JSON.stringify(step.calls.map(x=>x.join(' › '))),
      exact:0,values:0,maxAbs:0
    }));
    const predictions=new Uint8Array(limit),pos=[],neg=[];
    let tp=0,tn=0,fp=0,fn=0,off=0,outputs=0,events=0,calls=0,exact=0,finite=0,first=null;
    let near=null,nonfinite=[],worst=null;
    let maxScore=0;
    for(let i=0;i<limit;i++){
      const {id,light,label}=stars[i];
      let j=0;
      let end;
      for(const e of driver.run({size,light})){
        const line=lines[j++];
        const runtime=e.calls.flatMap(c=>Array(c.n).fill(c.path));
        fail(line.pos===e.pos&&line.n===e.numbers.length&&line.dtype===e.dtype,
          'Unexpected output '+id+' '+e.pos+' '+size+' '+e.dtype+' '+line.dtype);
        fail(JSON.stringify(runtime)===line.paths,
          'Call mismatch '+size+' '+e.pos+' '+JSON.stringify(runtime)+' '+line.paths);
        calls+=line.calls;
        events++;
        for(let a=0;a<e.numbers.length;a++){
          const x=e.numbers[a],expected=gold[off++];
          outputs++;line.values++;
          const ok=x===expected||Number.isNaN(x)&&Number.isNaN(expected);
          if(ok){exact++;line.exact++}
          if(!Number.isFinite(expected)||!Number.isFinite(x)){
            fail(ok,'Non-finite mismatch '+id+' '+e.pos);
            continue;
          }
          finite++;
          if(!ok){
            const gap=Math.abs(x-expected);
            if(!first)first={id,pos:e.pos,index:a,native:expected,web:x};
            if(gap>line.maxAbs)line.maxAbs=gap;
            if(e.last&&a===1&&gap>maxScore){
              maxScore=gap;worst={id,native:expected,web:x};
            }
          }
        }
        if(e.last){
          fail(e.pred===!!gold[off-2]&&e.checked&&e.numbers[0]===Number(e.pred),
            'Decision mismatch '+id+' '+size);
          const x=e.numbers[1];
          const rank=Number.isFinite(x)?x:x===Infinity?1e12:0;
          fail(e.rank===rank,'Rank treatment mismatch '+id);
          if(!Number.isFinite(x)){
            nonfinite.push({id,raw:Number.isNaN(x)?'nan':x===Infinity?'inf':'-inf',
                            pred:e.pred,rank:e.rank});
          }else if(!near||Math.abs(x-e.threshold)<near.margin)
            near={id,score:x,margin:Math.abs(x-e.threshold)};
          predictions[i]=e.pred;
          if(label){pos.push(e.rank);if(e.pred)tp++;else fn++}
          else{neg.push(e.rank);if(e.pred)fp++;else tn++}
          end=e;
        }
      }
      fail(end?.last&&j===lines.length,'Incomplete trace '+id);
      if(i<2||!Number.isFinite(end.numbers[1])){
        const result=driver.check({light,request:i}).results.find(m=>m.size===size);
        fail(result.pred===end.pred&&result.rank===end.rank,'Direct comparison '+id);
      }
    }
    let auc=0;
    for(const a of pos)for(const b of neg)auc+=a>b?1:a===b?.5:0;
    const metrics={tp,fp,fn,tn,f1:2*tp/(2*tp+fp+fn),acc:(tp+tn)/limit,auc:auc/(pos.length*neg.length)};
    const digest=await sha(predictions);
    if(limit===refModel.stars){
      fail(off===gold.length&&digest===refModel.predictions,'Prediction digest '+size);
      for(const k of ['tp','fp','fn','tn','f1','acc','auc'])fail(metrics[k]===refModel.metrics[k],k+' mismatch');
      fail(nonfinite.length===refModel.nonfinite.length&&nonfinite.every((r,i)=>r.id===refModel.nonfinite[i].id),
        'Nonfinite stars changed');
    }
    for(const line of lines)delete line.paths;
    const item={size,stars:limit,predictions:digest,metrics,native:refModel.metrics,
      events,calls,outputs,finite,exact,first,nonfinite,maxScore,worst,near,lines};
    postMessage({progress:[size,metrics,exact,outputs,maxScore]});
    out.models.push(item);
  }
  return out;
}

await launch(work,async(page,base,version)=>{
  page.on('console',msg=>console.log(msg.text()));
  await page.goto(base+'/empty');
  const result=await page.evaluate(({source,base,count})=>new Promise((ok,reject)=>{
    const script='('+source+')('+JSON.stringify(base)+','+count+').then(value=>postMessage({value}),'+
      'err=>postMessage({error:String(err.stack||err)}));';
    const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
    const worker=new Worker(url,{type:'module'});
    worker.onerror=e=>{reject(Error(e.message));worker.terminate()};
    worker.onmessage=({data})=>{
      if(data.progress){console.log(JSON.stringify(data.progress));return}
      worker.terminate();URL.revokeObjectURL(url);
      if(data.error)reject(Error(data.error));else ok(data.value);
    };
  }),{source:compare.toString(),base,count});
  result.chrome=version;
  assert.equal(result.models.length,4);
  writeFileSync(resolve(work,count===1534?'browser.json':'sample.json'),JSON.stringify(result,null,2)+'\n');
});
