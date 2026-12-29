// Offline Node loader for the same model and policy used in the browser.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import init from '../../docs/lab/vendor/mujoco.js';
import {load} from '../../docs/lab/pen/index.js';

export async function loadLocal(path, options) {
  const binary = new URL('../../docs/lab/vendor/mujoco.bin',import.meta.url);
  const mj = await init({wasmBinary:gunzipSync(readFileSync(binary))});
  assert.equal(mj.mj_versionString(),'3.15.0');
  const original = path ? readFileSync(path) : null;
  const normalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (url instanceof URL && url.protocol==='file:') return new Response(readFileSync(url));
    return original ? new Response(original) : new Response('',{status:404});
  };
  try {
    const sim = await load({mj,zh:false,options});
    assert.equal(!!sim.raw,!!original);
    return {mj,sim};
  } finally {
    globalThis.fetch = normalFetch;
  }
}
