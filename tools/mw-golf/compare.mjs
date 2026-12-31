// Quantify closed-loop differences and evaluate identical inputs separately. Chrome receives only task IDs and seeds
// in closed-loop mode. Its first run is finished before any native input is sent.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {launch,site,useWheel} from './context.mjs';

const [source,ref,out,only]=process.argv.slice(2);
if(!out)throw Error('node tools/mw-golf/compare.mjs policy-golf native-records output [mw-task]');
const sum=(values,key)=>values.reduce((s,x)=>s+Number(x[key]),0);
const maximum=(values,key)=>Math.max(...values.map(x=>x[key]));
const sha=b=>createHash('sha256').update(b).digest('hex');
const table=await readFile(join(source,'results/verified.json'));
assert.equal(sha(table),'7ff05bdfe20f33136e506e65f902711664a3c26df6540def76a3b3b5f925ad98');
const author=JSON.parse(table),names=Object.keys(author).filter(k=>k.startsWith('mw-')&&(!only||k===only));
assert(names.length);
const count=Number(process.env.COUNT||500);
const startSeed=Number(process.env.START_SEED||300000);
assert(Number.isInteger(count)&&count>0&&Number.isInteger(startSeed)&&startSeed>=300000&&startSeed+count<=300500);
const seeds=Array.from({length:count},(_,i)=>startSeed+i);
const script=await readFile(new URL('./worker.mjs',import.meta.url));
await mkdir(out,{recursive:true});
const {page,browser,errors}=await launch();
let wheel=false;
const ask=q=>page.evaluate(command=>window.ask(command),q);
const summary={revision:'27be6f38f7f6bae18d95d5cf1020db3eb769c311',
  seedFirst:seeds[0],seedLast:seeds.at(-1),chrome:browser.version(),python:'Pyodide 0.26.4 / CPython 3.12.1',numpy:'1.26.4',
  mujoco:'3.3.0',metaworld:'3.1.2',tasks:{}},profiles={},contacts={},rows=[];
const begin=performance.now();
const elapsed=()=>Math.round((performance.now()-begin)/1000)+' s';
function f64(bytes){return new Float64Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/8)}
function abs(a,b,i,n){
  let max=0;
  for(let k=i;k<i+n;k++)max=Math.max(max,Math.abs(a[k]-b[k]));
  assert(Number.isFinite(max));return max;
}
async function open(task,mode){
  await page.evaluate(()=>{
    window.engine?.terminate();
    const w=window.engine=new Worker('./__mw_check.mjs',{type:'module'});
    window.ask=command=>new Promise((resolve,reject)=>{
      w.onerror=e=>reject(Error(e.message));
      w.onmessage=({data})=>data?.error?reject(Error(data.error)):resolve(data);
      w.postMessage(command);
    });
  });
  const ready=await ask({kind:'open',mode,task,local:!!wheel});
  assert(ready.ready&&ready.source.endsWith(author[task].file)&&ready.bytes===author[task].bytes);
  return ready.nq;
}
async function native(task,seed,width){
  const base=join(ref,task,String(seed)),meta=JSON.parse(await readFile(base+'.json'));
  const data=gunzipSync(await readFile(base+'.gz'));
  assert.equal(sha(data),meta.sha);
  assert.equal(meta.result.seed,seed);
  assert.equal(data.byteLength,8*(meta.result.steps*width+39));
  return {a:f64(data),result:meta.result};
}
function closed(task,seed,nq,orig,chrome){
  const width=48+nq,{a,result:r}=orig,{end:b,visits,profile}=chrome;
  assert(b.task===task&&b.seed===seed&&b.version==='1.26.4');
  assert.equal(visits,b.steps*profile.length);
  if(profiles[task])assert.deepEqual(profile,profiles[task]);
  else profiles[task]=profile;
  const d=f64(gunzipSync(Buffer.from(chrome.data,'base64')));
  assert.equal(d.length,b.steps*width+39);
  assert.equal(abs(a,d,0,39),0);
  if(chrome.touches){
    assert.equal(chrome.touches.length,b.steps);
    const first=chrome.touches.findIndex(ids=>ids.length);
    assert.equal(b.firstContact,first===-1?-1:first+1);
    assert.deepEqual(b.firstParts.map(x=>[x.i,x.dist]),chrome.touches[first]||[]);
    (contacts[task]??={})[seed]=chrome.touches;
  }
  const first=b.firstParts[0];
  const row={task,seed,author_ok:+!author[task].failed.includes(seed),native_ok:+r.success,chrome_ok:+b.success,
    native_steps:r.steps,chrome_steps:b.steps,shared:Math.min(r.steps,b.steps),
    first_diff:0,first_delta:0,diff_actions:0,max_action:0,max_obs:0,max_qpos:0,max_score_mm:0,
    first_qpos:abs(a,d,48,nq),native_gap_mm:a[(r.steps-1)*width+47]*1000,
    chrome_gap_mm:b.gap*1000,first_contact:b.firstContact,
    first_geom:first?.i??-1,first_distance_mm:first?first.dist*1000:0,
    aim_changes:Math.max(0,b.branches.length-1),
    native_aim_changes:0,native_first_goal:-1,chrome_first_goal:-1,first_choice_diff:0,choice_diff_count:0,visits};
  const split=task==='mw-peg-insert-side' ? .44 : ['mw-push','mw-pick-place'].includes(task) ? .5 : null;
  if(split!==null){
    const events=[];
    for(let i=0;i<Math.max(r.steps,b.steps);i++){
      const nativeGoal=i<r.steps&&a[i*width+3]<split,chromeGoal=i<b.steps&&d[i*width+3]<split;
      if(i<r.steps){
        if(i&&(a[(i-1)*width+3]<split)!==nativeGoal)row.native_aim_changes++;
        if(nativeGoal&&row.native_first_goal<0)row.native_first_goal=i+1;
      }
      if(i<b.steps){
        if(!i||(d[(i-1)*width+3]<split)!==chromeGoal)events.push([i+1,chromeGoal?'goal':'object']);
        if(chromeGoal&&row.chrome_first_goal<0)row.chrome_first_goal=i+1;
      }
      if(i<row.shared&&nativeGoal!==chromeGoal){
        row.first_choice_diff||=i+1;
        row.choice_diff_count++;
      }
    }
    assert.deepEqual(events,b.branches);
  }else assert.deepEqual(b.branches,[]);
  for(let t=0;t<row.shared;t++){
    const off=t*width,err=abs(a,d,off+43,4);
    if(err){
      if(!row.first_diff){row.first_diff=t+1;row.first_delta=err}
      row.diff_actions++;
    }
    row.max_action=Math.max(row.max_action,err);
    row.max_obs=Math.max(row.max_obs,abs(a,d,off+width,39));
    row.max_qpos=Math.max(row.max_qpos,abs(a,d,off+48,nq));
    row.max_score_mm=Math.max(row.max_score_mm,abs(a,d,off+47,1)*1000);
  }
  return row;
}
async function fixed(task,width,slice){
  const n=sum(slice,'native_steps'),obs=new Float64Array(39*n),expected=new Float64Array(8*n);
  let cursor=0;
  for(const row of slice){
    const {a}=await native(task,row.seed,width);
    for(let t=0;t<row.native_steps;t++){
      const i=t*width;
      obs.set(a.subarray(i,i+39),39*cursor);expected.set(a.subarray(i+39,i+47),8*cursor);cursor++;
    }
  }
  assert.equal(cursor,n);
  const bytes=await ask({kind:'probe',input:gzipSync(Buffer.from(obs.buffer),{level:1}).toString('base64')});
  const actual=f64(gunzipSync(Buffer.from(bytes,'base64')));
  assert.equal(expected.length,actual.length);
  cursor=0;
  for(const row of slice){
    row.fixed_raw_mismatch=row.fixed_clip_mismatch=0;
    row.fixed_raw_max=row.fixed_clip_max=0;
    for(let t=0;t<row.native_steps;t++){
      const raw=abs(expected,actual,8*cursor,4),clip=abs(expected,actual,8*cursor+4,4);
      row.fixed_raw_mismatch+=Number(raw>0);row.fixed_clip_mismatch+=Number(clip>0);
      row.fixed_raw_max=Math.max(row.fixed_raw_max,raw);row.fixed_clip_max=Math.max(row.fixed_clip_max,clip);
      cursor++;
    }
  }
  assert.equal(cursor,n);
}

function aggregate(task,set){
  const mismatches=check=>set.filter(check).map(r=>r.seed);
  const result={n:set.length,author:sum(set,'author_ok'),native:sum(set,'native_ok'),chrome:sum(set,'chrome_ok'),
    authorFailed:mismatches(r=>!r.author_ok),
    nativeMeanSteps:sum(set,'native_steps')/set.length,chromeMeanSteps:sum(set,'chrome_steps')/set.length,
    contactTrials:set.filter(r=>r.first_contact>0).length,
    authorNativeDifferent:mismatches(r=>r.author_ok!==r.native_ok),
    nativeChromeDifferent:mismatches(r=>r.native_ok!==r.chrome_ok),
    nativeFailed:mismatches(r=>!r.native_ok),chromeFailed:mismatches(r=>!r.chrome_ok),
    sameStop:set.filter(r=>r.native_steps===r.chrome_steps).length,
    largestStopDelta:Math.max(...set.map(r=>Math.abs(r.native_steps-r.chrome_steps))),
    nativeDecisions:sum(set,'native_steps'),chromeDecisions:sum(set,'chrome_steps'),
    shared:sum(set,'shared'),differentActions:sum(set,'diff_actions'),
    maxAction:maximum(set,'max_action'),maxObs:maximum(set,'max_obs'),maxQpos:maximum(set,'max_qpos'),
    maxFirstQpos:maximum(set,'first_qpos'),maxGapDeltaMM:maximum(set,'max_score_mm'),
    differentChoiceTrials:set.filter(r=>r.first_choice_diff>0).length,
    differentChoices:sum(set,'choice_diff_count'),
    sameInputRawDifferent:sum(set,'fixed_raw_mismatch'),sameInputActionDifferent:sum(set,'fixed_clip_mismatch'),
    sameInputRawMax:maximum(set,'fixed_raw_max'),sameInputActionMax:maximum(set,'fixed_clip_max'),
    traceVisits:sum(set,'visits')};
  if(set.length===500){
    assert.deepEqual(author[task].failed,result.authorFailed);
    assert.equal(author[task].success,result.author);
    result.authorMeanSteps=author[task].mean_steps;
  }
  return result;
}
async function save(){
  const header=Object.keys(rows[0]);
  const fmt=x=>typeof x==='number'&&!Number.isInteger(x)?Number(x.toPrecision(8)):x;
  const csv=[header.join(','),...rows.map(r=>header.map(k=>fmt(r[k])).join(','))].join('\n')+'\n';
  await writeFile(join(out,'results.csv'),csv);
  await writeFile(join(out,'checks.json'),JSON.stringify(summary,null,2)+'\n');
  await writeFile(join(out,'profiles.json'),JSON.stringify(profiles,null,2)+'\n');
  // Used offline by contact_check.py only. The site reads no contact logs.
  await writeFile(join(out,'contacts.json'),JSON.stringify(contacts)+'\n');
}
try{
  await page.route(new URL('__mw_check.mjs',site).href,r=>r.fulfill({body:script,contentType:'text/javascript'}));
  wheel=await useWheel(page);
  const empty=new URL('__mw_empty.html',site).href;
  await page.route(empty,r=>r.fulfill({body:'<!doctype html><title>MT1 verification</title>',contentType:'text/html'}));
  await page.goto(empty);
  for(const task of names){
    const nq=await open(task,'closed'),set=[];
    for(let i=0;i<seeds.length;i+=10){
      const group=seeds.slice(i,i+10);
      const data=await ask({kind:'run',seeds:group});
      assert.equal(data.length,group.length);
      for(const [j,seed] of group.entries())set.push(closed(task,seed,nq,await native(task,seed,nq+48),data[j]));
    }
    assert.equal(await open(task,'fixed'),nq);
    for(let i=0;i<set.length;i+=10)await fixed(task,nq+48,set.slice(i,i+10));
    rows.push(...set);
    const info=summary.tasks[task]=aggregate(task,set);
    console.log(elapsed(),task,info.native,info.chrome,'same stop',info.sameStop,
      'fixed mismatches',info.sameInputRawDifferent,info.sameInputActionDifferent);
    await save();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
