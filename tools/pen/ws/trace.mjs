// Compare all 12,000 solver returns for specific seeds. Neither controller
// sees reference states. Each fresh Python run starts after its Chrome run.
import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {launch} from './serve.mjs';

const [folder,subset='']=process.argv.slice(2);
if(!folder)throw Error('node trace.mjs /path/to/release [results.json | seed,seed]');
const examples=[11937687497,11937686784,11937686786,11937686802,11937686877,
  11937686791,11937686887,11937686828,11937687807,11937686905,11937687496];
const stats=subset.endsWith('.json')?JSON.parse(readFileSync(subset,'utf8')):null;
function seeds(variant){
  const extra=stats?.nativeVsChrome[variant];
  const list=extra?[...new Set([...examples,...extra.formalDisagree,...extra.jointDisagree])]:
    subset?subset.split(',').map(Number):examples;
  assert.ok(list.every(s=>Number.isInteger(s)&&s>=11937686784&&s<11937687808));
  return list;
}
const root=resolve(folder),size=12000*129;
const source=join(import.meta.dirname,'trace.py');
function axis(track,i){
  const w=track[i+69],x=track[i+70],y=track[i+71],z=track[i+72];
  return [1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y)];
}
function compare(variant,cpu,web,a,b){
  assert.equal(a.length,size);
  assert.equal(b.length,size);
  const first={},largest={},beforeFloor={},identical={},clock={};
  const end=Math.min(cpu.floor||12001,web.floor||12001);
  for(let i=0;i<size;i+=129){
    const step=i/129+1;
    for(const [key,from,n] of [['target',0,22],['loss',22,22],['joints',44,22],
      ['pen',66,7],['qvel',73,28],['qacc',101,28]]){
      let same=true;
      for(let j=0;j<n;j++){
        const at=i+from+j,u=a[at],v=b[at];
        const delta=Math.abs(u-v);
        assert.ok(Number.isFinite(delta));
        if(!delta)continue;
        same=false;
        if(!first[key]){
          const previousVelocity=key==='loss'?(step===1?0:a[i-129+73+j]):undefined;
          first[key]={step,j,python:u,chrome:v,delta,previousVelocity};
        }
        if(!largest[key]||largest[key].delta<delta)largest[key]={step,j,delta};
      }
      identical[key]=(identical[key]||0)+Number(same);
    }
    const centerMM=1000*Math.hypot(a[i+66]-b[i+66],a[i+67]-b[i+67],a[i+68]-b[i+68]);
    const u=axis(a,i),v=axis(b,i);
    const arcDegrees=360/Math.PI*Math.asin(Math.min(1,Math.hypot(...u.map((x,j)=>x-v[j]))/2));
    for(const [key,delta] of Object.entries({centerMM,arcDegrees})){
      if(step<end&&(!beforeFloor[key]||beforeFloor[key].delta<delta))beforeFloor[key]={step,delta};
      if(step<end&&delta>=.001&&!first[key])first[key]={step,delta};
    }
    if([200,1000,2000,6000,11000,12000].includes(step))clock[step]={centerMM,arcDegrees,preFloor:step<end};
  }
  return {seed:cpu.seed,variant,python:cpu,chrome:web,identical,first,largest,beforeFloor,clock};
}

const scratch=mkdtempSync(join(tmpdir(),'friction-check-'));
const python=process.env.PYTHON||'python3';
try{
const lib=execFileSync(python,[join(import.meta.dirname,'friction.py'),scratch,
  ...(process.env.MJ315_TOOLS?[process.env.MJ315_TOOLS]:[])],{encoding:'utf-8'}).trim();
await launch(join(root,'upstream/365b.py'),async(page,origin,chrome)=>{
  const checks=[],controlled=[];
  for(const variant of ['ws','base']){
    await page.goto(origin+'/empty');
    await page.evaluate(async grip=>{
      const {load}=await import('./lab/pen/index.js');
      const {Runner}=await import('./lab/runner.js');
      const task=await load({options:{grip},signal:new AbortController().signal});
      const d=task.data,m=task.model,runner=new Runner(task);
      window.capture=seed=>{
        runner.reset(seed);
        const s=task.audit().s;
        const track=new Float64Array(12000*129);
        let steps=0;
        while(!runner.done){
          if(!runner.next()||s.key!=='advance')continue;
          const i=steps*129;
          for(let j=0;j<22;j++)track[i+j]=d.ctrl[2*j];
          track.set(m.dof_frictionloss.subarray(0,22),i+22);
          track.set(d.qpos,i+44);track.set(d.qvel,i+73);track.set(d.qacc,i+101);
          steps++;
        }
        const view=new Uint8Array(track.buffer);
        window.part=(start,n)=>{
          const block=16384,length=Math.min(start+n,view.length);
          let raw='';
          for(let a=start;a<length;a+=block)raw+=String.fromCharCode(...view.subarray(a,Math.min(a+block,length)));
          return btoa(raw);
        };
        const {score,diag}=task.audit();
        if(steps!==12000)throw Error('Wrong step count');
        return {...score,additional:diag?.passed};
      };
    },variant==='ws'?'whole':'whole-base');
    for(const seed of seeds(variant)){
      const web=await page.evaluate(n=>window.capture(n),seed);
      const observed=Buffer.allocUnsafe(size*8);
      const packet=1024*1024;
      for(let at=0;at<observed.length;at+=packet){
        const raw=await page.evaluate(args=>window.part(...args),[at,packet]);
        const data=Buffer.from(raw,'base64');
        assert.equal(data.length,Math.min(packet,observed.length-at));data.copy(observed,at);
      }
      const work=mkdtempSync(join(tmpdir(),'ws-check-'));
      try{
        const temp=join(work,'measured.f64');
        for(const [target,args] of [[checks,[]],[controlled,[lib]]]){
          const native=JSON.parse(execFileSync(python,[source,root,String(seed),variant,temp,...args],
            {encoding:'utf-8'}));
          const track=readFileSync(temp);
          assert.equal(track.length,observed.byteLength);
          const f64=data=>new Float64Array(data.buffer,data.byteOffset,size);
          target.push(compare(variant,native,web,f64(track),f64(observed)));
        }
      }finally{rmSync(work,{recursive:true,force:true})}
    }
  }
  const agree=predicate=>checks.filter(predicate).length;
  console.log(JSON.stringify({chrome,runs:checks.length,steps:checks.length*12000,
    identicalControls:agree(r=>r.identical.target===12000),
    identicalContactTicks:agree(r=>r.python.firstTouch===r.chrome.contact),
    identicalFloorTicks:agree(r=>r.python.floor===r.chrome.floor),
    identicalVerdicts:agree(r=>r.python.passed===r.chrome.passed),
    examples,fullBatchDisagreements:!!stats,
    sharedDecay:{exact:controlled.filter(r=>Object.values(r.identical).every(x=>x===12000)).length,
      verdictMatches:controlled.filter(r=>r.python.passed===r.chrome.passed).length,checks:controlled},
    checks},null,2));
});
}finally{rmSync(scratch,{recursive:true,force:true})}
