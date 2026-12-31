// Run each independently simulated reference followed by one Chrome worker
// trial. No reference values are passed to the worker.
import assert from 'node:assert/strict';
import {browser} from './browser.mjs';
import {changes,compareReport,csv,emit,format,hash,reference,tail} from './reference.mjs';

function quaternionError(a,b,i){
  // Quaternion signs do not change a body pose. Chord lengths stay accurate
  // when the separation is tiny, unlike acos of an almost-unit dot product.
  const na=Math.hypot(a[i],a[i+1],a[i+2],a[i+3]),nb=Math.hypot(b[i],b[i+1],b[i+2],b[i+3]);
  assert.ok(na>0&&nb>0);
  let d=0,s=0;
  for(let j=i;j<i+4;j++){
    const x=a[j]/na,y=b[j]/nb;
    d+=(x-y)**2;
    s+=(x+y)**2;
  }
  return 4*Math.atan2(Math.sqrt(Math.min(d,s)),Math.sqrt(Math.max(d,s)))*180/Math.PI;
}

function compareFrames(a,b,{STRIDE,CHANNEL:ch,PART_NAMES:parts}){
  assert.equal(a.length,b.length);
  const u=new Uint32Array(a.buffer,a.byteOffset,a.length),v=new Uint32Array(b.buffer,b.byteOffset,b.length);
  const stats={frames:a.length/STRIDE,bitwiseFrames:0,differentValues:0,firstDifferentMs:'',contactsChanged:0,
    maxTorqueNm:0,maxJointRad:0,maxClearanceMm:0,maxBodyOriginMm:0,maxBodyAngleDeg:0};
  const telemetry={};
  const scalar=Object.entries(ch).filter(([,k])=>k<ch.torque);
  for(let i=0;i<a.length;i+=STRIDE){
    let changed=0;
    for(let j=i;j<i+STRIDE;j++)if(u[j]!==v[j])changed++;
    if(!changed){stats.bitwiseFrames++;continue}
    stats.differentValues+=changed;
    if(stats.firstDifferentMs==='')stats.firstDifferentMs=i/STRIDE;
    if(a[i+ch.contacts]!==b[i+ch.contacts])stats.contactsChanged++;
    for(const [key,k] of scalar)telemetry[key]=Math.max(telemetry[key]||0,Math.abs(a[i+k]-b[i+k]));
    stats.maxClearanceMm=Math.max(stats.maxClearanceMm,1000*Math.abs(a[i+ch.clearance]-b[i+ch.clearance]));
    for(let j=i+ch.torque;j<i+ch.angle;j++)stats.maxTorqueNm=Math.max(stats.maxTorqueNm,Math.abs(a[j]-b[j]));
    for(let j=i+ch.angle;j<i+ch.pose;j++)stats.maxJointRad=Math.max(stats.maxJointRad,Math.abs(a[j]-b[j]));
    for(let id=0;id<parts.length;id++){
      const p=i+ch.pose+7*id,q=p+3;
      const mm=1000*Math.hypot(a[p]-b[p],a[p+1]-b[p+1],a[p+2]-b[p+2]);
      stats.maxBodyOriginMm=Math.max(stats.maxBodyOriginMm,mm);
      if(a[q]!==b[q]||a[q+1]!==b[q+1]||a[q+2]!==b[q+2]||a[q+3]!==b[q+3])
        stats.maxBodyAngleDeg=Math.max(stats.maxBodyAngleDeg,quaternionError(a,b,q));
    }
  }
  return {stats,telemetry};
}

const source=process.argv[2],flags=new Set(process.argv.slice(3));
if(!source||[...flags].some(f=>!['--write','--probe','--exact','--smoke'].includes(f)))
  throw Error('node tools/g1flip/check.mjs /path/to/heuristic-learning [--write] [--probe] [--exact] [--smoke]');
const probe=flags.has('--probe'),smoke=flags.has('--smoke');
if(smoke&&flags.has('--write'))throw Error('Partial checks cannot generate release data');
const ref=await reference(source),{model}=ref;
const chrome=await browser(source,probe?'probe':'gallery');
const rows=[],cases=[],deltas=[],peaks={};
const sums={};
const jobs=smoke?ref.jobs.filter(j=>!j.options.extended&&j.options.ground===0):ref.jobs;
try{
  for(const job of jobs){
    const {group,index,options:{turns,ground,extended}}=job;
    const original=ref.run(job),referenceResult=ref.evaluate(job,original);
    const {motion,trace}=await chrome.run(job,model.STRIDE);
    const actual=ref.evaluate(job,motion);
    rows.push(actual);
    const diff=changes(referenceResult.row,actual.row);
    for(const change of diff)deltas.push({group,index,turns,ground,...change});
    const {stats,telemetry}=compareFrames(original.frames,motion.frames,model);
    for(const [key,v] of Object.entries(telemetry))peaks[key]=Math.max(peaks[key]||0,v);
    const samePhase=JSON.stringify(original.phases)===JSON.stringify(motion.phases);
    const stable=extended?tail(motion,model).passed:true;
    const prefix=extended?hash(motion.frames.subarray(0,(3601+400*(turns-1))*model.STRIDE))===rows[index].frameHash:true;
    const matchingVerdict=actual.row.passed===referenceResult.row.passed&&actual.row.failures===referenceResult.row.failures;
    if(trace){
      assert.equal(trace.cycles,motion.duration+1,'cycle count');
      assert.equal(trace.dynamics,motion.duration,'main physics calls');
      assert.equal(trace.observations,motion.duration+1,'sensor calls');
      assert.equal(trace.records,motion.duration+1,'record calls');
      assert.equal(trace.predictions>0,turns===1,'single-flip forecast');
      for(const [key,v] of Object.entries(trace))if(typeof v==='number')sums[key]=(sums[key]||0)+v;
    }
    cases.push({group,index,turns,ground,passed:actual.row.passed,audit:actual.audit,matchingVerdict,
      samePhase,stable:extended?stable:'',matchingPrefix:extended?prefix:'',flightMs:actual.row.flightMs,
      fieldsDiffering:diff.length,...stats,traceEvents:trace?.events,predictionSteps:trace?.predictions,
      referenceSHA256:referenceResult.frameHash,browserSHA256:actual.frameHash});
    console.log(group,index,actual.row.passed?'pass':actual.row.failures,'fields',diff.length,
      'exact',stats.bitwiseFrames+'/'+stats.frames,'max torque',stats.maxTorqueNm,'N m');
  }
}finally{await chrome.close()}

const sum=key=>cases.reduce((n,row)=>n+row[key],0);
const max=key=>Math.max(...cases.map(row=>row[key]));
const count=key=>cases.filter(r=>r[key]).length;
const exact=cases.filter(r=>r.referenceSHA256===r.browserSHA256).length;
const totals={
  runs:cases.length,passes:count('passed'),runtimePasses:count('audit'),matchingVerdicts:count('matchingVerdict'),
  matchingPhases:count('samePhase'),matchingExtendedPrefixes:count('matchingPrefix'),extendedStable:count('stable'),
  exactMotions:exact,frames:sum('frames'),exactFrames:sum('bitwiseFrames'),
  values:sum('frames')*model.STRIDE,differentValues:sum('differentValues'),
  changedContactSamples:sum('contactsChanged'),differentScoredFields:sum('fieldsDiffering'),
  maximumAbsoluteDifferences:{torqueNm:max('maxTorqueNm'),jointRad:max('maxJointRad'),
    clearanceMm:max('maxClearanceMm'),bodyOriginMm:max('maxBodyOriginMm'),bodyAngleDeg:max('maxBodyAngleDeg'),
    telemetry:peaks}
};
const summary={repo:ref.info.repo,revision:ref.info.revision,engine:ref.engine,
  node:process.version,platform:process.platform,arch:process.arch,chrome:chrome.version,
  execution:probe?'author TypeScript in Chrome':'gallery Runner.step in Chrome',
  comparison:totals,trace:probe?undefined:sums,published:smoke?undefined:compareReport(rows,ref.info)};
console.log(format(summary));
if(flags.has('--write')){
  const name=probe?'probe':'browser';
  emit(name+'.json',format(summary));
  emit(name+'.csv',csv(cases));
  emit(name+'-metrics.csv',csv(rows.map(r=>r.row)));
  emit(name+'-differences.csv',deltas.length?csv(deltas):'group,index,turns,ground,field,from,to,absolute\n');
}
assert.equal(totals.matchingVerdicts,jobs.length);
assert.equal(totals.passes,jobs.length);
assert.equal(totals.runtimePasses,jobs.length);
assert.equal(totals.matchingPhases,jobs.length);
assert.equal(totals.extendedStable,jobs.filter(j=>j.options.extended).length);
assert.equal(totals.matchingExtendedPrefixes,totals.extendedStable);
assert.equal(totals.changedContactSamples,0);
if(flags.has('--exact')){
  assert.equal(totals.differentScoredFields,0);
  assert.equal(totals.exactMotions,jobs.length);
  assert.equal(totals.differentValues,0);
}
