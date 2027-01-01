import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {sha} from '../../docs/lab/q4flight/pins.js';

const [source,dir,dest]=process.argv.slice(2);
if(!dest)throw Error('node compare.mjs CHECKOUT OUTPUTS DESTINATION');
const hash=x=>createHash('sha256').update(x).digest('hex');
function original(file,h){
  const data=readFileSync(join(source,'reports',file+'.json'));
  assert.equal(hash(data),h);
  return JSON.parse(data);
}
const archive=original('circuit','e613e014f6e0eb69d0b47b751da0164f2980a23824601d356f717d2dada2456c');
const calibration=original('circuit-tuning','62da3efde8240cc115ab56742ec0568fc01f0073e0efbbbfad9783bf6a029aff');
const names=['native','wasm','chrome'];
const files=names.map(e=>JSON.parse(readFileSync(join(dir,e+'.json'))));
for(const [i,f] of files.entries()){
  assert.equal(f.engine,names[i]);assert.equal(f.fast,false);
  assert.equal(f.sha,sha);assert.equal(f.results.version,'4.2.0');
  assert.deepEqual(f.report.fitted,calibration.fitted);assert.equal(f.report.selected,2);
}
const [native,wasm,chrome]=files,types=['internal','reference'];
const csv=[['physics','case','index','quantity','native','node_wasm','chrome','unit']];
const gates=[['gate','tilt_deg','author_mid_ms','native_mid_ms','node_wasm_mid_ms','chrome_mid_ms',
  'author_gap_mm','native_gap_mm','node_wasm_gap_mm','chrome_gap_mm']];
const difference=(a,b)=>Math.abs(a-b);
const max=(v,w)=>Math.max(...v.map((e,i)=>difference(e,w[i])));
const close=(a,b,tol=1e-6)=>assert.ok(difference(a,b)<tol,a+' vs '+b);
const summary={
  sha,node:native.node,host:[native.platform,native.arch],browser:chrome.browser,delivery:chrome.source,
  chapters:{internal:'Aircraft, JS midpoint',reference:'MuJoCo 4.2.0, RK4, 4 x 0.25 ms'},
  counts:{perEngine:{nominal:1,seeded:64,continuousLaps:100}},
  generator:chrome.trace,gallery:chrome.page,sha256:{},outcomes:{},deltas:{},
  trials:files.map(f=>({engine:f.engine,selected:f.report.selected,boundsMm:f.report.trials.map(t=>t.boundMm),fitted:f.report.fitted,
    noTrim:f.report.baseline,shorter:f.results.negativeControl,perturbations:f.results.reference.trials,
    continuous:{steps:f.results.reference.endurance.steps,contacts:f.results.reference.endurance.contacts,minimumMm:f.results.reference.endurance.gapMm},
    convergence:f.results.convergence.map(c=>[c.stepMs,c.gapMm])}))
};
for(const type of types){
  const auth=archive[type],sets=files.map(f=>f.results[type]);
  const metric=type==='reference'?'gapMm':'boundMm';
  const aggregates=sets.map(s=>s.trials);
  const start=files.map(f=>f.rows[type]);
  const kinetic=[0,0,0,0,0,0,0,0];
  const diffs={maxTrialGapOrBoundMm:0,maxPerPortalMm:0,maxLapReturnMm:0};
  for(const s of sets){
    assert.equal(s.trials.count,64);assert.deepEqual(s.trials.failed,[]);
    assert.equal(s.endurance.rows.length,100);assert.equal(s.endurance.passes,1600);assert.equal(s.endurance.inversions,10100);
    if(type==='reference'){
      assert.equal(s.endurance.contacts,0);assert.equal(s.trials.contactRuns,0);
      close(s.endurance.gapMm,auth.endurance.gapMm);close(s.trials.minGapMm,auth.trials.minGapMm);
    }
    close(s.current[metric],auth.current[metric]);
    close(s.trials.minBoundMm,auth.trials.minBoundMm);
    for(const row of s.endurance.rows){
      const o=auth.endurance.rows[row.lap-1];
      assert.equal(row.passes,o.passes);assert.equal(row.inversions,o.inversions);
      close(row.positionMm,o.positionMm);
    }
  }
  for(let i=0;i<=64;i++){
    const rows=start.map(r=>r[i]),values=rows.map(r=>r[metric]);
    for(const r of rows){
      assert.equal(r.seed,i?i-1:undefined); assert.equal(r.inversions,101);
      assert.ok(r.boundMm>.2);
      if(type==='reference'){
        assert.equal(r.contacts,0);
        assert.ok(r.portalGapsMm.every(g=>g>.2));
      }
    }
    diffs.maxTrialGapOrBoundMm=Math.max(diffs.maxTrialGapOrBoundMm,difference(values[0],values[2]));
    if(type==='reference')diffs.maxPerPortalMm=Math.max(diffs.maxPerPortalMm,max(rows[0].portalGapsMm,rows[2].portalGapsMm));
    csv.push([type,i?'seed':'nominal',i?i-1:'',metric,...values,'mm']);
    const key=type+'-'+(i?i-1:'default');
    const probes=files.map(f=>f.samples[key]);
    assert.ok(probes.every(s=>s.length===25));
    for(let j=0;j<25;j++)for(const [index,[lo,hi]] of [[0,3],[3,7],[7,10],[10,13],[13,17],[17,21],[21,25],[25,26]].entries()){
      const sample=probes.map(s=>s[j].slice(lo,hi));
      kinetic[index]=Math.max(kinetic[index],max(sample[0],sample[2]));
    }
  }
  for(let i=0;i<100;i++){
    const laps=sets.map(s=>s.endurance.rows[i]),v=laps.map(r=>r.positionMm);
    diffs.maxLapReturnMm=Math.max(diffs.maxLapReturnMm,difference(v[0],v[2]));
    csv.push([type,'lap',i+1,'positionMm',...v,'mm']);
  }
  summary.deltas[type]={...diffs,nativeChromeCheckpointMax:Object.fromEntries(
    ['xyzM','quaternion','velocityMps','rateRadS','phaseRad','speedRadS','forceN','rollDeg'].map((n,i)=>[n,kinetic[i]]))};
  summary.outcomes[type]=sets.map((s,i)=>({engine:names[i],passes:s.trials.count-s.trials.failed.length,
    nominalMm:s.current[metric],minimumTrialMm:aggregates[i][type==='reference'?'minGapMm':'minBoundMm'],
    minSeed:start[i].slice(1).reduce((a,b)=>a[metric]<b[metric]?a:b).seed,
    finishMm:s.endurance.rows.at(-1).positionMm}));
  summary.sha256[type]=[...names.slice(0,2).map(k=>hash(readFileSync(join(dir,k+'.json.'+type+'.f64')))),chrome.hashes[type]];
}
for(let i=0;i<16;i++){
  const worlds=[archive,...files.map(f=>f.results)].map(r=>r.reference.current);
  const times=worlds.map(x=>x.hits[i].centerMs),gaps=worlds.map(x=>x.portalGapsMm[i]);
  for(const time of times)close(time,times[0],1e-4);
  for(const g of gaps)close(g,gaps[0]);
  gates.push([i+1,worlds[0].hits[i].tilt,...times,...gaps]);
}
for(const f of files){
  for(const [observed,known] of [[f.report.baseline,calibration.baseline],[f.results.negativeControl,archive.negativeControl]]){
    close(observed.atMs,known.atMs);close(observed.depthMm,known.depthMm);assert.deepEqual(observed.pair,known.pair);
  }
  for(const [i,r] of f.report.trials.entries())close(r.boundMm,calibration.trials[i].boundMm);
  for(const [i,r] of f.results.convergence.entries())close(r.gapMm,archive.convergence[i].gapMm);
}
assert.equal(chrome.page.starts,65);assert.equal(chrome.page.crossings,1040);
assert.equal(chrome.page.markers,1042);assert.equal(chrome.page.maxGapDeltaMm,0);
for(const [i,known] of [calibration.baseline,archive.negativeControl].entries()){
  const r=chrome.page.contacts[i];close(r.ms,known.atMs);close(r.depth,known.depthMm);assert.deepEqual(r.pair,known.pair);
}
assert.equal(chrome.trace.n,24000*29);assert.equal(chrome.trace.errors,0);
mkdirSync(dest,{recursive:true});
for(const [f,rows] of [['verified',csv],['portals',gates]])
  writeFileSync(join(dest,f+'.csv'),rows.map(row=>row.join(',')).join('\n')+'\n');
writeFileSync(join(dest,'comparison.json'),JSON.stringify(summary,null,2)+'\n');
console.log(summary.outcomes,summary.deltas,summary.sha256);
