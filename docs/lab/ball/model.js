import {decode} from '../vendor/mj315/compact.js';
import meta from './manifest.js?v=revo';
import {verified} from '../upstream.js';

async function fetchPart(name, fingerprint, signal, compressed) {
  const url = new URL('./'+name+'?v='+fingerprint.slice(0,12),import.meta.url);
  const r = await fetch(url,{signal});
  if(!r.ok) throw Error('Revo3 '+name+' HTTP '+r.status);
  if(!compressed) return r.arrayBuffer();
  const stream = r.body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

export function unpack(payload) { return decode(payload,meta) }

export async function scene(signal) {
  const data = await fetchPart('model.bin',meta.model,signal,true);
  signal?.throwIfAborted();
  return verified(unpack(data),meta.model);
}
export async function policy(signal) {
  const data = await fetchPart('wave.wasm',meta.wave,signal,false);
  const {instance} = await WebAssembly.instantiate(await verified(data,meta.wave));
  instance.exports._initialize();
  return {math:instance.exports,raw:meta.raw};
}
