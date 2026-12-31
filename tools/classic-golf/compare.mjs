// The closed-loop worker receives task IDs and seeds only. Fixed-input checks
// use a new worker after termination of the closed-loop job.
import assert from 'node:assert/strict';
import {createReadStream} from 'node:fs';
import {writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createGunzip} from 'node:zlib';
import {createInterface} from 'node:readline';
import {launch,site} from './context.mjs';

const [src,out,version]=process.argv.slice(2);
if(version&&version!=='312')throw Error('Use 312 for Python 3.12 or omit for the site runtime');
if(!src||!out)throw Error('compare.mjs native.jsonl.gz output-directory');
await mkdir(out,{recursive:true});
const logs=()=>createInterface({input:createReadStream(src).pipe(createGunzip())});
const {browser,errors,page}=await launch(),start=performance.now();
const rows=new Map(),profiles={},manifest={chrome:browser.version(),tasks:{}};
const diff=(a,b)=>Math.abs(a-b);
function delta(x,y){
  assert.equal(x.length,y.length);
  return Math.max(0,...x.map((a,i)=>diff(a,y[i])));
}
const mean=a=>a.reduce((l,r)=>l+r,0)/a.length;
const sum=(a,k)=>a.reduce((s,x)=>s+Number(x[k]),0);
const max=(a,k)=>Math.max(...a.map(x=>x[k]));
const mark=()=>Math.round((performance.now()-start)/1000);
const order=["read","raw","action","integrate","state","limit","reward"];
function validate(task,record,files){
  const wanted=order.slice();
  if(task==='cartpole')wanted.splice(1,0,'sum');
  if(task==='acrobot')wanted.splice(4,0,'slope','slope','slope','slope','rk4','terminal');
  if(task==='pendulum')wanted.splice(3,0,'angle');
  assert.equal(record.visits,3+record.steps*wanted.length);
  const spec=JSON.stringify(record.profiles);
  if(profiles[task]){assert.equal(profiles[task],spec);return}
  profiles[task]=spec;
  for(const steps of Object.values(record.profiles)){
    assert.deepEqual(steps.map(x=>x[0]),wanted);
    for(const [key,file,line,path] of steps){
      const source=files[file].split('\n')[line-1];
      assert(source.trim());
      assert.equal(path[0],'episode');
      if(key==='slope')assert.deepEqual(path.slice(-2),['rk4','AcrobotEnv._dsdt']);
      if(key==='read'||key==='raw')assert.deepEqual(path,['episode','play']);
      if(key==='limit')assert.equal(path.at(-1),'TimeLimit.step');
      if(key==='integrate')assert(path.at(-1).endsWith('Env.step'));
      if(key==='sum')assert.deepEqual(path,['episode','play','sum']);
    }
  }
}
async function fresh(){
  await page.evaluate(compat=>{
    window.engine?.terminate();
    const worker=window.engine=new Worker('/lab/classic-golf/worker.js'+(compat?'?golfPy=312':''),{type:'module'});
    let nonce=1;
    window.ask=command=>new Promise((resolve,reject)=>{
      const id=nonce++;
      worker.onerror=e=>reject(Error(e.message));
      worker.onmessage=({data:d})=>{
        if(d.id!==id||d.stage)return;
        if(d.error)reject(Error(d.error));else resolve(d.reply);
      };
      worker.postMessage({id,command});
    });
  },version==='312');
}
async function check(){
  const sources={};
  await fresh();
  for await(const line of logs()){
    const a=JSON.parse(line),{task,seed}=a,key=task+'-'+seed;
    if(!sources[task]){
      const {versions,files}=await page.evaluate(task=>window.ask({kind:'sources',task}),task);
      assert.deepEqual(versions,version==='312'?['3.12.1','1.26.4','1.4.0']:['3.14.2','2.4.6','1.4.0']);
      sources[task]=files;manifest.versions=versions;
    }
    const b=JSON.parse(await page.evaluate(async q=>JSON.stringify(await window.ask(q)),{kind:'measure',task,seed}));
    assert(b.task===task&&b.seed===seed&&b.trace.length===b.steps&&a.steps===a.trace.length);
    assert(!rows.has(key));
    validate(task,b,sources[task]);
    const r={task,seed,native_ok:+a.success,chrome_ok:+b.success,native_steps:a.steps,chrome_steps:b.steps,
      native_return:a.ret,chrome_return:b.ret,visits:b.visits,reset_obs:delta(a.start[0],b.start[0]),
      reset_state:delta(a.start[1],b.start[1]),overlap:Math.min(a.steps,b.steps),raw_max:0,action_max:0,
      obs_max:0,state_max:0,reward_max:0,first_obs:0,first_action:0,action_diff:0,first_stop:0,
      fixed_raw_max:0,fixed_action_max:0,fixed_action_diff:0};
    for(let i=0;i<r.overlap;i++){
      const x=a.trace[i],y=b.trace[i],o=delta(x[2],y[2]);
      r.raw_max=Math.max(r.raw_max,diff(x[0],y[0]));
      r.action_max=Math.max(r.action_max,diff(x[1],y[1]));
      r.obs_max=Math.max(r.obs_max,o);
      r.state_max=Math.max(r.state_max,delta(x[3],y[3]));
      r.reward_max=Math.max(r.reward_max,diff(x[4],y[4]));
      if(o)r.first_obs||=i+1;
      if(x[1]!==y[1]){r.first_action||=i+1;r.action_diff++}
      if(x[5]!==y[5]||x[6]!==y[6])r.first_stop||=i+1;
    }
    rows.set(key,r);
    if(rows.size%250===0)console.log(mark(),task,seed,rows.size);
  }
}
async function fixed(){
  await fresh();
  let count=0;
  for await(const line of logs()){
    const a=JSON.parse(line),{task,seed}=a,row=rows.get(task+'-'+seed);
    const obs=[a.start[0],...a.trace.slice(0,-1).map(t=>t[2])];
    const f=JSON.parse(await page.evaluate(async q=>JSON.stringify(await window.ask(q)),{kind:'fixed',task,obs}));
    assert.equal(f.length,a.steps);
    for(let i=0;i<f.length;i++){
      const native=a.trace[i];
      row.fixed_raw_max=Math.max(row.fixed_raw_max,diff(native[0],f[i][0]));
      row.fixed_action_max=Math.max(row.fixed_action_max,diff(native[1],f[i][1]));
      row.fixed_action_diff+=native[1]!==f[i][1];
    }
    if(++count%500===0)console.log(mark(),'fixed',count);
  }
}
function aggregate(records){
  const select=fn=>records.filter(fn).map(x=>x.seed);
  const avg=key=>mean(records.map(x=>x[key]));
  const seq=records.map(x=>x.seed);
  const report={
    returns_identical:select(x=>x.native_return===x.chrome_return).length,
    n:records.length,first:Math.min(...seq),last:Math.max(...seq),visits:sum(records,'visits'),
    native:{ok:sum(records,'native_ok'),steps:sum(records,'native_steps'),mean_return:avg('native_return'),failed:select(x=>!x.native_ok)},
    chrome:{ok:sum(records,'chrome_ok'),steps:sum(records,'chrome_steps'),mean_return:avg('chrome_return'),failed:select(x=>!x.chrome_ok)},
    verdicts_changed:select(x=>x.native_ok!==x.chrome_ok),stops_changed:select(x=>x.first_stop),
    actions_identical:select(x=>!x.first_action&&!x.first_stop).length,
    observations_identical:select(x=>!x.first_obs&&!x.reset_obs&&!x.first_stop).length,
    fixed_identical:select(x=>!x.fixed_action_diff).length,
    max_return_delta:Math.max(...records.map(x=>diff(x.native_return,x.chrome_return)))
  };
  for(const k of ['overlap','action_diff','fixed_action_diff'])report[k]=sum(records,k);
  for(const k of ['reset_obs','reset_state','raw_max','action_max','obs_max','state_max','reward_max','fixed_raw_max','fixed_action_max'])report[k]=max(records,k);
  return report;
}
try {
  await page.goto(new URL('lab/classic-golf/release.json',site).href);
  await check();
  await fixed();
  assert.deepEqual(errors,[]);
  const all=[...rows.values()];
  for(const task of Object.keys(profiles)){
    const result=manifest.tasks[task]=aggregate(all.filter(x=>x.task===task));
    console.log(task,JSON.stringify(result));
  }
  await writeFile(join(out,'checks.json'),JSON.stringify(manifest,null,2)+'\n');
  const fields=Object.keys(all[0]);
  await writeFile(join(out,'results.csv'),[fields.join(','),...all.map(x=>fields.map(k=>x[k]).join(','))].join('\n')+'\n');
}finally{await browser.close()}
