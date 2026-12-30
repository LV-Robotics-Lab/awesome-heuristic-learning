// Run the actual line-stepper and MuJoCo WASM with native Python references.
// node tools/copula/check.mjs [native.json]
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import init from '../../docs/lab/vendor/mj42/init.js';
import {verified} from '../../docs/lab/upstream.js';
import {Runner} from '../../docs/lab/runner.js';
import {load} from '../../docs/lab/copula/index.js';
import {workcell,defaults} from '../../docs/lab/copula/starts.js';
import manifest from '../../docs/lab/copula/manifest.js';
import {copulaOptions} from '../../docs/lab/copula/menu.js';
const read=name=>readFileSync(new URL(name,import.meta.url));
globalThis.fetch=async url=>new Response(readFileSync(url));
const wasmBinary=gunzipSync(read('../../docs/lab/vendor/mj42/mujoco.bin'));
await verified(wasmBinary,'669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a');
const mj=await init({wasmBinary});
assert.equal(mj.mj_versionString(),'4.2.0');
const records=JSON.parse(process.argv[2]?readFileSync(process.argv[2]):read('native.json'));
const paths=new Map();
const bump=(m,k,n=1)=>m.set(k,n+(m.get(k)||0));
const defaultsCheck=copulaOptions(new URLSearchParams());
assert.deepEqual(defaultsCheck,{task:'cube',revision:'center',seed:217789319714092,shifted:true,offset:null});
const bad=copulaOptions(new URLSearchParams('task=jepa&revision=fixed&offset=0,11&layout=2'));
assert.deepEqual(bad,{task:'jepa',revision:'center',seed:defaults('jepa'),shifted:false,offset:null});
for(const task of ['cube','jepa','disturb','marker','pods']){
  const start=await workcell({task,shifted:false});
  const moved=await workcell({task,offset:[4.8,-6.7]});
  assert.equal(moved.split,'custom');
  assert.deepEqual(start.goals,moved.goals);
  assert.deepEqual(start.bases,moved.bases);
  assert.deepEqual(start.kick,moved.kick);
  for(let i=0;i<start.starts.length;i++){
    const a=start.starts[i],b=moved.starts[i];
    if(i<start.goals.length){
      assert.ok(Math.abs((b[0]-a[0])-.0048)<1e-15);
      assert.ok(Math.abs((b[1]-a[1])+.0067)<1e-15);
      assert.equal(a[2],b[2]);
    }else assert.deepEqual(a,b);
  }
}
let steps=0,events=0,maxFirst=0,maxDeviation=0,maxTurn=0,compared=false,recovery=0;
const deviations=[];
const snapshot=data=>[data.time,...data.qpos,...data.qvel,...data.ctrl];
for(const rec of records){
  const {task,revision,seed,shifted}=rec;
  const sim=await load({mj,options:{task,revision,seed,shifted}});
  try{
    assert.equal(Buffer.byteLength(sim.raw),manifest.programs[revision].size);
    assert.equal(sim.guide.notes.length,sim.lines.length);
    const runner=new Runner(sim);
    const log=createHash('sha256');
    const local=new Map();
    let transitions=0,last='',first,plans=0;
    let pushStart=null;
    let pushDuration=0;
    while(!runner.done){
      let plan=false;
      while(runner.next()){
        const op=runner.ops.at(-1);
        assert.ok(op.value.length>0);
        assert.ok(op.owner.startsWith('tick'));
        if(op.owner==='tick › Policy.step › Policy.plan')plan=true;
        if(sim.lines[op.line].includes('if moved:'))recovery++;
        for(const {path,n} of op.calls??[]){
          assert.ok(n>=1);bump(paths,path,n);bump(local,path,n);
        }
        events++;
        if(!compared&&task==='cube'&&revision==='center'&&seed===defaults(task)&&shifted&&plan&&runner.ops.length===2){
          const before=snapshot(sim.data),info=sim.detail(),ops=structuredClone(runner.state());
          const scores=sim.compare();
          assert.deepEqual(scores.map(x=>x.passed),[false,false,true]);
          assert.deepEqual(scores.map(x=>x.seed),[seed,seed,seed]);
          assert.deepEqual(snapshot(sim.data),before);
          assert.deepEqual(sim.detail(),info);
          assert.deepEqual(runner.state(),ops);
          compared=true;
        }
      }
      if(plan)plans++;
      const s=sim.detail();
      if(task==='disturb'){
        const force=sim.data.xfrc_applied.some(x=>x!==0);
        if(force){
          pushStart??=runner.count-1;
          assert.equal(runner.count-1,pushStart+pushDuration);
          pushDuration++;
        }
      }
      const k=s.phase+','+s.item;
      if(k!==last){transitions++;last=k}
      log.update(k+','+s.remaining+'\n');
      if(runner.count===1){
        first=Array.from(sim.data.ctrl);
        assert.equal(first.length,14);
        maxFirst=Math.max(maxFirst,...first.map((v,i)=>Math.abs(v-rec.first[i])));
        assert.ok(maxFirst<5e-12);
      }
      assert.equal(s.piperStep,runner.count);
    }
    const s=sim.detail(),got=s.score,ref=rec.result;
    assert.equal(runner.count,rec.calls.step);
    assert.equal(plans,rec.calls.plan);
    assert.equal(log.digest('hex'),rec.phase_digest);
    assert.equal(transitions,rec.transitions);
    assert.equal(got.seconds,ref.seconds);
    assert.equal(local.get('tick › mj_step'),runner.count);
    assert.equal(local.get('tick › ctrl.set'),runner.count);
    assert.equal(local.get('tick › measure'),runner.count);
    if(task==='disturb'){
      assert.equal(pushStart,ref.push_step);
      assert.equal(pushDuration,55);
      assert.equal(got.push_target,ref.push_target);
      assert.equal(got.push_index,ref.push_index);
      if(got.push_target==='active')assert.equal(s.recovered,true);
    }
    const dev=Math.abs((got.max_error_mm??0)-(ref.max_error_mm??0));
    const turn=Math.abs((got.degrees??0)-(ref.degrees??0));
    if(got.passed!==ref.passed||got.reason!==ref.reason)
      deviations.push({task,revision,seed,shifted,got,ref});
    if(![93274951783776,141849536572822].includes(seed)){
      maxDeviation=Math.max(maxDeviation,dev);
      maxTurn=Math.max(maxTurn,turn);
    }
    if(got.passed)assert.equal(s.stable,175);
    steps+=runner.count;
    runner.reset();
    runner.step();
    runner.reset();
    while(runner.next()){}
    assert.deepEqual(Array.from(sim.data.ctrl),first);
    console.log(task,revision,seed,shifted?'+5':'base',runner.task.dt,rec.calls.step,
      got.passed?'pass':got.reason,got.max_error_mm??'—',ref.max_error_mm??'—');
  }finally{sim.destroy()}
}
assert.ok(compared);
assert.ok(recovery>0);
for(const path of ['tick › Policy.step › Policy.plan › pair › ik','tick › Policy.step › finish › drop › ik',
   'tick › Policy.step › Policy.plan › rank › Policy.blocked','tick › disturb','tick › judge']){
  assert.ok(paths.has(path),path);
}
for(const d of deviations){
  assert.ok(d.task==='cube'&&d.shifted&&((d.revision==='fixed'&&d.seed===93274951783776&&!d.got.passed&&!d.ref.passed)||
    (d.revision==='measured'&&d.seed===141849536572822)),JSON.stringify(d));
}
console.log(JSON.stringify({version:mj.mj_versionString(),cases:records.length,steps,events,maxFirst,maxDeviation,maxTurn,
  recovery,paths:Object.fromEntries(paths),deviations},null,2));
