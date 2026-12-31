// Compare independent Chrome episodes to the released native evaluator.
// Only seed numbers go to Chrome. Node separately checks the environment
// with fixed native inputs to isolate camera and physics from policy drift.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {mkdir,readFile,writeFile,appendFile} from 'node:fs/promises';
import {createWorld} from '../../docs/lab/pixel/engine.js';

const {chromium}=createRequire(import.meta.url)('playwright');
const [input,output,...ranges]=process.argv.slice(2);
if(!input||!output)throw Error('compare.mjs NATIVE_FOLDER RESULTS_FOLDER [1000:1500 100000:100050]');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const seeds=(ranges.length?ranges:['1000:1500','100000:100050']).flatMap(span=>{
  const [start,end]=span.split(':').map(Number);
  return end===undefined?[start]:Array.from({length:end-start},(_,i)=>start+i);
});
assert.ok(seeds.length>0&&seeds.length===new Set(seeds).size);
const native=JSON.parse(await readFile(join(input,'versions.json')));
const wasm=await readFile(new URL('../../docs/lab/pixel/world.wasm',import.meta.url));
const world=await createWorld(wasm);
const fields=native.fields;
assert.equal(fields.length,11);
const maxErrors=new Float64Array(fields.length);
const fixed={frames:0,ticks:0,maxCoverageError:0};
const pixelBytes=96*96*3;

function compareEnvironment(blob,seed,initial){
  const start=blob.indexOf(10)+1;
  const r=JSON.parse(blob.toString('utf8',0,start-1));
  assert.equal(r.seed,seed);
  const last=start+pixelBytes*(1+r.steps.length);
  const nativePixels=blob.subarray(start,last);
  const expected=new Float64Array(blob.buffer.slice(blob.byteOffset+last,blob.byteOffset+blob.length));
  let tick=0,frame=0;
  const physics=(i,state)=>{
    for(let j=0;j<fields.length;j++){
      const d=Math.abs(state[j]-expected[tick*fields.length+j]);
      maxErrors[j]=Math.max(d,maxErrors[j]);
      if(d>1e-7||!Number.isFinite(d))throw Error([seed,tick,fields[j],d].join(' '));
    }
    tick++;
  };
  const sensor=()=>{
    const rgb=world.sensor();
    assert.ok(nativePixels.subarray(frame*pixelBytes,(frame+1)*pixelBytes).equals(rgb),
      'camera '+seed+' step '+frame);
    frame++;
  };
  world.reset(...initial);
  physics(-1,world.state());
  sensor();
  world.afterTick=physics;
  for(const [x,y,cov,reward,success,truncated] of r.steps){
    const actual=world.step(x,y);
    const d=Math.abs(cov-actual);
    assert.ok(d<1e-8&&Math.abs(reward-Math.min(1,actual/.95))<1e-8);
    assert.equal(success,actual>.95);
    assert.equal(truncated,false);
    fixed.maxCoverageError=Math.max(fixed.maxCoverageError,d);
    sensor();
  }
  assert.equal(tick*fields.length,expected.length);
  fixed.ticks+=tick;
  fixed.frames+=frame;
  const cameras=Array.from({length:frame},(_,i)=>hash(nativePixels.subarray(i*pixelBytes,(i+1)*pixelBytes)));
  return {...r,pixels:hash(nativePixels),cameras};
}

function summarize(rows){
  const count=predicate=>rows.filter(predicate).length;
  const sum=field=>rows.reduce((n,r)=>n+r[field],0);
  const failed=field=>rows.filter(r=>!r[field]).map(r=>r.seed);
  return {
    n:rows.length,nativeSuccess:sum('nativeSuccess'),webSuccess:sum('webSuccess'),
    nativeFailed:failed('nativeSuccess'),webFailed:failed('webSuccess'),
    nativeMeanPeak:sum('nativePeak')/rows.length,webMeanPeak:sum('webPeak')/rows.length,
    nativeSteps:sum('nativeSteps'),webSteps:sum('webSteps'),webDecisions:sum('decisions'),
    sameVerdict:count(r=>r.nativeSuccess===r.webSuccess),
    sameStepCount:count(r=>r.nativeSteps===r.webSteps),
    identicalChunks:count(r=>r.firstChunkDifference===-1),
    identicalCommands:count(r=>r.firstCommandDifference===-1),
    identicalCameraStreams:sum('samePixels'),
    changedCommands:rows.filter(r=>r.firstCommandDifference!==-1).map(r=>r.seed)
  };
}

const browser=await chromium.launch({channel:process.env.HP_BROWSER||undefined,
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
try{
  const site=new URL(process.env.SITE||'http://127.0.0.1:8080/');
  const here=new URL('pixel-check.html',site).href;
  const tab=await browser.newPage();
  const errors=[];
  tab.on('pageerror',e=>errors.push(String(e)));
  await tab.route(here,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Push-T</title>'}));
  await tab.goto(here);
  const versions=await tab.evaluate(async()=>{
    const {controller}=await import('./lab/pixel/runtime.js');
    const {createHistory,describe}=await import('./lab/pixel/timeline.js');
    const c=await controller(()=>{},true);
    const sources=Object.fromEntries([...c.files].filter(([p])=>p.endsWith('.py.txt'))
      .map(([path,data])=>[c.index.files[path].path.split('/').pop(),new TextDecoder().decode(data).split('\n')]));
    window.counts={};
    const reset=c.world.reset,sensor=c.world.sensor;
    const packet=new Uint8Array(301*96*96*3);
    let n,initial;
    c.world.reset=(...args)=>{initial=args;reset(...args)};
    c.world.sensor=()=>{
      const rgb=sensor();
      packet.set(rgb,n);
      n+=rgb.length;
      return rgb;
    };
    const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
      v=>v.toString(16).padStart(2,'0')).join('');
    const check=(x,why)=>{if(!x)throw Error(why)};
    window.episode=async seed=>{
      const chunks=[],steps=[];
      let row=null,callbacks=0,active=null;
      n=0;
      const history=createHistory();
      function accept(e){
        if(e.kind==='end')return;
        if(e.kind==='reset'||e.kind==='step'){
          e.state=[...c.world.state()];
          e.pixels=packet.subarray(n-96*96*3,n);
          e.ticks=e.kind==='step'?10:0;
        }
        history.accept(e);
        for(const op of e.events){
          const {key,path,file,line}=op;
          const code=sources[file]?.[line-1],fn=key==='model_step'?'step':key;
          check(code?.includes(fn+'(')&&path[0]==='run_worker'&&path.at(-1).split('.').at(-1)===fn,
            'wrong call '+[seed,file,line,fn,path]);
          counts[key]=(counts[key]||0)+1;
          const s=history.log[history.log.length-e.events.length+e.events.indexOf(op)];
          check(s.op===op&&s.issued===e.issued,'out-of-sync trace');
          if(key==='make_observation'){
            check(op.data[0]===s.issued&&s.input.every((v,i)=>v===packet[n-96*96*3+i]),'input image');
            check(op.data[1].every((v,k)=>v===Math.fround(s.physical[k])),'measured disc');
          }
          if(key==='step'){
            check(s.coverage===e.coverage&&s.target.every((v,k)=>v===row[k]),'step trace');
          }
          check(describe(op,(en,zh)=>en,s)[1]&&describe(op,(en,zh)=>zh,s)[1],'missing readout');
        }
      }
      const opening=c.reset(seed);
      check(opening.kind==='reset','reset');
      accept(opening);
      for(let i=0;i<700;i++){
        const e=c.advance(),issued=steps.length;
        accept(e);
        if(e.kind==='chunk'){
          check(!row&&issued%8===0&&e.issued===issued&&e.targets.length===16&&
                e.debug.issued===callbacks,'predict');
          active=e.targets;
          chunks.push([e.issued,e.targets]);
        }else if(e.kind==='issue'){
          check(!row&&e.issued===issued,'issue');
          if(!e.terminal){
            check(e.target.every((v,k)=>v===active[issued%8][k]),'target row');
            callbacks++;
          }
          check(e.callbacks===callbacks,'issue callback');
          row=e.target;
        }else if(e.kind==='step'){
          check(row&&e.issued===issued+1&&e.success===(e.coverage>.95)&&
                Math.abs(Math.min(1,e.coverage/.95)-e.reward)<1e-12,'step');
          steps.push([...row,e.coverage,e.reward]);
          row=null;
        }else if(e.kind==='end'){
          check(!row&&n===(issued+1)*96*96*3&&e.issued===issued&&
                e.success===(steps.at(-1)[2]>.95)&&(e.success||issued===300),'end');
          const size=96*96*3;
          const cameras=await Promise.all(Array.from({length:n/size},(_,i)=>
            digest(packet.subarray(i*size,(i+1)*size))));
          return {initial,chunks,steps,pixels:await digest(packet.subarray(0,n)),cameras,callbacks,...e};
        }else throw Error('Unexpected '+e.kind);
      }
      throw Error('Episode did not finish');
    };
    return {...c.versions,commit:c.index.commit};
  });
  assert.equal(versions.commit,native.commit);
  await mkdir(output,{recursive:true});
  const csv=join(output,'results.csv');
  const rows=[];
  const diff=(a,b)=>{
    const i=a.findIndex((x,k)=>JSON.stringify(x)!==JSON.stringify(b[k]));
    return i<0&&a.length<b.length?a.length:i;
  };
  for(const seed of seeds){
    const web=await tab.evaluate(n=>window.episode(n),seed);
    const r=compareEnvironment(gunzipSync(await readFile(join(input,seed+'.gz'))),seed,web.initial);
    const nativeSuccess=+r.steps.at(-1)[4];
    const nativePeak=Math.max(...r.steps.map(a=>a[3]));
    const firstChunkDifference=diff(r.chunks,web.chunks);
    const firstCommandDifference=diff(r.steps.map(a=>a.slice(0,2)),web.steps.map(a=>a.slice(0,2)));
    const samePixels=+(web.pixels===r.pixels);
    const firstImageDifference=diff(r.cameras,web.cameras);
    assert.equal(firstImageDifference===-1,!!samePixels);
    if(firstImageDifference!==-1)assert.ok(firstCommandDifference>=0&&firstCommandDifference<firstImageDifference,
      'camera changed before any command changed at '+seed);
    const row={seed,nativeSuccess,webSuccess:+web.success,nativeSteps:r.steps.length,
      webSteps:web.issued,nativePeak,webPeak:web.reward,decisions:web.chunks.length,
      callbacks:web.callbacks,firstChunkDifference,firstCommandDifference,samePixels,firstImageDifference};
    if(!rows.length)await writeFile(csv,Object.keys(row).join(',')+'\n');
    await appendFile(csv,Object.values(row).join(',')+'\n');
    rows.push(row);
    if(rows.length%10===0||rows.length<5||nativeSuccess!==+web.success)console.log(rows.length,seed,
      r.steps.length,web.issued,nativeSuccess,+web.success,firstCommandDifference);
  }
  assert.deepEqual(errors,[]);
  const summary={
    native,returns:await tab.evaluate(()=>window.counts),web:{...versions,chrome:browser.version(),wasm:hash(wasm)},
    fixedInputs:{...fixed,maxErrors:Object.fromEntries(fields.map((key,i)=>[key,maxErrors[i]]))},
    closedLoop:{}
  };
  for(const [label,start,end] of [['holdout',1000,1500],['standard',100000,100050],['other',-1,0]]){
    const subset=rows.filter(r=>start<0?!(r.seed>=1000&&r.seed<1500||r.seed>=100000&&r.seed<100050):r.seed>=start&&r.seed<end);
    if(subset.length)summary.closedLoop[label]=summarize(subset);
  }
  await writeFile(join(output,'summary.json'),JSON.stringify(summary,null,2)+'\n');
  console.log(summary.closedLoop);
}finally{
  world.close();
  await browser.close();
}
