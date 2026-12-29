// Run the shipped Revo3 demo without a browser using Node 22.12+.
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import init from '../../docs/lab/vendor/mujoco.js';
import {load} from '../../docs/lab/ball/index.js';

const files = new URL('../../docs/lab/', import.meta.url);
const wasm = await readFile(new URL('vendor/mujoco.bin', files));
const mj = await init({wasmBinary: gunzipSync(wasm)});
const nativeFetch = globalThis.fetch;
globalThis.fetch = async url => {
  assert.equal(url.href, new URL('ball/scene.bin', files).href);
  return new Response(await readFile(url));
};
const demo = await load({mj, zh: false}).finally(() => { globalThis.fetch = nativeFetch; });
const {model, data} = demo;
try {
  assert.equal(Buffer.byteLength(demo.raw), 103);
  assert.equal(model.ngeom, 204);
  assert.equal(model.nmesh, 147);
  assert.equal(model.nu, 21);
  assert.equal(data.time, 0);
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
    minHeight = Math.min(minHeight, data.qpos[23]);
    maxHeight = Math.max(maxHeight, data.qpos[23]);
    const R = data.xmat, v = data.qvel;
    turns += (R.at(-3) * v[24] + R.at(-2) * v[25] + R.at(-1) * v[26]) * .002 / (2 * Math.PI);
  }
  assert(Math.abs(data.time - 20) < 1e-9);
  assert(minHeight > .025 && maxHeight < .08);
  assert(Math.abs(turns - 5.74) < .1);
  assert.equal(demo.readout()[0][1], turns.toFixed(2));
  console.log({mujoco: mj.mj_versionString(), steps: 10000, turns, minHeight, maxHeight});
  demo.reset();
  assert.equal(data.time, 0);
  assert.equal(demo.readout()[0][1], '0.00');
  assert.deepEqual(Array.from(data.qpos), start);
  if (process.argv[2]) await writeFile(process.argv[2], Buffer.from(rows.buffer));
} finally {
  data.delete();
  model.delete();
}
