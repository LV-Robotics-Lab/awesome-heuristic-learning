// One process per starting tick or per block of releases. See sweep.py.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadLocal} from './load.mjs';
import {drops} from '../../docs/lab/pen/inputs.js';

const [mode, file, source] = process.argv.slice(2);
const tick = mode==='observed' ? null : Number(mode);
assert.ok(tick===null || (Number.isInteger(tick) && tick>=0 && tick<48));
const cases = file==='default' ? drops.map((d,i)=>[845230+i,d]) : JSON.parse(readFileSync(file,'utf8'));
const {sim}=await loadLocal(source);
sim.fixPhase(tick);
for (const [seed,release] of cases) {
  sim.reset(seed,release);
  let complete=false;
  for(let t=0;t<3000 && !complete;t++) {
    const trace=sim.tick();
    let s;
    do {s=trace.next()} while(!s.done);
    complete=s.value;
    if(t===0 && tick!==null)assert.equal(sim.startTick(),tick);
  }
  assert.equal(complete,true);
  const [[,turns],[,outcome]]=sim.readout();
  assert.ok(['Pass','Fail','Dropped'].includes(outcome));
  if(outcome!=='Dropped')assert.ok(Math.abs(sim.data.time-60)<1e-7);
  console.log([seed,sim.startTick(),sim.data.time.toFixed(3),turns,outcome].join(','));
}
sim.data.delete();
sim.model.delete();
