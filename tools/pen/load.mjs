// Offline Node loader for the same model and policy used in the browser.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {load} from '../../docs/lab/pen/index.js';

export async function loadLocal(path, options) {
  const original = path ? readFileSync(path) : null;
  const normalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (url instanceof URL && url.protocol==='file:') return new Response(readFileSync(url));
    return original ? new Response(original) : new Response('',{status:404});
  };
  try {
    const sim = await load({zh:false,options,accelerate:process.env.PEN_SCALAR!=='1'});
    assert.equal(!!sim.raw,!!original);
    return {mj:sim.mj,sim};
  } finally {
    globalThis.fetch = normalFetch;
  }
}
