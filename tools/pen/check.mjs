// Node 22+. No network required. Optionally pass the pinned original 365b.py.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadLocal} from './load.mjs';

const {mj,sim}=await loadLocal(process.argv[2]);
// A falling pen can terminate the world before tick 48. Probe the full open-loop
// sequence with the same release observation and a clock-only integration hook.
// Restore the actual WASM integrator for the two full physics tests below.
const integrate=mj.mj_step;
mj.mj_step=(_model,data)=>{data.time+=.005};
const targets=[];
for(let seed=845230;seed<=845357;seed++){
  sim.reset(seed);
  for(let i=0;i<48;i++){
    const trace=[...sim.tick()];
    assert.deepEqual(trace.map(x=>x.line),i===0?[0,1,2,3,4,5,6,7,8]:[3,4,5,6,7,8]);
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
mj.mj_step=integrate;
console.log(targets.length,'targets match the CPU policy');
for(const [seed,t,spin,outcome] of [[845230,60,'30.74','Pass'],[845239,.97,'0.29','Dropped']]){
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
  console.log(seed,t,'seconds,',spin,'turns,',outcome);
}
sim.data.delete();
sim.model.delete();
