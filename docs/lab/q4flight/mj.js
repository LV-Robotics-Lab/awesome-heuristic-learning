import init from '../vendor/mj42/init.js';
import {verified} from '../upstream.js';

export default async function open(){
  const r=await fetch(new URL('../vendor/mj42/mujoco.bin',import.meta.url));
  if(!r.ok)throw Error('MuJoCo '+r.status);
  const stream=r.body.pipeThrough(new DecompressionStream('gzip'));
  const wasmBinary=await verified(await new Response(stream).arrayBuffer(),
    '669b7978dacb5b958e9dcacf5fd4b89993538122179dec818dbee8afd436f44a');
  return init({wasmBinary});
}
