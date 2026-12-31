// Check every stop against the pinned JS, Python and published reference metrics.
// Usage: PYTHON=python3 node tools/evolved-nir/check.mjs [upstream checkout]
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createBundleFromBuffers,predictSpectrum,applyPerturbation,evaluateHoldoutBatch}
  from '../../docs/lab/evolved-nir/nirEngine.js';
import {runSteps,options,modes,remote} from '../../docs/lab/evolved-nir/engine.js';
import {hashes,sha} from '../../docs/lab/evolved-nir/manifest.js';

const dir=dirname(fileURLToPath(import.meta.url));
const local=name=>readFileSync(resolve(dir,'../../docs/lab/evolved-nir',name));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
let fixture;
const table=async path=>{
  let source=process.argv[2]?readFileSync(resolve(process.argv[2],path)) :
    Buffer.from(await (await fetch(remote.replace('app/public/data/nir_v2_showcase.json',path))).arrayBuffer());
  const hash=path.startsWith('results')?'edcdf41e2db245eafeb5b33c9e1e7c0a11c9f18f1456b6f84531715ae8f2d273':hashes['nir_v2_showcase.json'];
  assert.equal(digest(source),hash,path);
  if(path.endsWith('showcase.json'))fixture=source;
  return JSON.parse(source);
};
for(const [name,hash] of Object.entries(hashes)){
  if(name!=='nir_v2_showcase.json')assert.equal(digest(local(name)),hash,name);
}
const source=await table('app/public/data/nir_v2_showcase.json');
const verdict=await table('results/holdout_verdict.json');
const bundled=JSON.parse(local('bundle.json'));
assert.equal(digest(local('best_candidate.py.txt')),verdict.integrity.best_candidate_sha256);
assert.deepEqual(Object.keys(bundled.datasets),['tecator']);
assert.equal(bundled.datasets.tecator.python_holdout_preds,undefined);
assert.deepEqual(bundled.datasets.tecator.holdout_X,source.datasets.tecator.holdout_X);
assert.deepEqual(bundled.weights_manifest,source.weights_manifest);
assert.equal(bundled.gate.verdict,verdict.verdict);
assert.equal(bundled.gate.limit,verdict.thresholds.max_cv_to_holdout_gap_pct);
assert.deepEqual(bundled.gate.gaps,verdict.decision.overfit_targets_gap_pct);
const buf=local('nir_v2_weights.bin');
const bundle=createBundleFromBuffers(source,buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length));
const inputs={}, expected={}, routes={},records={},counts={};
const references={};
const same=(a,b)=>assert.ok(Object.is(a,b),a+' vs '+b);
for(const [dataset,data] of Object.entries(bundle.datasets)){
  const channel=Math.floor(data.wavelengths_nm.length/2);
  assert.equal(data.n_holdout,data.holdout_X.length);
  for(const target of data.targets){
    const key=dataset+'.'+target;
    inputs[key]={};expected[key]={};
    records[key]={n:data.n_holdout};
    references[key]={};
    for(const mode of modes){
      const opts=options(bundle,dataset,target,mode,channel);
      let batch=evaluateHoldoutBatch(bundle,dataset,target,opts);
      const predictions=[],xs=[],perRoute={};
      for(let i=0;i<data.n_holdout;i++){
        const cfg={dataset,target,mode,channel,i};
        const x=applyPerturbation(data.holdout_X[i],{...opts,seed:7+i}).perturbed;
        const y=predictSpectrum(bundle,dataset,target,x);
        const events=Array.from(runSteps(bundle,cfg)),last=events.at(-1);
        assert.equal(events[0].pos,229);
        assert.equal(last.pos,205);
        assert.ok(last.last&&!events.slice(0,-1).some(e=>e.last));
        assert.deepEqual(events[0].state.x,x);
        assert.deepEqual(last.state.x,y.despikedSpectrum);
        assert.deepEqual(last.state.curve,y.correctedSpectrum);
        same(last.state.pred,y.pred);same(y.pred,batch.preds[i]);
        same(last.state.regime,y.regime);same(last.state.repaired,y.spikesRepaired);
        same(last.state.shift,y.slipChannels);same(last.state.rough,y.roughness);
        assert.equal(events.filter(e=>e.pos===102).length,y.spikesRepaired);
        assert.equal(events.filter(e=>e.pos===161).length,y.regime.startsWith('noisy')?2:3);
        assert.equal(events.some(e=>e.pos===195),y.regime.startsWith('noisy'));
        assert.equal(events.some(e=>e.pos===200),y.regime==='slipped');
        assert.ok(events.some(e=>e.calls.some(c=>c.path==='predictSpectrum › evaluate › view › rows')));
        for(const event of events){
          assert.ok(event.owner && event.pos);
          assert.ok((event.pos<203||event.pos===229)?event.state.pred===undefined:Number.isFinite(event.state.pred));
          counts[event.pos]=(counts[event.pos]||0)+1;
        }
        perRoute[y.regime]=(perRoute[y.regime]||0)+1;
        routes[y.regime]=(routes[y.regime]||0)+1;
        xs.push([...x]);predictions.push([y.pred,y.regime,y.roughness,y.slipChannels]);
      }
      inputs[key][mode]=xs;
      expected[key][mode]=predictions;
      references[key][mode]={rmsep:batch.rmsep,route:perRoute};
    }
  }
}
const py=spawnSync(process.env.PYTHON||'python3',[resolve(dir,'reference.py')],{
  input:JSON.stringify(inputs),encoding:'utf8',maxBuffer:16*1024*1024,
  env:{...process.env,OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1',MKL_NUM_THREADS:'1',
    VECLIB_MAXIMUM_THREADS:'1',PYTHONDONTWRITEBYTECODE:'1'}});
if(py.status!==0)throw Error(py.stderr || String(py.error));
const {runs,...versions}=JSON.parse(py.stdout);
for(const [key,r] of Object.entries(records)){
  const [dataset,target]=key.split('.');
  const sourceData=source.datasets[dataset];
  const reference=sourceData.python_holdout_preds[target];
  const released=verdict.same_instrument[dataset].models.hl_winner[target];
  const maskTarget=verdict.interpretability.per_target[key];
  const bands=runs[key].bands;
  r.cv= released.cv_rmsep;
  r.publishedRMSEP=released.holdout_rmsep;
  r.cleanRMSEP=references[key].clean.rmsep;
  r.gapPct=100*(r.cleanRMSEP/r.cv-1);
  r.exceeds25=r.gapPct>bundled.gate.limit;
  assert.equal(r.exceeds25,key in bundled.gate.gaps);
  r.maskedRMSEP=references[key].mask.rmsep;
  r.maskedPublished=maskTarget.rmsep_ablated;
  r.maxAbsAuthorsPred=Math.max(...reference.map((v,i)=>Math.abs(v-expected[key].clean[i][0])));
  assert.ok(r.maxAbsAuthorsPred<1e-6&&Math.abs(r.cleanRMSEP-r.publishedRMSEP)<1e-7);
  assert.ok(Math.abs(r.maskedRMSEP-r.maskedPublished)<1e-5);
  r.bandErrors=bands.map((b,i)=>{
    const orig=maskTarget.top3_bands[i];
    assert.equal(+b.start_nm.toFixed(3),+orig.start_nm.toFixed(3));
    assert.equal(+b.end_nm.toFixed(3),+orig.end_nm.toFixed(3));
    return Math.abs(orig.weight-b.weight);
  });
  assert.ok(Math.max(...r.bandErrors)<1e-6,key+' sensitivity');
  r.modes=references[key];
  for(const mode of modes){
    const got=runs[key].results[mode];
    let p=0,q=0,shift=0,mismatch=0;
    for(const [i,[pr,route,rough,d]] of expected[key][mode].entries()){
      const [v,actual,s,f]=got[i];
      if(route!==actual)mismatch++;
      p=Math.max(p,Math.abs(pr-v));q=Math.max(q,Math.abs(rough-s));shift=Math.max(shift,Math.abs(d-f));
    }
    assert.equal(mismatch,0,key+' '+mode+' branch');
    assert.ok(p<(mode==='clean'?1e-6:5e-5),key+' '+mode+' native Python');
    Object.assign(r.modes[mode],{maxAbsPredictionVsPython:p,routeMismatch:mismatch,
      maxAbsRoughness:q,maxAbsSlip:shift});
    console.log(key,mode,p,mismatch,q,shift);
  }
}
const out={sha,node:process.version,...versions,predictions:Object.values(routes).reduce((a,b)=>a+b),
  jsVsTraceMaxAbs:0,routes,stopVisits:counts,gate:bundled.gate,targets:records};
if(process.argv[3]){
  const {chromeCheck}=await import('./chrome.mjs');
  out.browser=await chromeCheck(process.argv[3],expected,source,modes,fixture,bundle.models['tecator.fat']);
  console.log(JSON.stringify(out.browser));
}
writeFileSync(resolve(dir,'results.json'),JSON.stringify(out,null,2)+'\n');
