// Writes terminal metrics and compact per-case audit evidence. Never embed
// control words, sampled contacts, poses or sensor streams in the gallery.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {jobs} from './check.mjs';
import {summary} from '../../docs/lab/zllm-gait/outcome.js';
import {pin} from '../../docs/lab/zllm-gait/pin.js';
import {scenes} from '../../docs/lab/zllm-gait/scenes.js';

const tools=fileURLToPath(new URL('.',import.meta.url));
const runtime=resolve(tools,'../../docs/lab/zllm-gait');
const sha=data=>createHash('sha256').update(data).digest('hex');
const url=(path)=>join(runtime,path);
const write=process.argv.includes('--write');
const quick=process.argv.includes('--incomplete');
const args=process.argv.slice(2).filter(a=>!a.startsWith('--'));
const read=(root,name)=>JSON.parse(readFileSync(join(root,name)));
const sum=(rows,fn)=>rows.reduce((n,r)=>n+fn(r),0);
const peak=(rows,fn)=>Math.max(0,...rows.map(fn));
const freq=(rows,fn)=>rows.filter(fn).length;
const unique=(rows,fn)=>[...new Set(rows.map(fn))];
const send=(path,data)=>{
  if(write)writeFileSync(path,data);
  else if(!quick)assert.equal(readFileSync(path,'utf8'),data,path);
};
const words={input:85,command:66,can_tx:144,camera:10,navigation:11};
const entries=dir=>readdirSync(dir).filter(f=>/^(scalar-)?\d\d\.json$/.test(f)).sort().map(f=>read(dir,f));

function validate(r){
  assert.equal(r.policy,pin.policy_id);
  assert.equal(sha(gunzipSync(readFileSync(url(r.wasm+'.bin')))),pin.wasm[r.wasm]);
  const row=jobs[r.index],preset=scenes[row.case];
  if(!quick)assert.equal(!!r.rhythm,!!row.rhythm,'missing extra walking_metrics run');
  if(r.rhythm)assert(r.rhythm.rejudge.max<1e-6,'rhythm disagreement');
  const key=preset.slice(0,3).join('-');
  const model=gunzipSync(readFileSync(url('models/'+key+'.bin')));
  assert.equal(sha(model),preset[3]);assert.equal(key,r.scenario.name);
  const cfg=JSON.parse(model.subarray(4,4+model.readUInt32LE(0)));
  assert.equal(cfg.modelHash,r.model);
  assert.deepEqual(r.scenario,{name:key,camera:row.camera??cfg.camera,
    fps:row.fps??cfg.fps,slot:row.slot??cfg.phase/1000,plant:row.plant??'electric'});
  assert.equal(Math.min(r.host.count,r.web.count),r.drift.common);
  assert.equal(r.drift.bits.command_due_ns.words+r.drift.bits.applied_ns.words,0);
  assert(r.inputNoise.max<1e-12);assert(r.rejudge.max<1e-7);
  assert.equal(!!r.optical,r.scenario.camera!=='off');
  assert.equal(r.web.captured-r.web.lost>=r.web.delivered,true);
  for(const [k,a] of Object.entries(r.controller)){
    assert(words[k]);assert('words' in a);
    assert.deepEqual(a,r.plainController[k]);
    assert.equal(a.words,0,'same packet mismatch '+r.index+' '+k);
  }
  for(const k of ['input','command','can_tx'])assert(k in r.controller);
  assert.equal(r.scenario.camera!=='off','camera' in r.controller);
  assert.equal(cfg.index>=4,'navigation' in r.controller);
}
function aggregate(records){
  const native=r=>r.host.metrics.success,chrome=r=>r.web.metrics.success;
  const mismatch=records.filter(r=>native(r)!==chrome(r)).map(r=>r.index);
  const host=sum(records,r=>r.host.count),web=sum(records,r=>r.web.count);
  const keys=Object.fromEntries(Object.entries(words).map(([k,w])=>{
    const rows=records.filter(r=>r.controller[k]);
    const compared=sum(rows,r=>r.host.count);
    return [k,{frames:compared,words:w*compared,changedWords:sum(rows,r=>r.controller[k].words),
      changedFrames:sum(rows,r=>r.controller[k].frames)}];
  }));
  const shots=sum(records,r=>r.optical?.frames||0);
  const agg=key=>sum(records,r=>r.optical?.[key]||0);
  const optical=key=>sum(records,r=>r.optical?r.optical.frames*r.optical[key]:0)/Math.max(1,shots);
  return {
    cases:records.length,matched:records.length-mismatch.length,disagree:mismatch,
    bothPass:freq(records,r=>native(r)&&chrome(r)),nativePass:freq(records,native),
    chromePass:freq(records,chrome),bothFail:freq(records,r=>!native(r)&&!chrome(r)),
    hostTicks:host,webTicks:web,webSubsteps:8*web,common:sum(records,r=>r.drift.common),
    motionDisagree:records.filter(r=>r.host.metrics.motion_pass!==r.web.metrics.motion_pass).map(r=>r.index),
    commandDrift:sum(records,r=>r.drift.bits.command.frames),
    maxBaseOffset:peak(records,r=>r.drift.baseMax),maxLegOrArmOffset:peak(records,r=>r.drift.jointMax),
    disagreeSupportSamples:sum(records,r=>r.drift.contactMismatches),
    firstControlDrift:records.map(r=>[r.index,r.drift.bits.command.first?.[0]??null]),
    paired:keys,
    samePose:{captures:shots,delivered:agg('delivered'),channels:shots*57600,
      mae:optical('mae'),worstChannel:peak(records,r=>r.optical?.peak??0),
      exactRatio:optical('zeros'),withinTwo:optical('withinTwo'),
      observationsDiffer:agg('viewFrames'),surface:agg('surface'),hazard:agg('hazard'),row:agg('row')},
    noise:{numbers:sum(records,r=>r.inputNoise.count),changed:sum(records,r=>r.inputNoise.changed),
      max:peak(records,r=>r.inputNoise.max)},
    rejudge:{fields:sum(records,r=>r.rejudge.observed),max:peak(records,r=>r.rejudge.max)},
  };
}

function compact(r){
  // Preserve all metrics including failures, same-input and pose comparisons.
  const {index,scenario,model,host,web,drift,controller,schedule,noise,inputNoise,rejudge,optical}=r;
  const {calls,events,...outcomes}=web;
  return {index,scenario,model,host,web:outcomes,drift,controller,
    schedule,noise,inputNoise,rejudge,optical,rhythm:r.rhythm};
}
if(!args.length)throw Error('Provide the numeric/ directory, optionally also a scalar/ directory');
const records=entries(args[0]),fallback=args[1]?entries(args[1]):[];
if(!quick)assert.deepEqual(records.map(r=>r.index),jobs.map((_,i)=>i));
assert.equal(sha(readFileSync(url('source.bin'))),pin.sourcesHash);
for(const r of [...records,...fallback])validate(r);
const ref=records.map(r=>({index:r.index,...r.scenario,native:{
  ...summary(r.host.metrics),rhythm:r.rhythm?.host.summary
}}));
assert.equal(new Set(records.map(r=>JSON.stringify(r.scenario))).size,ref.length);
const config={
  upstream:pin.pins,policy:pin.policy_id,sources:pin.sourcesHash,wasm:pin.wasm,
  chrome:unique(records,r=>r.chrome),native:unique(records,r=>r.native),pyodide:unique(records,r=>r.version),
  fast:unique(records,r=>r.wasm),bare:unique(records,r=>r.plainHash),
  paired:'Compare original Native packets and delivered RGB in a separate control session. Both bare and traced C receive the same inputs. Words are 32-bit.',
  optics:'Compare the two renderers on each native exposure pose. Absolute error per RGB channel in [0,255].',
  drift:'Closed loops run independently. Positions in m and joint angles in rad. A first mismatch lists one-based tick, zero-based word, native bits and browser bits.',
  rejudge:'Apply evaluate.py in CPython to the complete browser run. Includes floating point and exact categorical checks.',
};
const result={config,all:aggregate(records),
  defaults:aggregate(records.filter(r=>Object.keys(jobs[r.index]).every(k=>k==='case'||k==='rhythm'))),
  field10:aggregate(records.filter(r=>r.index>=21&&r.index<31)),trials:records.map(compact)};
result.scalar=fallback.map(r=>{
  const a=records.find(x=>x.index===r.index);
  assert.equal(r.wasm,'scalar');
  assert.deepEqual(r.scenario,a.scenario);
  return {index:r.index,bare:r.plainHash,hash:r.web.rowDigest,
    sameHash:r.web.rowDigest===a.web.rowDigest,ticks:r.web.count,pass:r.web.metrics.success,
    x:r.web.metrics.distance_m,controller:r.controller,rejudge:r.rejudge};
});
const header='// Native terminal reference for the inspector. No controller input.\nexport const trials=[\n';
send(url('reference.js'),header+ref.map(o=>'  '+JSON.stringify(o)).join(',\n')+'\n];\n');
if(!quick)send(join(tools,'results.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({all:result.all,defaults:result.defaults.matched,
  field10:[result.field10.nativePass,result.field10.chromePass],
  scalar:result.scalar.map(r=>[r.index,r.sameHash])},null,2));
