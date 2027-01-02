// Node supplies files from a local checkout. The controller, Runner and
// MuJoCo binary are the same ones used by the web worker.
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import init from '../../docs/lab/vendor/mj42/init.js';
import {loadPyodide} from '../../docs/lab/pybot/python/pyodide.mjs';
import {controller,workcell,simulation} from '../../docs/lab/tiny-hl/index.js';
import {Runner} from '../../docs/lab/runner.js';
import manifest from '../../docs/lab/tiny-hl/manifest.js';
const path=process.argv[2];
assert(path,'Provide the source checkout path');
const lab=new URL('../../docs/lab/',import.meta.url);
const fromLab=s=>fileURLToPath(new URL(s,lab));
globalThis.location={hostname:'localhost'};
globalThis.fetch=async u=>new Response(await readFile(u));
async function python(){
  const py=await loadPyodide({indexURL:fromLab('pybot/python/'),packageBaseUrl:fromLab('hlimage/wheels/')});
  await py.loadPackage('numpy',{checkIntegrity:true,messageCallback:()=>{}});
  return py;
}
const digest=b=>createHash('sha256').update(b).digest('hex');
async function read(name,sha){
  const raw=await readFile(join(path,name));
  assert.equal(digest(raw),sha);
  return raw.toString().trim().split('\n').map(s=>JSON.parse(s));
}
const records=await read('five-original.jsonl','feddb19c53e2e328e27800dfb46225e749da83556aad1155f16ba3623bad8a20');
const pairs=await read('frozen/test.jsonl','aa4640a28b44a2d7ca644b08c473514d4db67164a8837d67ba253356334cf748');
const binary=gunzipSync(await readFile(fromLab('vendor/mj42/mujoco.bin')));
assert.equal(digest(binary),'669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a');
const mj=await init({wasmBinary:binary}),policy=await controller(undefined,python);
const versions={mujoco:mj.mj_versionString(),...policy.versions};
console.error(versions);
function same(a,b){
  for(let i=0;i<a.length;i++)assert.equal(a[i],b[i]);
}
async function run(task,revision,layout){
  const scene=await workcell({task,revision,layout});
  const app=simulation(mj,en=>en,scene,policy,null);
  const {data:d,lines}=app;
  const reference=pairs[layout-1];
  const plain=records.find(r=>r.task===scene.name&&r.seed===scene.seed);
  const {task:code,...score}=plain||{};
  const native=scene.fault?reference[revision==='base'?'before':'after']:score;
  if(scene.fault){
    assert.equal(scene.sha,revision==='base'?manifest.base:reference.sha);
    assert.equal(scene.fault.push,reference.push);
    assert.equal(scene.fault.sign,reference.sign);
  }else assert.equal(code,scene.name);
  assert.equal(scene.seed,native.seed);
  assert(lines.every((v,i)=>v&&app.guide.notes[i]));
  const driver=new Runner(app);
  const q=d.qpos.slice(),ctrl=d.ctrl.slice();
  const visits=new Set(),calls=new Set();
  let checkpoint,steps=0,writes=0,ops=0;
  try{
    while(!driver.done){
      while(driver.next()){
        const {owner,line,calls:list}=driver.ops.at(-1);
        const row=lines[line];
        ops++;
        if(row==='d.ctrl[:] = command'){
          writes++;
          ctrl.set(d.ctrl);
          assert(list?.some(c=>c.path==='tick › ctrl.set'));
        }else same(d.ctrl,ctrl);
        if(row==='mj_step(m, d)'){
          steps++;
          q.set(d.qpos);
          assert(list?.some(c=>c.path==='tick › mj_step'));
        }else same(d.qpos,q);
        assert(Math.abs(steps*.002-d.time)<1e-8);
        for(const call of list||[])calls.add(call.path);
        const s=app.detail(),a=s.tiny;
        if(a.at){
          assert.equal(owner,'tick › Policy.step');
          assert(a.path.includes(a.at.line),'Unvisited '+JSON.stringify(a));
          visits.add(a.at.line);
        }
        if(!checkpoint&&app.checkpoint()){
          assert(a.at&&a.at.line===a.decision.line);
          checkpoint={step:steps,...a.decision};
        }
      }
      assert(steps<=20000);
    }
    assert.equal(steps,writes);
    if(native.passed)assert(checkpoint);
    if(task==='disturb')assert(checkpoint.step>native.push_step);
    assert([...calls].some(p=>p.endsWith(' › Policy.f.K')));
    assert([...calls].some(p=>p.endsWith(' › Policy.f')));
    const r=app.detail().score;
    const expected=native;
    assert.equal(r.seed,expected.seed);
    assert.equal(r.passed,expected.passed);
    assert.equal(r.reason,expected.reason);
    const tolerance=r.seed===310020?(revision==='patch'?.008:1.06):0;
    assert(Math.abs(r.seconds-expected.seconds)<=tolerance+1e-8);
    const deltas={};
    for(const [k,v] of Object.entries(expected)){
      if(typeof v==='number'&&typeof r[k]==='number'&&r[k]!==v)deltas[k]=Number((r[k]-v).toFixed(8));
      else if(JSON.stringify(r[k])!==JSON.stringify(v))deltas[k]={reference:v,wasm:r[k]};
    }

    const record={task,revision,layout,seed:scene.seed,steps,ops,checkpoint,rows:[...visits],result:r,reference:expected,deltas};
    console.error(task,revision,layout,steps,checkpoint?.key,r.passed,expected.passed,deltas.seconds);
    return record;
  }finally{app.destroy()}
}
const trials=[];
for(const layout of [21,14,52,62,1,71]){
  for(const revision of ['patch','base'])trials.push(await run('fault',revision,layout));
}
for(const task of ['disturb','cube','pods','marker','jepa']){
  for(const layout of task==='disturb'?[10,2]:[1,100])trials.push(await run(task,'base',layout));
}
policy.destroy();
console.log(JSON.stringify({commit:manifest.commit,base:manifest.base,versions,
  publishedFive:{episodes:records.length,passed:records.filter(r=>r.passed).length},
  publishedHeldOut:{pairs:pairs.length,base:pairs.filter(r=>r.before.passed).length,patch:pairs.filter(r=>r.after.passed).length},
  rerun:{episodes:trials.length,passed:trials.filter(r=>r.result.passed).length},trials},null,2));
