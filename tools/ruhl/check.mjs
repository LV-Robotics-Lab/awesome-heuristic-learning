import {launch,base,arg} from './tools.mjs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {definition} from '../../docs/lab/ruhl/guide.js';
import {sha} from '../../docs/lab/ruhl/pin.js';
const source=arg('--source');
assert.ok(source,'Provide --source /path/to/pinned/RUHL');
const native=spawnSync(process.env.PYTHON||'python3',['-B',fileURLToPath(new URL('./native.py',import.meta.url)),source,'--pipe'],{
  env:{...process.env,OPENBLAS_NUM_THREADS:'1',MKL_NUM_THREADS:'1',OMP_NUM_THREADS:'1',VECLIB_MAXIMUM_THREADS:'1'},maxBuffer:24*1024**2});
assert.equal(native.status,0,String(native.stderr));
const ref=JSON.parse(native.stdout);
const browser=await launch();
const sha256=x=>createHash('sha256').update(x).digest('hex');
function rgb(packet){
  assert.deepEqual([packet.w,packet.h],[640,480]);
  const runs=packet.runs,raw=new Uint32Array(640*480);
  assert.equal(runs[0],0);
  for(let i=0;i<runs.length;i+=2)raw.fill(runs[i+1],runs[i],runs[i+2]??raw.length);
  const bytes=Buffer.alloc(3*raw.length);
  for(let i=0;i<raw.length;i++){
    const x=raw[i];bytes[3*i]=x&255;bytes[3*i+1]=(x>>>8)&255;bytes[3*i+2]=(x>>>16)&255;
  }
  assert.equal(sha256(bytes),packet.sha);
}
function err(a,b){
  assert.equal(a.length,b.length);
  return Math.max(0,...a.map((v,i)=>Math.abs(v-b[i])));
}
const max={},changes=[],passes=[];
const result={upstream:sha,native:ref.version,chrome:browser.version(),cases:passes,maxAbs:max,
  countDifferences:changes,stops:0,commands:0,calls:0,headImages:0,wristImages:0,checks:0,
  ik:0,swappedCandidates:0,peakCheckM:0,peakCheckXM:0};
function peak(key,value,tol){
  if(!Number.isFinite(value)||value>tol)throw Error(key+' max '+value+' > '+tol);
  max[key]=Math.max(max[key]||0,value);
}
function compare(a,b,k='',context){
  if(typeof a==='number'){
    // Report the raw candidate order separately. motion.down tries two
    // opposite wrist bearings and chooses one before issuing a command.
    if(k==='solution')return;
    const d=Math.abs(a-b);
    if(k==='n'&&d!==0){
      const {x,y,i,kind,direction}=context;
      assert.equal(x.kind,'ik');
      assert.ok(y.calls[i].path.endsWith('down › <lambda@74>')&&d===1);
      changes.push({kind,direction,stop:x.idx+1,line:x.pos,path:x.calls[i].path,
        native:a,browser:b});
      return;
    }
    const tol=['votes','cost'].includes(k)?.02:
      ['q','goal','links','rotation'].includes(k)?1e-5:
      ['xy','tcp','point','delta','peak','predicted','residual','velocity','height','org'].includes(k)?1e-6:0;
    if(d||tol)peak(k,d,tol);
  }else if(Array.isArray(a)){
    assert.equal(a.length,b.length,k);
    for(let i=0;i<a.length;i++)compare(a[i],b[i],k,k==='calls'?{...context,i}:context);
  }else if(a&&typeof a==='object'){
    assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort());
    for(const key of Object.keys(a))compare(a[key],b[key],key,context);
  }else assert.equal(a,b,k);
}
try{
  const page=await browser.newPage();
  await page.route(new URL('ruhl-check.html',base).href,r=>r.fulfill({body:'<!doctype html><title>RUHL</title>',contentType:'text/html'}));
  await page.goto(new URL('ruhl-check.html',base).href);
  result.wasm=await page.evaluate(async()=>{
    const {init}=await import('./lab/ruhl/engine.js');
    const engine=await init(new AbortController().signal);
    window.runRuhl=async(c,live)=>{
      const steps=[],it=(live?engine.run:engine.review)(c);
      try{
        for(;;){
          const e=(await it.next()).value;
          steps.push(e);
          if(e.last)break;
        }
      }finally{it.return()}
      return JSON.stringify(steps);
    };
    const {files,...meta}=engine.info;
    return meta;
  });
  assert.equal(result.wasm.live,true);
  for(const trial of ref.cases){
    const {kind,direction,events}=trial,c={kind,direction};
    const [raw,identical]=await page.evaluate(async c=>{
      const a=await window.runRuhl(c,true),b=await window.runRuhl(c,false);
      return [a,a===b];
    },c);
    assert.ok(identical,'Live / buffered mismatch');
    const got=JSON.parse(raw);
    assert.equal(got.length,events.length);
    const rows=definition(c,e=>e).lines;
    const inputs=[],control=[];
    let maxQ=0,maxTCP=0,swapped=0;
    for(const [i,y]of got.entries()){
      const x=events[i];
      assert.equal(x.idx,i);
      assert.equal(x.pos,y.pos);assert.equal(x.file,y.file);assert.equal(x.owner,y.owner);
      assert.ok(rows.some(r=>r[0]===y.pos&&r[3]===y.file));
      compare(x,y,'',{kind,direction,x,y});
      result.calls+=y.calls.reduce((acc,f)=>acc+f.n,0);
      if(y.kind==='ik'){
        const d=err(x.solution,y.solution);
        peak('rawCandidateRad',d,Math.PI+1e-5);
        let ordered=d;
        if(d>1e-5){
          const other=got[y.index%2?i+1:i-1];
          assert.equal(other.kind,'ik');
          assert.deepEqual(other.point,y.point);
          ordered=err(x.solution,other.solution);swapped++;
        }
        peak('pairedCandidateRad',ordered,1e-5);
      }
      if(y.kind==='command'){
        maxQ=Math.max(maxQ,err(x.arm.q,y.arm.q));
        maxTCP=Math.max(maxTCP,err(x.arm.tcp,y.arm.tcp));
        control.push([y.frame,y.label,y.k,y.arm.q,y.arm.gap,y.arm.tcp]);
      }
      if(y.kind==='fk')assert.ok(err(y.tcp,control.at(-1).at(-1))<1e-12);
      if(y.kind==='score')assert.equal(y.cost<1.24,x.cost<1.24);
      if(y.rgb){
        rgb(y.rgb);inputs.push(y.rgb.sha);result.headImages++;
        for(const r of Object.values(y.wrists||{})){rgb(r);inputs.push(r.sha);result.wristImages++}
      }
    }
    const end=got.at(-1);
    assert.equal(end.last,true);assert.equal(end.commands,control.length);
    const checks=['clear','phone','display','cup','handle'].includes(kind)?13:kind==='dish'?12:0;
    assert.equal(end.checks,checks);
    if(checks===13)result.peakCheckM=Math.max(result.peakCheckM,end.peak);
    if(checks===12)result.peakCheckXM=Math.max(result.peakCheckXM,end.peak);
    result.stops+=got.length;result.commands+=end.commands;result.ik+=end.ik;
    result.checks+=checks;result.swappedCandidates+=swapped;
    passes.push({...c,assertions:'pass',stops:got.length,images:end.shots,agentFrames:end.frame,commands:end.commands,
      ik:end.ik,swappedCandidates:swapped,checks,peakCheckM:end.peak,maxJointRad:maxQ,maxTcpM:maxTCP,
      imagesSHA:sha256(inputs.join('')),browserCommandSHA:sha256(JSON.stringify(control))});
    console.log(kind,direction,got.length,'stops, max joint / tip',maxQ,maxTCP);
  }
  assert.equal(result.cases.length,16);
  if(arg('--out'))writeFileSync(arg('--out'),JSON.stringify(result,null,2)+'\n');
  console.log('All tests passed',result.stops,result.commands,result.checks,'changed calls',changes.length);
}finally{await browser.close()}
