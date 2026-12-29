// Run the shipped Revo3 demo without a browser using Node 22.12+.
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {load as loadController} from '../../docs/lab/ball/index.js';

const files = new URL('../../docs/lab/', import.meta.url);
const nativeFetch = globalThis.fetch;
globalThis.fetch = async url => {
  assert.ok(url.href.startsWith(files.href+'ball/') || url.href.startsWith(files.href+'vendor/mj315/'));
  return new Response(await readFile(url));
};
const options = {accelerate: !process.argv.includes('--scalar')};
const demo = await loadController({options,zh:false}).finally(() => { globalThis.fetch=nativeFetch; });
const args = process.argv.slice(2).filter(a=>a!=='--scalar');
const expected = args[1] ? await readFile(args[1]) : null;
const truth = expected && new Float64Array(expected.buffer,expected.byteOffset,expected.byteLength/8);
if(truth)assert.equal(truth.length,10000*78);
const state = createHash('sha256');
const step = new Float64Array(77);
const {model, data} = demo;
try {
  assert.equal(Buffer.byteLength(demo.raw), 103);
  assert.equal(model.ngeom, 204);
  assert.equal(model.nmesh, 147);
  assert.equal(model.nu, 21);
  assert.equal(data.time, 0);
  // The default follows the file's exact stopping condition.
  for(let i=0;i<5000;i++){
    const it=demo.tick();
    let event;
    do {event=it.next()} while(!event.done);
    assert.equal(event.value,i===4999);
  }
  assert.equal(demo.readout()[0][1],'2.79');
  const midpoint=data.qpos.slice();
  demo.setDuration(20);
  demo.reset();
  const sphere = Array.from({length:model.ngeom},(_,i)=>i).find(i=>model.geomName(i)==='ball_geom');
  assert.ok(Number.isInteger(sphere));
  let contacts=0;
  const rows = new Float64Array(10000 * 22);
  let minHeight = Infinity, maxHeight = 0;
  const start = Array.from(data.qpos);
  let turns = 0;
  for (let i = 0; i < 10000; i++) {
    const it = demo.tick();
    rows[i * 22] = data.time;
    for (let j = 0; j < demo.lines.length; j++) {
      const {done, value} = it.next();
      assert.equal(done, false);
      assert.equal(value.line, j);
      assert.equal(typeof value.value, 'string');
      if (j < 6) assert.equal(data.time, rows[i * 22]);
      if (j === 5) {
        const {angle,ctrl}=demo.waveState();
        assert.equal(angle,8*data.time);
        assert.deepEqual(ctrl,data.ctrl);
        rows.set(data.ctrl, i * 22 + 1);
      }
    }
    const end = it.next();
    assert(end.done);
    assert.equal(end.value, i === 9999);
    const touching=demo.mj.contact(sphere);
    assert.equal(touching,Number(i>=26));
    contacts+=touching;
    if(i===4999)assert.deepEqual(data.qpos,midpoint);
    step[0]=data.time;
    step.set(data.ctrl,1);
    step.set(data.qpos,22);
    step.set(data.qvel,50);
    state.update(Buffer.from(step.buffer));
    if(truth)assert.deepEqual(step,truth.subarray(i*78,i*78+77),'Sample '+(i+1));
    assert.equal(demo.mj.warning(),0);
    minHeight = Math.min(minHeight, data.qpos[23]);
    maxHeight = Math.max(maxHeight, data.qpos[23]);
    const R = data.xmat, v = data.qvel;
    turns += (R.at(-3) * v[24] + R.at(-2) * v[25] + R.at(-1) * v[26]) * .002 / (2 * Math.PI);
  }
  assert(Math.abs(data.time - 20) < 1e-9);
  assert(minHeight > .025 && maxHeight < .08);
  assert(Math.abs(turns - 5.74) < .1);
  assert.equal(demo.readout()[0][1], turns.toFixed(2));
  const digest=state.digest('hex');
  assert.equal(contacts,9974);
  assert.equal(digest,'89f963d6291b7670304f3183eaaf6a2db0ab4fd4dc2ea478f179105d705cda6a');
  console.log({contacts,fused:demo.mj.accelerated,steps:10000,turns,minHeight,maxHeight,digest});
  demo.reset();
  assert.equal(data.time, 0);
  assert.equal(demo.readout()[0][1], '0.00');
  assert.deepEqual(Array.from(data.qpos), start);
  if (args[0] && args[0]!=='-') await writeFile(args[0], Buffer.from(rows.buffer));
} finally {
  model.delete();
}
