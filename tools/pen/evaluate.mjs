// Node 22+. Write the complete physics sweep to stdout as CSV.
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads';
import assert from 'node:assert/strict';
import {loadLocal} from './load.mjs';

const workers = Number(process.env.PEN_WORKERS || 4);
assert.ok(Number.isInteger(workers) && workers > 0 && workers <= 4);
if (isMainThread) {
  const args=process.argv.slice(2);
  const value=args.find(k=>k.startsWith('--tick='));
  const fixed=value?Number(value.slice(7)):args.includes('--fixed')?36:null;
  assert.ok(fixed===null||Number.isInteger(fixed)&&fixed>=0&&fixed<48);
  const batches = await Promise.all(Array.from({length:workers}, (_,offset) =>
    new Promise((resolve,reject) => {
      const worker = new Worker(new URL(import.meta.url), {
        workerData:{offset,path:args.find(k=>!k.startsWith('--')),fixed},
      });
      worker.once('message',resolve);
      worker.once('error',reject);
    })
  ));
  const rows = batches.flat().sort((a,b) => a[0]-b[0]);
  assert.equal(rows.length,128);
  console.log('seed,seconds,effective_turns,outcome');
  for (const row of rows) console.log(row.join(','));
} else {
  const {sim} = await loadLocal(workerData.path);
  sim.fixPhase(workerData.fixed);
  const rows = [];
  for (let seed=845230+workerData.offset; seed<=845357; seed+=workers) {
    sim.reset(seed);
    let complete = false;
    for (let tick=0; tick<3000 && !complete; tick++) {
      const trace = sim.tick();
      let step;
      do { step = trace.next(); } while (!step.done);
      complete = step.value;
    }
    assert.equal(complete,true);
    const [[,turns],[,outcome]] = sim.readout();
    rows.push([seed,sim.data.time.toFixed(3),turns,outcome]);
  }
  sim.model.delete();
  parentPort.postMessage(rows);
}
