// Independent serial run of the pinned TypeScript simulator and scorer.
// The checkout is read only. Keep one motion in memory and save no frames.
import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';

export const revision='b5f1c7910501565e7e289109d8d97fbe2b853379';
export const engineSHA='669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a';
export const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export const emit=(file,text)=>writeFileSync(new URL(file,import.meta.url),text);
export const format=value=>JSON.stringify(value,null,2)+'\n';
const root=process.env.G1FLIP_ROOT||fileURLToPath(new URL('../../',import.meta.url));
const vendor=pathToFileURL(resolve(root,'docs/lab/vendor/mj42')+sep);
const names=['flips','extended'];

function verified(directory){
  const git=(...args)=>execFileSync('git',['--no-optional-locks','-C',directory,...args],{maxBuffer:16*1024*1024});
  assert.equal(git('rev-parse','HEAD').toString().trim(),revision,'Check out the pinned upstream revision');
  const files=git('ls-tree','--name-only','-r',revision,'--','src/sim','package.json','tests/metrics.mjs',
    'tests/verify.mjs','tests/cases.mjs',...names.map(g=>'reports/'+g+'.csv')).toString().trim().split('\n');
  const hashes={};
  for(const path of files){
    const expected=git('show',revision+':'+path);
    assert.deepEqual(readFileSync(join(directory,path)),expected,'Source differs from pinned Git blob '+path);
    hashes[path]=hash(expected);
  }
  return {repo:'ZHT1235456/heuristic-learning',revision,files:hashes};
}

function reports(directory,group){
  const [fields,...body]=readFileSync(join(directory,'reports',group+'.csv'),'utf8').trimEnd().split(/\r?\n/);
  const columns=fields.split(',');
  assert.equal(columns.length,42);
  assert.equal(body.length,24);
  return body.map((row,index)=>{
    const data=row.split(',');
    assert.equal(data.length,columns.length);
    const object=Object.fromEntries(columns.map((name,i)=>[name,data[i]]));
    assert.equal(object.group,group);
    assert.equal(+object.index,index);
    return object;
  });
}

export function changes(from,to){
  const result=[];
  for(const key of new Set([...Object.keys(from),...Object.keys(to)])){
    const a=String(from[key]??''),b=String(to[key]??'');
    if(a===b)continue;
    const delta=a&&b&&Number.isFinite(+a)&&Number.isFinite(+b)?Math.abs(+a- +b):null;
    result.push({field:key,from:a,to:b,absolute:delta});
  }
  return result;
}

// Match the independent end-of-clip to 9.5 s stability checks. The test covers
// each millisecond in this interval, in addition to assess()'s last 200 ms.
export function tail(motion,model){
  const {STRIDE,CHANNEL:ch,RAD}=model;
  const {frames,turns,duration}=motion;
  const start=3600+400*(turns-1);
  let pitch=0,vx=0,vz=0,contacts=8;
  for(let ms=start;ms<=duration;ms++){
    const i=ms*STRIDE;
    pitch=Math.max(pitch,Math.abs(frames[i+ch.torsoPitch]/RAD+turns*360-4));
    vx=Math.max(vx,Math.abs(frames[i+ch.forwardSpeed]));
    vz=Math.max(vz,Math.abs(frames[i+ch.verticalSpeed]));
    contacts=Math.min(contacts,frames[i+ch.contacts]);
  }
  return {pitch,vx,vz,contacts,samples:duration-start+1,passed:pitch<3&&vx<.06&&vz<.03&&contacts>=6};
}

export async function reference(source){
  if(!source)throw Error('Provide a local checkout of ZHT1235456/heuristic-learning');
  const directory=resolve(source),info=verified(directory);
  const url=path=>pathToFileURL(join(directory,path)).href;
  const {simulate}=await import(url('src/sim/physics.ts'));
  const {assess,xml}=await import(url('tests/metrics.mjs'));
  const {cases:{presets}}=await import(url('tests/cases.mjs'));
  const {completed}=await import(url('src/sim/audit.ts'));
  const model=await import(url('src/sim/model.ts'));
  assert.equal(model.STRIDE,279);
  assert.equal(presets.length,8);
  const wasmBinary=gunzipSync(readFileSync(new URL('mujoco.bin',vendor)));
  assert.equal(hash(wasmBinary),engineSHA);
  const init=new URL('init.js',vendor);
  const {default:load}=await import(init);
  const mj=await load({wasmBinary});
  assert.equal(mj.mj_versionString(),'4.2.0');
  const engine={version:mj.mj_versionString(),wasmSHA256:engineSHA,initSHA256:hash(readFileSync(init))};
  const jobs=[];
  for(const group of names){
    const expected=reports(directory,group);
    for(const turns of [1,2,3])for(let ground=0;ground<presets.length;ground++){
      const extended=group==='extended',index=(turns-1)*presets.length+ground;
      const options={turns,ground,extended},row=expected[index];
      const surface=presets[ground];
      assert.equal(+row.turns,turns);
      assert.equal(+row.friction,surface.friction);
      assert.equal(+row.slopeDeg,surface.slope);
      assert.equal(+row.responseMs,surface.responseMs);
      assert.equal(+row.durationMs,extended?9500:3600+(turns-1)*400);
      jobs.push({group,index,options,expected:row});
    }
  }
  function run({options:{turns,ground,extended}}){
    return simulate(mj,xml,presets[ground],{turns,compensate:true,duration:extended?9500:undefined});
  }
  function evaluate(job,motion){
    assert.ok(motion.frames instanceof Float32Array);
    assert.equal(motion.frames.length,(motion.duration+1)*model.STRIDE);
    assert.equal(motion.duration,+job.expected.durationMs);
    assert.equal(motion.turns,job.options.turns);
    const row={group:job.group,index:job.index,durationMs:motion.duration,...assess(motion)};
    const differences=changes(job.expected,row);
    const audit=completed(motion);
    return {row,differences,audit,frameHash:hash(motion.frames)};
  }
  return {info,engine,model,presets,jobs,run,evaluate};
}

export const csv=rows=>{
  const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))];
  return [keys.join(','),...rows.map(r=>keys.map(k=>{
    const text=String(r[k]??'');
    return /[,"\r\n]/.test(text)?'"'+text.replaceAll('"','""')+'"':text;
  }).join(','))].join('\n')+'\n';
};

export function compareReport(rows,source){
  return Object.fromEntries(names.map(group=>{
    const matches=rows.filter(r=>r.row.group===group),deltas=matches.flatMap(r=>r.differences);
    const max={};
    for(const {field,absolute} of deltas)max[field]=absolute===null?null:Math.max(max[field]||0,absolute);
    const file='reports/'+group+'.csv',recomputed=hash(csv(matches.map(r=>r.row)));
    return [group,{runs:matches.length,passed:matches.filter(r=>r.row.passed).length,
      matchingVerdicts:matches.filter(r=>!r.differences.some(d=>['passed','failures'].includes(d.field))).length,
      matchingRows:matches.filter(r=>r.differences.length===0).length,
      matchingFields:matches.length*42-deltas.length,totalFields:matches.length*42,
      maxAbsoluteDifference:max,publishedSHA256:source.files[file],computedSHA256:recomputed}];
  }));
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const ref=await reference(process.argv[2]);
  const rows=[],tails=[],differences=[];
  for(const job of ref.jobs){
    const m=ref.run(job),result=ref.evaluate(job,m);
    const {group,index,options:{turns,ground,extended}}=job;
    const {row,differences:diff,frameHash}=result;
    if(extended){
      const clip=(3600+(turns-1)*400+1)*ref.model.STRIDE;
      assert.equal(hash(m.frames.subarray(0,clip)),rows[index].frameHash,'Extended prefix '+index);
      tails.push(tail(m,ref.model));
    }
    rows.push(result);
    for(const delta of diff)differences.push({group,index,turns,ground,...delta});
    console.log(group,index,turns,ground,row.passed?'pass':row.failures,diff.length,'reported fields differ');
  }
  const counts=compareReport(rows,ref.info);
  const totalSamples=rows.reduce((n,r)=>n+r.row.durationMs+1,0);
  const summary={source:ref.info,engine:ref.engine,runtime:{node:process.version,platform:process.platform,arch:process.arch},
    ...counts,samples:totalSamples,channels:ref.model.STRIDE,values:totalSamples*ref.model.STRIDE,
    auditPasses:rows.filter(r=>r.audit).length,
    extendedCheck:{matchingPrefixes:tails.length,stableRuns:tails.filter(t=>t.passed).length,
      samples:tails.reduce((n,t)=>n+t.samples,0),minFootContacts:Math.min(...tails.map(t=>t.contacts)),
      maxPitchErrorDeg:Math.max(...tails.map(t=>t.pitch)),maxForwardMps:Math.max(...tails.map(t=>t.vx)),
      maxVerticalMps:Math.max(...tails.map(t=>t.vz))}};
  console.log(counts,summary.extendedCheck);
  if(process.argv.includes('--write')){
    emit('reference.json',format(summary));
    emit('reference.csv',csv(rows.map(({row,frameHash,audit,differences})=>({...row,audit,fieldsDiffering:differences.length,frameSHA256:frameHash}))));
    emit('differences.csv',differences.length?csv(differences):'group,index,turns,ground,field,from,to,absolute\n');
  }
  assert.ok(rows.every(r=>r.row.passed&&r.audit),'A reference run failed');
  assert.ok(tails.every(t=>t.passed),'A late stability check failed');
  assert.ok(Object.values(counts).every(x=>x.matchingVerdicts===24),'Mismatch with a published verdict');
}
