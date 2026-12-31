// Recompute both programs in Chrome. Check the live readbacks independently
// of the cross-runtime comparison in check.mjs.
import assert from 'node:assert/strict';
import {browser} from './browser.mjs';
import {csv,emit,format,reference} from './reference.mjs';

const source=process.argv[2],flags=new Set(process.argv.slice(3));
if(!source||[...flags].some(f=>!['--smoke','--write'].includes(f))||flags.size>1)
  throw Error('node tools/g1flip/parity.mjs /path/to/heuristic-learning [--write | --smoke]');
const ref=await reference(source);
const chrome=await browser(source,'pair');
const jobs=flags.has('--smoke')?ref.jobs.filter(j=>j.options.ground===0&&!j.options.extended):ref.jobs;
const rows=[];
try{
  for(const job of jobs){
    const {group,index,options:{turns,ground}}=job;
    const {motion,trace:{same}}=await chrome.run(job,ref.model.STRIDE);
    const {row,differences,frameHash}=ref.evaluate(job,motion);
    rows.push({group,index,turns,ground,...same,passed:row.passed,fieldsDiffering:differences.length,frameSHA256:frameHash});
    console.log(group,index,'different values',same.differentValues,'pose samples',same.differentPoseSamples,
      'pitch delays',same.delayedAngles,'gap delays',same.delayedClearances);
  }
}finally{await chrome.close()}
const sum=key=>rows.reduce((s,r)=>s+r[key],0);
const max=key=>Math.max(...rows.map(r=>r[key]));
const counts=['displayStarts','displaySenses','displayFrames','displaySteps','differentValues','differentPoseSamples','differentComSamples',
  'differentKneeSamples','differentContacts','differentClearances','delayedAngles','delayedClearances','fieldsDiffering'];
const report={repo:ref.info.repo,revision:ref.info.revision,engine:ref.engine,chrome:chrome.version,
  runs:rows.length,passed:sum('passed'),runtimePasses:sum('runtimePass'),identicalMetadata:sum('identicalMetadata'),
  samples:sum('displayFrames'),comparedValues:sum('displayFrames')*ref.model.STRIDE,
  ...Object.fromEntries(counts.map(k=>[k,sum(k)])),maxDelayDeg:max('maxDelayDeg'),maxDelayClearanceMm:max('maxDelayClearanceMm')};
console.log(format(report));
if(flags.has('--write')){
  emit('parity.json',format(report));
  emit('parity.csv',csv(rows));
}
for(const k of ['passed','runtimePasses','identicalMetadata'])assert.equal(report[k],rows.length,k);
for(const k of counts.slice(4))assert.equal(report[k],0,k);
