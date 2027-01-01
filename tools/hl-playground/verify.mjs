// node tools/hl-playground/verify.mjs CHECKOUT http://127.0.0.1:4306/ OUTPUT
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {archive,hash,pin,sets} from './locks.mjs';
import {local} from './chrome.mjs';

const [checkout,url,output]=process.argv.slice(2);
assert(output,'Provide the upstream tree, loopback preview and output folder');
const arc=archive(checkout);
for(const file of ['HL-Evaluation-C/evaluate.mjs',arc.paths.engine])arc.file(file);
const {evaluate}=await import(pathToFileURL(join(arc.root,'HL-Evaluation-C/evaluate.mjs')).href);
const {summary,compare}=await import(pathToFileURL(join(arc.root,arc.paths.engine)).href);
const programs=Object.fromEntries(Object.entries(arc.paths).map(([key,path])=>[key,arc.file(path).toString()]));
const phases=['D','E','F'],metrics=['reason','pass','time','progress','eta','rms','peak','smooth','saturationSeconds','steps'];
const body=m=>metrics.map(k=>m[k]);
const name=(id,key)=>id+'/'+key;
const data=new Map(),published=new Map(),report={pin,node:process.version,chrome:null,sets:{}};
function author(set,key){
  if(set==='D'){
    if(key==='V0'||key==='P1')return arc.json('HL-Learner-D/baseline.json').runs.filter(r=>r.versionId===key);
    const feedback=arc.json('HL-Learner-D/feedback'+key.slice(1)+'.json');
    assert.equal(feedback.v,key);
    return feedback.runs;
  }
  const folder=set==='E'?'HL-Evaluation-E/':'HL-Evaluation-F/secret/';
  const rows=arc.file(folder+key+'.jsonl').toString().trimEnd().split('\n');
  return rows.map(line=>JSON.parse(line));
}
function checkTable(set){
  if(set==='D')return;
  const csv=arc.file('HL-Evaluation-'+set+'/明细.csv').toString().trimEnd().split(/\r?\n/).slice(1);
  for(const row of csv){
    const [id,,key,reason,...raw]=row.split(',');
    const [time,progress,eta,rms,peak,smooth,saturationSeconds]=raw.map(s=>s===''?null:Number(s));
    published.set(name(id,key),{reason,time,progress,eta,rms,peak,smooth,saturationSeconds});
  }
  assert.equal(csv.length,arc.groups[set].length*100);
}
for(const set of phases){
  const scenes=arc.json(sets[set]);
  checkTable(set);
  for(const key of arc.groups[set]){
    // One fresh vm context per scenario, called by the original evaluate.mjs.
    // Neither recorded commands nor original placements of the car after t=0 enter evaluate.
    const source=programs[key];
    const results=evaluate(scenes,source,key,true);
    const ref=author(set,key);
    assert.equal(ref.length,results.length);
    results.forEach((result,i)=>{
      const id=name(result.scenarioId,key),sample=ref[i];
      assert.equal(sample.scenarioId,result.scenarioId);
      if(set!=='D'){
        const line=published.get(id);
        assert(line,id);
        for(const k of Object.keys(line))assert.equal(sample.metrics[k],line[k],id+' '+k);
      }
      assert(!data.has(id));
      data.set(id,{set,key,scenario:result.scenarioId,author:sample.metrics,native:result.metrics,
        authorHash:hash(JSON.stringify(sample.frames)),nativeHash:hash(JSON.stringify(result.frames)),
        samples:result.frames.length});
    });
    console.log('Node',set,key,results.length);
  }
}
assert.equal(data.size,1168);
// Only send a set, a policy name and index bounds. The page reads the same
// integrity-checked course data and controller module used by the interactive pair.
await local(url,async({page,url,version})=>{
  report.chrome=version;
  await page.goto(new URL('lab/playground/LICENSE-HL-Playground.txt',url).href);
  // Independent path in the headless harness only. The unmodified JavaScript
  // below comes from the local, hash-checked checkout, never from a URL parameter.
  await page.evaluate(async programs=>{
    window.runtime=await import('./runtime.js');
    for(const [name,src] of Object.entries(programs)){
      if(window.runtime.sources[name].code!==src)throw Error('Source mismatch '+name);
    }
    const address=URL.createObjectURL(new Blob([programs.engine],{type:'text/javascript'}));
    window.literal=await import(address);
    URL.revokeObjectURL(address);
    window.controllers={};
    for(const [name,src] of Object.entries(programs)){
      if(name!=='engine')window.controllers[name]=new Function('"use strict";\n'+src+'\nreturn step;');
    }
  },programs);
  for(const set of phases){
    const n=await page.evaluate(async set=>{
      window.grid=await window.runtime.courses(set);
      return window.grid.length;
    },set);
    for(const key of arc.groups[set]){
      for(let i=0;i<n;i+=10){
        const batch=await page.evaluate(async({key,i})=>{
          const out=[];
          for(const scene of window.grid.slice(i,i+10)){
            const sha=async frames=>{
              const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(frames)));
              return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
            };
            const step=window.controllers[key]();
            const raw=window.literal.race(scene,(o,dt)=>JSON.parse(JSON.stringify(step(o,dt))),true);
            const device=new window.runtime.Lane(scene,key,true,true).run();
            const lane=new window.runtime.Lane(scene,key,true);
            const {scenarioId,metrics,frames}=lane.run();
            out.push({scenarioId,metrics,samples:frames.length,hex:await sha(frames),visits:lane.count,
              raw:raw.metrics,rawHash:await sha(raw.frames),device:device.metrics,deviceHash:await sha(device.frames)});
          }
          return out;
        },{key,i});
        for(const row of batch){
          const entry=data.get(name(row.scenarioId,key));
          assert(entry&&!entry.browser);
          Object.assign(entry,{browser:row.metrics,browserHash:row.hex,browserSamples:row.samples,visits:row.visits,
            device:row.device,deviceHash:row.deviceHash,raw:row.raw,rawHash:row.rawHash});
        }
      }
      console.log('Chrome',set,key,n);
    }
  }
});
const same=(a,b)=>JSON.stringify(body(a))===JSON.stringify(body(b));
const rows=[['stage','scenario','program','author_reason','author_s','author_rms_m','node_reason','node_s','node_rms_m',
  'chrome_reason','chrome_s','chrome_rms_m','chrome_efficiency','chrome_peak_m','chrome_smooth','chrome_progress',
  'chrome_saturation_s','chrome_samples','yielded_events','node_author_metrics','chrome_author_metrics',
  'node_author_frames','chrome_node_frames','chrome_author_frames','device_reason','device_s','device_rms_m',
  'device_literal_frames','device_author_frames','device_frame_sha256','author_frame_sha256','node_frame_sha256','chrome_frame_sha256']];
const all=[...data.values()];
for(const record of all){
  const {set,key,scenario:id,author:a,native:n,browser:b,authorHash:ah,nativeHash:nh,browserHash:bh}=record;
  assert(b,id);
  rows.push([set,id,key,a.reason,a.time,a.rms,n.reason,n.time,n.rms,b.reason,b.time,b.rms,b.eta,b.peak,b.smooth,b.progress,
    b.saturationSeconds,record.browserSamples,record.visits,+same(n,a),+same(b,a),+(ah===nh),+(nh===bh),+(ah===bh),record.device.reason,
    record.device.time,record.device.rms,+(record.deviceHash===record.rawHash),+(record.deviceHash===ah),
    record.deviceHash,ah,nh,bh]);
}
for(const set of phases){
  const list=all.filter(x=>x.set===set),programs={};
  const frameCount=list.reduce((s,r)=>s+r.browserSamples,0);
  const stat=report.sets[set]={n:list.length,frameCount,
    nodeMaxRmsError:Math.max(...list.map(x=>Math.abs(x.native.rms-x.author.rms))),
    nodeOutcomesAndTimes:list.filter(x=>x.native.reason===x.author.reason&&x.native.time===x.author.time).length,
    deviceVsOriginal:list.filter(x=>x.rawHash===x.deviceHash).length,
    deviceVsAuthor:list.filter(x=>x.authorHash===x.deviceHash).length,
    deviceDifferentTimes:list.filter(x=>x.device.time!==x.author.time).map(x=>[x.scenario,x.key,x.device.time,x.author.time]),
    deviceMaxRmsError:Math.max(...list.map(x=>Math.abs(x.device.rms-x.author.rms))),
    deviceOutcomes:list.filter(x=>x.device.reason===x.author.reason).length,
    nodeMetrics:list.filter(x=>same(x.native,x.author)).length,
    chromeMetrics:list.filter(x=>same(x.browser,x.author)).length,
    nodeVsAuthor:list.filter(x=>x.authorHash===x.nativeHash).length,
    chromeVsNode:list.filter(x=>x.browserHash===x.nativeHash).length,
    chromeVsAuthor:list.filter(x=>x.browserHash===x.authorHash).length,programs};
  const runs=key=>list.filter(r=>r.key===key).map(r=>({metrics:r.browser,scenarioId:r.scenario}));
  for(const key of arc.groups[set]){
    const res=runs(key),ok=res.filter(r=>r.metrics.pass);
    programs[key]={...summary(res),finishSeconds:+ok.reduce((a,r)=>a+r.metrics.time,0).toFixed(2)};
  }
  if(set==='F'){
    const a=runs('HL'),b=runs('Score');
    stat.hlVsScore={...compare(a,b),faster:a.filter((r,i)=>r.metrics.time<b[i].metrics.time).length,
      slower:a.filter((r,i)=>r.metrics.time>b[i].metrics.time).length,
      tied:a.filter((r,i)=>r.metrics.time===b[i].metrics.time).length};
  }
  console.log(set,'frames',frameCount,'matches (Node/release, Chrome/release, device/literal)',stat.nodeVsAuthor,stat.chromeVsAuthor,stat.deviceVsOriginal);
}
const dir=resolve(output);
mkdirSync(dir,{recursive:true});
writeFileSync(join(dir,'results.csv'),rows.map(line=>line.join(',')+'\n').join(''));
writeFileSync(join(dir,'summary.json'),JSON.stringify(report,null,2)+'\n');
assert(all.every(r=>r.browserHash===r.authorHash&&same(r.author,r.browser)&&
  r.deviceHash===r.rawHash&&same(r.device,r.raw)&&r.native.reason===r.author.reason),
  'Mismatch in the results table. Inspect affected rows before reporting.');
