// Run the public gallery code, with separate browser workers for independent
// trajectories and same-input numerical checks. Only private test code reads
// the outputs of native.py. No native frames go into the gallery.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {launch,site} from '../mw-golf/context.mjs';

const [source,ref,out,only]=process.argv.slice(2);
if(!out)throw Error('node tools/rs-golf/compare.mjs policy-golf native-directory output [rs-task]');
const sha=b=>createHash('sha256').update(b).digest('hex');
const text=x=>JSON.stringify(x,null,2)+'\n';
const hashes=JSON.parse(await readFile(new URL('./files.json',import.meta.url)));
const verified=await readFile(join(source,'results/verified.json'));
assert.equal(sha(verified),hashes['results/verified.json']);
const author=JSON.parse(verified),tasks=Object.keys(author).filter(k=>k.startsWith('rs-')&&(!only||k===only));
const count=Number(process.env.COUNT||500);
const begin=Number(process.env.START_SEED||300000);
assert(tasks.length&&Number.isInteger(count)&&count>0&&Number.isInteger(begin)&&begin>=300000&&begin+count<=300500);
const seeds=Array.from({length:count},(_,i)=>begin+i);
const extra=seeds.filter(k=>[300000,300097,300499].includes(k));
const script=await readFile(new URL('./worker.mjs',import.meta.url));
const published=new Map((await readFile(new URL('../policy-golf/results.csv',import.meta.url),'utf8')).trim().split(/\r?\n/)
  .filter(x=>x.startsWith('rs-')).map(x=>{const [t,bytes,seed,ok,pub,n]=x.split(',');return [t+':'+seed,[+bytes,+ok,+pub,+n]]}));
await mkdir(out,{recursive:true});
const {browser,page,errors}=await launch();
const start=performance.now(),elapsed=()=>Math.round((performance.now()-start)/1000)+' s';
const rows=[],profiles={};
const summary={revision:'27be6f38f7f6bae18d95d5cf1020db3eb769c311',first:seeds[0],last:seeds.at(-1),
  chrome:browser.version(),python:'Pyodide 0.26.4 / CPython 3.12.1',numpy:'1.26.4',mujoco:'3.3.0',
  robosuite:'1.5.2',fullInnerSeeds:extra,tasks:{}};
let packet=null;
const run=q=>page.evaluate(cmd=>window.command(cmd),q);
async function open(name,mode){
  await page.evaluate(()=>{
    window.robot?.terminate();
    const w=window.robot=new Worker('./__rs_worker.mjs',{type:'module'});
    function ask(q){return new Promise((resolve,reject)=>{
      w.onerror=e=>reject(Error(e.message));
      w.onmessage=({data})=>data?.error?reject(Error(data.error)):resolve(data);
      w.postMessage(q,q.logs?q.logs.map(x=>x.data.buffer):[]);
    })}
    window.records??=new Map();
    window.command=async q=>{
      if(q.meta){
        q.logs=q.meta.map(({seed})=>records.get(seed));
        for(const {seed} of q.meta)records.delete(seed);
        return await ask(q);
      }
      const reply=await ask(q);
      if(q.mode)return reply;
      const {profile,end,visits,choices,data}=reply;
      if(q.expanded){
        const other=records.get(q.seed);
        if(!other||JSON.stringify(other.choices)!==JSON.stringify(choices)||JSON.stringify(other.end)!==JSON.stringify(end)||
           other.data.length!==data.length||!other.data.every((v,i)=>v===data[i]))
          throw Error('Expanding servo trace changed the closed loop');
      }else records.set(q.seed,{end,visits,choices,data});
      return {profile,end};
    };
  });
  const {sha:engine,ast,raw,source:url}=await run({name,mode,seed:begin});
  assert.equal(engine,'e1890acd7436feeb3a0e1edeab9be801e65591ac1f583f66d093f3c3f84a7438');
  summary.engine=engine;
  const record=author[name];
  assert.equal(raw.length,record.bytes);assert.equal(sha(raw),hashes[record.file]);
  assert(url.endsWith(summary.revision+'/'+record.file));
  if(mode==='live')profiles[name]={source:url,ast};
}
async function native(name,seed,chunks){
  const prefix=join(ref,name,String(seed)),{nq,nv,no,result:r}=JSON.parse(await readFile(prefix+'.json'));
  assert.equal(r.seed,seed);
  const ok=!author[name].failed.includes(seed);
  const previous=published.get(name+':'+seed);
  assert.equal(previous[0],author[name].bytes);assert.equal(previous[2],+ok);
  const width=nq+nv+21;
  const blob=await readFile(prefix+'.f64');
  assert.equal(blob.length,(no+14+width)*r.steps*8);chunks.push(blob);
  const inner=extra.includes(seed);
  if(inner){
    const data=await readFile(prefix+'-inner.f64');
    assert.equal(data.length,width*25*r.steps*8);chunks.push(data);
  }
  return {nq,nv,no,seed,result:r,published:ok,inner};
}
function summarize(name,group){
  const sum=k=>group.reduce((s,x)=>s+x[k],0);
  const avg=k=>sum(k)/group.length;
  const diff=(a,b)=>group.filter(x=>x[a]!==x[b]).map(x=>x.seed);
  const maxima={},examples={};
  for(const row of group){
    if(row.example){examples[row.seed]=row.example;delete row.example}
  }
  for(const key of Object.keys(group[0])){
    if(!/^(reset_|max_|inner_(torque|finger|obs)|same_)/.test(key)||key.endsWith('_neq'))continue;
    const best=group.reduce((a,b)=>a[key]<b[key]?b:a);
    maxima[key]={value:best[key],seed:best[key]?best.seed:null};
  }
  return {
    bytes:author[name].bytes,count:group.length,
    authorFullMean:author[name].mean_steps,published:sum('author_ok'),native:sum('native_ok'),chrome:sum('chrome_ok'),
    authorNative:diff('author_ok','native_ok'),nativeChrome:diff('native_ok','chrome_ok'),
    previousNative:group.filter(x=>published.get(name+':'+x.seed)[1]!==x.native_ok).map(x=>x.seed),
    previousDifferentStop:group.filter(x=>published.get(name+':'+x.seed)[3]!==x.native_steps).length,
    differentStop:diff('native_steps','chrome_steps').length,meanNative:avg('native_steps'),meanChrome:avg('chrome_steps'),
    nativeDecisions:sum('native_steps'),chromeDecisions:sum('chrome_steps'),innerSteps:sum('inner_steps'),
    operations:sum('operations'),commonDecisions:sum('shared'),actionDifferent:sum('diff_action'),
    fixedDifferent:sum('same_raw_neq'),fixedClippedDifferent:sum('same_clip_neq'),
    firstGoalDifferent:diff('native_first_goal','first_goal').length,firstReleaseDifferent:diff('native_first_release','first_release').length,
    anyGoalDifferent:group.filter(x=>x.first_goal_diff>0).length,anyReleaseDifferent:group.filter(x=>x.first_release_diff>0).length,
    oneMmDifference:group.filter(x=>x.first_mm>0).length,innerGradeDifferent:sum('inner_grade_diff'),
    quaternionSignChanges:sum('quat_flip'),linearSolveFallbacks:sum('fallbacks'),maxima,examples
  };
}
async function save(){
  const keys=Object.keys(rows[0]);
  const csv=[keys.join(','),...rows.map(x=>keys.map(k=>x[k]).join(','))].join('\n')+'\n';
  summary.results=sha(csv);
  await writeFile(join(out,'results.csv'),csv);
  await writeFile(join(out,'checks.json'),text(summary));
  await writeFile(join(out,'profiles.json'),text(profiles));
}
try{
  await page.route('**/__rs_check.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>robosuite verification</title>'}));
  await page.route('**/__rs_worker.mjs',r=>r.fulfill({contentType:'text/javascript',body:script}));
  await page.route('**/__rs_inputs.f64',r=>packet?r.fulfill({contentType:'application/octet-stream',body:packet}):r.abort());
  await page.goto(new URL('__rs_check.html',site).href);
  for(const name of tasks){
    packet=null;
    await open(name,'live');
    for(const [j,seed] of seeds.entries()){
      const {profile,end}=await run({seed});
      if(!j)profiles[name].ops=profile;
      else assert.deepEqual(profile,profiles[name].ops);
      if(j%50===0||!end.success)console.log(elapsed(),name,seed,'chrome',+end.success,end.steps);
    }
    if(extra.length){
      await open(name,'expand');
      for(const seed of extra)await run({seed,expanded:true});
    }
    await open(name,'fixed');
    const group=[];
    for(let j=0;j<seeds.length;j+=20){
      const chunks=[],meta=[];
      for(const seed of seeds.slice(j,j+20))meta.push(await native(name,seed,chunks));
      packet=Buffer.concat(chunks);
      const batch=await run({meta});
      assert.equal(batch.length,meta.length);
      group.push(...batch);packet=null;
      if(j%100===0)console.log(elapsed(),name,'fixed inputs',j+batch.length);
    }
    assert.deepEqual(errors,[]);
    assert.equal(await page.evaluate(()=>records.size),0);
    const r=summary.tasks[name]=summarize(name,group);
    rows.push(...group);
    console.log(elapsed(),name,JSON.stringify(r));
    await save();
  }
}finally{await browser.close()}
