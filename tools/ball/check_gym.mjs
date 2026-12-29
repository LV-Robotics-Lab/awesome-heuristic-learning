// Exercise both Gym ports with the exact browser WASM payload.
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import init from '../../docs/lab/vendor/mujoco.js';

const files = new URL('../../docs/lab/', import.meta.url);
const wasm = await readFile(new URL('vendor/mujoco.bin', files));
const mj = await init({wasmBinary: gunzipSync(wasm)});
const log = [];
for (const name of ['ant', 'envpool']) {
  const {load} = await import(new URL(name + '/index.js', files));
  const nativeFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    const paths = name==='ant' ? ['ant/scene.xml.txt','vendor/mj36/engine.bin','vendor/mj36/ant.bin'] :
      ['envpool/double.bin','envpool/double.py.txt','vendor/mj311/engine.bin',
        'vendor/mj311/fused.bin','vendor/mj311/scalar.bin'];
    assert(paths.some(path=>url.pathname===new URL(path, files).pathname),url.href);
    return new Response(await readFile(url));
  };
  const demo = await load({mj, zh: false, options:name==='ant'?{scene:'gait',trial:10}:undefined}).finally(() => { globalThis.fetch = nativeFetch; });
  const {model, data} = demo;
  try {
    assert.equal(demo.dt, .05);
    const resetState = Array.from(data.qpos);
    for (const kicks of name === 'ant' ? [[]] : [[], [100, 200]]) {
      demo.reset();
      assert.deepEqual(Array.from(data.qpos), resetState);
      let minZ = Infinity, maxX = 0, maxPushDisplacement = 0;
      const trace = [];
      const length = name === 'ant' ? 1000 : 300;
      for (let i = 0; i < length; i++) {
        if (kicks.includes(i)) demo.kick();
        const q = Array.from(data.qpos), v = Array.from(data.qvel);
        const iter = demo.tick();
        for (let j = 0; j < demo.lines.length; j++) {
          const step = iter.next();
          assert(!step.done);
          assert.equal(step.value.line, j);
          assert(!step.value.value.includes('NaN'));
        }
        const result = iter.next();
        assert(result.done);
        assert.equal(result.value, name === 'ant' && i === length-1, name + ' step ' + i + ' ' + JSON.stringify(demo.readout()));
        assert(data.ctrl.every(c => Math.abs(c) <= 1));
        if(name==='envpool')assert.equal(data.qfrc_applied[0], 0);
        minZ = Math.min(minZ, name === 'ant' ? data.qpos[2] : data.site_xpos[2]);
        maxX = Math.max(maxX, Math.abs(data.qpos[0]));
        if (i >= kicks[0]) maxPushDisplacement = Math.max(maxPushDisplacement, Math.abs(data.qpos[0]));
        trace.push({q, v, u: Array.from(data.ctrl)});
      }
      log.push({name, kicks, trace});
      console.log(name, kicks, {minZ, maxX, maxPushDisplacement}, demo.readout());
      assert(Math.abs(data.time - length*.05) < 1e-8);
      if (name === 'ant') {
        assert(minZ >= .2);
        assert(data.qpos[0] > 5);
      } else {
        assert(minZ > 1);
        assert(Math.abs(data.qpos[0]) < .01);
        if (kicks.length) assert(maxPushDisplacement > .1);
      }
    }
  } finally {
    data.delete?.();
    model.delete();
  }
}
if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify(log));
