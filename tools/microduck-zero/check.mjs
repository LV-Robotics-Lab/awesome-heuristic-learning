// Usage: node check.mjs SOURCE AUDIT OUTPUT.json [--software] [case ...]
import {local} from './local.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const [source,folder,out,...args]=process.argv.slice(2);
const options=args.filter(a=>a.startsWith('--'));
const only=args.filter(a=>!a.startsWith('--'));
const read=key=>JSON.parse(readFileSync(join(folder,key+'.json')));
const {config,records}=read('native');
const published=read('published');
const names=only.length?only:Object.keys(records);
const {page,close,errors,version}=await local([
  fileURLToPath(new URL('./',import.meta.url)),resolve(folder),resolve(source,'model/assets')
]);
const mismatches=(a,b)=>Object.fromEntries(Object.entries(a)
  .filter(([k,v])=>v!==b[k]).map(([k,v])=>[k,typeof v==='number'&&typeof b[k]==='number'?Math.abs(v-b[k]):[v,b[k]]]));
try {
  const ask=cmd=>page.evaluate(message=>new Promise((done,reject)=>{
    const w=window.engineWorker??=new Worker('/private/browser.mjs',{type:'module'});
    w.onmessage=({data})=>data.error?reject(Error(data.error)):done(data.result);
    w.onerror=ev=>reject(Error(ev.message));
    w.postMessage(message);
  }),cmd);
  const engine=await ask({software:options.includes('--software')});
  const report={native:config,chrome:version,engine,coverage:{},trials:{}};
  console.log(engine);
  const clock=Date.now();
  for(const [i,name] of names.entries()){
    const ref=records[name],official=published[name];
    assert(ref,name);
    const {coverage,...live}=await ask({name});
    for(const [k,v] of Object.entries(coverage))report.coverage[k]=(report.coverage[k]||0)+v;
    const check={nativeHash:ref.f32,frameMatch:ref.f32===live.f32,fullMatch:ref.f64===live.f64,
      steps:live.n===ref.n,status:live.result.passed===ref.result.passed&&live.result.fell===ref.result.fell,
      metricDelta:mismatches(live.result,ref.result)};
    if(official){
      check.receipt=ref.f32===official.f32;
      check.exactScore=!Object.keys(mismatches(ref.result,official.result)).length;
    }
    report.trials[name]={...live,...check};
    if(only.length || i%25===0 || !check.frameMatch || !check.status)
      console.log(i+1,name,live.n,check.frameMatch,check.status,Object.keys(live.mismatch).join(','),
        'elapsed',Math.round((Date.now()-clock)/1000));
    if(i%100===0)writeFileSync(out,JSON.stringify(report)+'\n');
  }
  assert(!errors.length,'page errors');
  writeFileSync(out,JSON.stringify(report)+'\n');
  const all=Object.values(report.trials),count=f=>all.filter(f).length;
  console.log({n:all.length,frames:all.reduce((s,t)=>s+t.n,0),hash:count(t=>t.frameMatch),full:count(t=>t.fullMatch),
    receipt:count(t=>t.receipt),passedAndFell:count(t=>t.status),packets:count(t=>!t.packets.different&&!t.packets.states)});
}finally{await close()}
