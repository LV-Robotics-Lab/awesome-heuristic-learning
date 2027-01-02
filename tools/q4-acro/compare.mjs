// Published report, fresh native TypeScript and browser TypeScript, same seeds.
// Keep all failures and publish paired measurements. The author's report
// includes aggregate perturbation metrics, not all 3,392 individual rows.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {sha,repo} from '../../docs/lab/q4flight/pins.js';
const [root,local,web,out,wasm]=process.argv.slice(2);
if(!out||!wasm)throw Error('node compare.mjs CHECKOUT NATIVE.json CHROME.json OUTPUT_DIR NODE-WASM.json');
const report=readFileSync(resolve(root,'reports/mujoco.json'));
const digest=createHash('sha256').update(report).digest('hex');
assert.equal(digest,'77534ba86c563557c2dade4bd92a69eb1760e9626a3c84c1e443395e2c13c92c');
const a=JSON.parse(report),n=JSON.parse(readFileSync(local)),b=JSON.parse(readFileSync(web));
assert.equal(n.sha,sha);assert.equal(b.sha,sha);assert.equal(a.version,'4.2.0');
assert.equal(n.engine,'native');assert.equal(b.engine,'chrome');
assert.equal(n.fast,false);assert.equal(b.fast,false);
assert.equal(b.trace.differing,0);assert.equal(b.trace.quarterTicks,b.trace.ticks*4);
assert.ok(b.trace.probes>0);
const z=JSON.parse(readFileSync(wasm));
assert.equal(z.sha,sha);assert.equal(z.engine,'wasm');assert.equal(z.fast,false);
const engines=['native','chrome','wasm'];
const fields=['pass','contacts','groundMm','gapMm','conservativeGapMm','centerErrorDeg','rotationDeg','positionErrorMm','velocityMmS','attitudeErrorDeg','minRotorN','maxRotorN'];
const csv=[['mode','seed',...engines.flatMap(engine=>fields.map(k=>engine+'_'+k))].join(',')];
const byMode=(arr,mode)=>arr.find(x=>x.mode===mode);
const compared=['groundMm','gapMm','conservativeGapMm','centerErrorDeg','rotationDeg','positionErrorMm','velocityMmS','attitudeErrorDeg','minRotorN','maxRotorN'];
const trials=[],negative=[],sensitivity=[];
const maxima={},nvm={},bvm={};
const columns=[['positionM',3],['quaternion',4],['velocityMps',3],['rateRadS',3],['rotorPhaseRad',4],
  ['rotorSpeedRadS',4],['meanThrustN',4],['rotationDeg',1]];
const labels=columns.flatMap(([key,count])=>Array(count).fill(key));
assert.equal(labels.length,26);
function frames(mode){
  const paths=[local,web,wasm].map(f=>f+'.'+mode+'.f64');
  const scalars=(1+b.trace.modes[mode].duration)*labels.length;
  const hashes={},streams=paths.map((p,i)=>{
    const data=readFileSync(p);
    hashes[engines[i]]=createHash('sha256').update(data).digest('hex');
    assert.equal(data.byteLength,scalars*8,p);
    return new Float64Array(data.buffer,data.byteOffset,scalars);
  });
  const diff=(x,y)=>{
    const maxAbs=Object.fromEntries(columns.map(([key])=>[key,0]));
    let different=0;
    for(let i=0;i<x.length;i++){
      if(x[i]!==y[i])different++;
      const name=labels[i%labels.length],d=Math.abs(x[i]-y[i]);
      assert.ok(Number.isFinite(d),name);
      if(d>maxAbs[name])maxAbs[name]=d;
    }
    return {different,maxAbs};
  };
  const [cpu,chrome,node]=streams;
  return {scalars,hashes,nativeChrome:diff(cpu,chrome),nativeWasm:diff(cpu,node),wasmChrome:diff(node,chrome)};
}
function delta(a,b,target){
  for(const k of compared){
    if(a[k]===undefined&&b[k]===undefined)continue;
    assert.ok(Number.isFinite(a[k])&&Number.isFinite(b[k]),k);
    const abs=Math.abs(a[k]-b[k]);
    target[k]=Math.max(target[k]??0,abs);
  }
}
const sample=o=>Object.fromEntries(fields.filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]));
let agreed=0,paired=0;
for(const p of a.current){
  const {mode}=p;
  const native=byMode(n.current,mode),chrome=byMode(b.current,mode);
  const nodeWasm=byMode(z.current,mode);
  assert.ok(p.pass&&native.pass&&chrome.pass&&nodeWasm.pass);
  const run=byMode(a.trials,mode),r=byMode(n.summary,mode),w=byMode(b.summary,mode);
  const A=n.sweep[mode],B=b.sweep[mode],C=z.sweep[mode];
  assert.equal(run.count,C.length);
  assert.equal(run.count,A.length);assert.equal(run.count,B.length);
  const max={};
  for(const [i,x] of A.entries()){
    const y=B[i],u=C[i];
    assert.equal(u.mode,mode);assert.equal(u.seed,i);
    assert.equal(x.mode,mode);assert.equal(y.mode,mode);
    assert.equal(x.seed,i);assert.equal(y.seed,i);
    if(x.pass===y.pass&&x.pass===u.pass)agreed++;
    paired++;
    delta(x,y,max);delta(x,y,maxima);delta(x,u,nvm);delta(y,u,bvm);
    csv.push([mode,i,...[x,y,u].flatMap(r=>fields.map(k=>typeof r[k]==='number'?+r[k].toPrecision(12):r[k]))].join(','));
  }
  const summary=({closestRun,...v})=>v;
  const refDelta={},webDelta={},wasmDelta={};
  delta(p,nodeWasm,wasmDelta);
  delta(p,native,refDelta);delta(p,chrome,webDelta);
  trials.push({mode,nominal:{published:sample(p),native:sample(native),chrome:sample(chrome),wasm:sample(nodeWasm),frames:frames(mode),
    maxAbsVsPublished:{native:refDelta,chrome:webDelta,wasm:wasmDelta}},
    seeded:{published:summary(run),native:summary(r),chrome:summary(w),wasm:summary(byMode(z.summary,mode)),nativeChromeMaxAbs:max}});
}
assert.equal(paired,3392);assert.equal(trials.length,8);
for(const p of a.negativeControls){
  const x=byMode(n.negative,p.mode),y=byMode(b.negative,p.mode);
  const m=byMode(z.negative,p.mode);
  for(const v of [x,y,m]){
    assert.equal(v.axis,p.axis);assert.equal(v.sizeMm,p.sizeMm);
    assert.ok(v.signedDistanceMm<0);
    assert.deepEqual(v.pair.slice().sort(),p.pair.slice().sort());
    assert.ok(Math.abs(v.firstContactMs-p.firstContactMs)<1e-6);
  }
  negative.push({mode:p.mode,axis:p.axis,sizeMm:p.sizeMm,pair:p.pair,
    firstContactMs:[p,x,y,m].map(v=>v.firstContactMs),signedDistanceMm:[p,x,y,m].map(v=>v.signedDistanceMm)});
}
for(const [i,p] of a.convergence.entries()){
  const x=n.sensitivity[i],y=b.sensitivity[i];
  assert.equal(x.length,p.samples.length);assert.equal(y.length,p.samples.length);
  const rows=[];
  for(const [j,s] of p.samples.entries()){
    const r=x[j],w=y[j],u=z.sensitivity[i][j];
    for(const v of [r,w,u]){
      assert.equal(v.mode,p.mode);assert.equal(v.seed,p.seed);
      assert.equal(v.stepMs,s.stepMs);assert.equal(v.contacts,s.contacts);
    }
    rows.push({stepMs:s.stepMs,gapMm:[s,r,w,u].map(k=>k.gapMm),centerMs:[s,r,w,u].map(k=>k.centerMs)});
  }
  sensitivity.push({mode:p.mode,seed:p.seed??null,rows});
}
const {modes,sites,contacts,...trace}=b.trace;
trace.observedSites=sites.length;
trace.byMode=Object.fromEntries(Object.entries(modes).map(([k,m])=>[k,{ms:m.duration,phaseCalls:m.sites,calibration:m.probes}]));
const summary={repo,sha,reportSHA256:digest,mujoco:a.version,integrator:a.integrator,
  stepMs:a.stepMs,controlMs:a.controlMs,node:n.node,native:n.platform+'/'+n.arch,
  browser:b.browser,browserSource:b.source,paired,agreed,seededNativeChromeMaxAbs:maxima,
  seededNativeWasmMaxAbs:nvm,seededChromeWasmMaxAbs:bvm,
  trace,trials,measurementOrder:['published',...engines],negative,sensitivity};
mkdirSync(out,{recursive:true});
writeFileSync(resolve(out,'pairs.csv'),csv.join('\n')+'\n');
writeFileSync(resolve(out,'results.json'),JSON.stringify(summary,null,2)+'\n');
console.log('Paired comparisons',paired,'pass decisions in agreement',agreed,'trace differences',trace.differing);
for(const {mode,seeded:{native:x,chrome:y}} of trials)
  console.log(mode,x.count,x.failed.length,y.failed.length,x.minGateGapMm??'-',y.minGateGapMm??'-');
console.log(maxima);
assert.equal(agreed,paired);assert.ok(trials.every(({seeded:x})=>!x.native.failed.length&&!x.chrome.failed.length&&!x.wasm.failed.length));
