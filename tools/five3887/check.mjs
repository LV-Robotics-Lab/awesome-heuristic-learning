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
import {controller,workcell,simulation} from '../../docs/lab/five3887/index.js';
import {Runner} from '../../docs/lab/runner.js';
import manifest from '../../docs/lab/five3887/manifest.js';
const path=process.argv[2];
assert(path,'Provide the source checkout path');
const lab=new URL('../../docs/lab/',import.meta.url);
const fromLab=s=>fileURLToPath(new URL(s,lab));
globalThis.location={hostname:'localhost'};
globalThis.fetch=async u=>new Response(await readFile(u.href?.endsWith('five3887-policy.py')?join(path,'sim/policy.py'):u));
async function python(){
  const py=await loadPyodide({indexURL:fromLab('pybot/python/'),packageBaseUrl:fromLab('hlimage/wheels/')});
  await py.loadPackage('numpy',{checkIntegrity:true,messageCallback:()=>{}});
  return py;
}
const digest=b=>createHash('sha256').update(b).digest('hex');
const raw=await readFile(join(path,'results/upstream/records.jsonl'));
assert.equal(digest(raw),'2eac690d15349555bffbe8fa720abaf0ddae6bc1179c358f5167b8bb226fa2d9');
const records=new Map(raw.toString().trim().split('\n').map(s=>{const r=JSON.parse(s);return [r.seed,r]}));
const binary=gunzipSync(await readFile(fromLab('vendor/mj42/mujoco.bin')));
assert.equal(digest(binary),'669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a');
const mj=await init({wasmBinary:binary}),policy=await controller(undefined,python);
const versions={mujoco:mj.mj_versionString(),...policy.versions};
console.error(versions);
function same(a,b){
  for(let i=0;i<a.length;i++)assert.equal(a[i],b[i]);
}
async function run(task,condition,layout){
  const scene=await workcell({task,condition,layout});
  const app=simulation(mj,en=>en,scene,policy,null);
  const {data:d,lines}=app;
  const native=records.get(scene.seed);
  assert.equal(native.task,scene.name);
  assert.equal(native.mm,condition==='normal'?0:5);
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
        const s=app.detail(),a=s.five3887;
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
    assert(checkpoint);
    if(task==='disturb')assert(checkpoint.step>native.push_step);
    assert([...calls].some(p=>p.endsWith(' › arm')));
    assert([...calls].some(p=>p.endsWith(' › Policy.glide')));
    const r=app.detail().score;
    const {task:name,mm,...expected}=native;
    assert.equal(r.passed,expected.passed);
    assert.equal(r.seconds,expected.seconds);
    const deltas={};
    for(const [k,v] of Object.entries(expected)){
      if(typeof v==='number'&&r[k]!==v)deltas[k]=Number((r[k]-v).toFixed(8));
      else assert.deepEqual(r[k],v,k);
    }
    assert.deepEqual(Object.keys(r).sort(),Object.keys(expected).sort());
    const record={task,condition,layout,seed:scene.seed,steps,ops,checkpoint,rows:[...visits],result:r,deltas};
    console.error(task,condition,layout,steps,checkpoint.key,deltas);
    return record;
  }finally{app.destroy()}
}
const trials=[];
for(const task of ['disturb','cube','pods','marker','jepa']){
  for(const condition of ['normal','shifted']){
    const choices=task==='disturb'?condition==='normal'?[4,1]:[2,3]:[1];
    for(const layout of choices)trials.push(await run(task,condition,layout));
  }
}
policy.destroy();
console.log(JSON.stringify({commit:manifest.commit,sha256:manifest.policy,versions,
  publishedAudit:{episodes:records.size,passed:[...records.values()].filter(r=>r.passed).length},
  rerun:{episodes:trials.length,passed:trials.filter(r=>r.result.passed).length},trials},null,2));
