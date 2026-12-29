// Paired ablation. Keep the first seed's 48 control targets for every drop.
// Usage: node tools/pen/fixed-phase.mjs [path/to/365b.py] > /tmp/fixed-phase.csv
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {loadLocal} from './load.mjs';

const first = 845230, n = 128, period = 48, workers = Number(process.env.PEN_WORKERS || 4);
assert.ok(Number.isInteger(workers) && workers > 0 && workers <= 4);

if (isMainThread) {
  const baseline = readFileSync(new URL('./results.csv',import.meta.url),'utf8')
    .trim().split(/\r?\n/).slice(1).map(line => line.split(','));
  assert.equal(baseline.length,n);
  const batches = await Promise.all(Array.from({length:workers}, (_,offset) =>
    new Promise((resolve,reject) => {
      const worker = new Worker(new URL(import.meta.url),{
        workerData:{offset,path:process.argv[2]},
      });
      worker.once('message',resolve);
      worker.once('error',reject);
    })
  ));
  const rows = batches.flat().sort((a,b) => a[0]-b[0]);
  assert.equal(rows.length,n);
  const counts = {};
  console.log('seed,baseline_shift_ticks,baseline_seconds,baseline_turns,baseline_outcome,fixed_seconds,fixed_turns,fixed_outcome');
  rows.forEach(([seed,shift,...fixed],i) => {
    assert.equal(seed,first+i);
    assert.equal(+baseline[i][0],seed);
    const original = baseline[i].slice(1);
    if (seed===first) assert.equal(shift,0);
    if (shift===0) assert.deepEqual(fixed,original);
    const pair = original[2]+' / '+fixed[2];
    counts[pair] = (counts[pair]||0)+1;
    console.log([seed,shift,...original,...fixed].join(','));
  });
  console.error('Baseline / fixed',counts);
} else {
  const {mj,sim} = await loadLocal(workerData.path);
  const nativeStep = mj.mj_step;
  const cycle = [], rows = [];
  assert.equal(sim.dt,4*sim.model.opt.timestep);

  // Read each seed's entire original target sequence without advancing dynamics.
  // A reset clears all temporary observation and clock state before the trial.
  function capture(seed) {
    sim.reset(seed);
    mj.mj_step = (_,data) => { data.time += sim.model.opt.timestep; };
    return Array.from({length:period},() => {
      for (const _ of sim.tick()) {}
      return sim.data.ctrl.slice();
    });
  }
  cycle.push(...capture(first));
  for (let seed=first+workerData.offset; seed<first+n; seed+=workers) {
    const commands = capture(seed);
    // Identify the unique cyclic shift of the reference in the original policy.
    const shifts = cycle.map((_,i)=>i).filter(i=>commands.every((ctrl,t)=>
      ctrl.every((v,j)=>v===cycle[(t+i)%period][j])));
    assert.equal(shifts.length,1);
    const shift = shifts[0];
    let step = 0;
    mj.mj_step = (model,data) => {
      const tick = Math.floor(step++/4);
      const target = cycle[tick%period];
      if (seed===first) assert.deepEqual(data.ctrl,target);
      data.ctrl.set(target);
      nativeStep(model,data);
    };
    sim.reset(seed);
    let complete = false;
    for (let t=0; t<3000 && !complete; t++) {
      const trace = sim.tick();
      let next;
      do { next = trace.next(); } while (!next.done);
      complete = next.value;
    }
    assert.equal(complete,true);
    assert.ok(Math.abs(step*sim.model.opt.timestep-sim.data.time)<1e-8);
    const [[,turns],[,outcome]] = sim.readout();
    rows.push([seed,shift,sim.data.time.toFixed(3),turns,outcome]);
  }
  mj.mj_step = nativeStep;
  sim.model.delete();
  parentPort.postMessage(rows);
}
