// Node 22+. No network required. Optionally pass the pinned original 365b.py.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadLocal} from './load.mjs';

const {mj,sim}=await loadLocal(process.argv[2]);
assert.equal(sim.packed.length,176);
assert.equal(Buffer.byteLength(sim.packed),211);
assert.equal(sim.lines[3], "packed = '"+sim.packed+"'");
assert.equal(createHash('sha256').update(sim.packed).digest('hex'),
             '7badf68db9a83d293d3164d0d5c084c8268b5031dd0028faa665e9145f87312e');
if(sim.raw)assert.equal(sim.packed,sim.raw.split("'")[1]);
function checkSlice(trace){
  const p=sim.poseIndex();
  const chars=trace.at(-4).value;
  assert.equal(chars.length,22);
  for(let j=0;j<22;j++){
    assert.equal(chars[j],sim.packed[p+8*j]);
    assert.equal(sim.data.ctrl[2*j],.014*((chars.charCodeAt(j)+26)%226-127));
  }
}
// A falling pen can terminate the world before tick 48. Probe the full open-loop
// sequence with the same release observation and a clock-only integration hook.
// Restore the actual WASM integrator for the two full physics tests below.
const integrate=mj.mj_step;
mj.mj_step=(_model,data)=>{data.time+=.005};
const targets=[];
for(let seed=845230;seed<=845357;seed++){
  sim.reset(seed);
  assert.equal(sim.getObservation(),null);
  for(let i=0;i<48;i++){
    const trace=[...sim.tick()];
    assert.equal(sim.getObservation().length,6);
    assert.deepEqual(trace.map(x=>x.line),i===0?[0,1,2,3,4,5,6,7,8,9]:[4,5,6,7,8,9]);
    checkSlice(trace);
    for(let k=0;k<22;k++){
      const a=sim.data.ctrl[2*k],u=Math.round(a/.014);
      assert.ok(u>=-127 && u<99);
      assert.equal(a,u*.014);
      assert.equal(sim.data.ctrl[2*k+1],0);
      targets.push(u+127);
    }
  }
}
assert.equal(createHash('sha256').update(Buffer.from(targets)).digest('hex'),
             '174eef0608dd3477ba4df2c57c969342c47f31adcd0ff07b0c136ac8cfba08b8');
// For this optional check check_native.py supplies the fresh initial states,
// sensor readings, expected starting ticks and digest from the pinned CPU code.
if(process.argv[3]){
  const extra=JSON.parse(readFileSync(process.argv[3],'utf8'));
  assert.equal(extra.length,1024);
  const digest=createHash('sha256').update(Buffer.from(targets));
  for(const [seed,initial,eye,start] of extra){
    sim.reset(seed);
    assert.deepEqual([...sim.data.qpos.slice(22)],initial.q);
    for(let i=0;i<48;i++){
      for(const _ of sim.tick()){}
      if(i===0){
        assert.equal(sim.startTick(),start);
        sim.getObservation().forEach((v,j)=>assert.ok(Math.abs(v-eye[j])<1e-12));
      }
      const command=Buffer.alloc(22);
      for(let j=0;j<22;j++)command[j]=Math.round(sim.data.ctrl[2*j]/.014)+127;
      digest.update(command);
    }
  }
  assert.equal(digest.digest('hex'), process.argv[4]);
  console.log('All',targets.length+1024*48*22,'first-cycle targets match the original Python policy.');
}
// Cross-check every possible fixed start against the authenticated first
// cycle above. The observed sequence of seed 845230 starts at absolute tick 36.
for(const invalid of [-1,48,1.5,'0'])assert.throws(()=>sim.fixPhase(invalid),RangeError);
for(let k=0;k<48;k++){
  sim.fixPhase(k);
  assert.equal(sim.lines[1], "packed = '"+sim.packed+"'");
  sim.reset(845230+k);
  for(let i=0;i<48;i++){
    const trace=[...sim.tick()];
    assert.deepEqual(trace.map(x=>x.line),i===0?[0,1,2,3,4,5,6,7]:[2,3,4,5,6,7]);
    checkSlice(trace);
    assert.equal(sim.startTick(),k);
    assert.equal(sim.getObservation(),null);
    assert.equal(sim.poseIndex(),Math.floor(((i+k)%48)/6));
    const j=((i+k+48-36)%48)*22;
    for(let n=0;n<22;n++)assert.equal(sim.data.ctrl[2*n],(targets[j+n]-127)*.014);
  }
}
console.log('All 48 fixed starts match the expected shifts without reading the pen.');
sim.fixPhase(null);
mj.mj_step=integrate;
console.log(targets.length,'targets match the CPU policy');
for(const [seed,t,spin,outcome,k] of [
  [845230,60,'30.74','Pass',null], [845239,.97,'0.29','Dropped',null],
  [845230,1.82,'0.02','Dropped',13], [845239,60,'30.54','Pass',13]
]){
  sim.fixPhase(k);
  sim.reset(seed);
  let complete=false;
  for(let i=0;i<3000&&!complete;i++){
    const it=sim.tick();
    let next;
    do{next=it.next()}while(!next.done);
    complete=next.value;
  }
  assert.equal(complete,true);
  assert.ok(Math.abs(sim.data.time-t)<1e-8);
  assert.deepEqual(sim.readout().map(x=>x[1]),[spin,outcome]);
  console.log(seed,k===null?'observed':'tick '+k,t,'seconds,',spin,'turns,',outcome);
}
sim.model.delete();
